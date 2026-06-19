import OpenAI from "openai";
import { env } from "../config/env.js";
import { AppError } from "./errors.js";

const JOB_SCHEMA = {
  type: "object",
  properties: {
    client: { type: "string", description: "Nom du client ou entreprise" },
    service: { type: "string", description: "Libellé court du produit ou service (nom catalogue + ligne document)" },
    amountHT: {
      type: ["number", "null"],
      description: "Montant hors taxes en MAD pour ce client",
    },
    address: {
      type: ["string", "null"],
      description: "Adresse si mentionnée pour ce client",
    },
    category: {
      type: "string",
      description:
        "Catégorie catalogue: Service, Produit, Installation, Maintenance, Consultation, Réparation, Formation, Véhicule, etc.",
    },
    description: {
      type: ["string", "null"],
      description: "Description détaillée du produit/service pour le catalogue",
    },
  },
  required: ["client", "service", "amountHT", "address", "category", "description"],
  additionalProperties: false,
};

const EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    jobs: {
      type: "array",
      items: JOB_SCHEMA,
      description: "Une entrée par client à traiter",
    },
    vatRate: {
      type: "number",
      description: "Taux de TVA (défaut 0.2 pour le Maroc)",
    },
    documentsToCreate: {
      type: "array",
      items: {
        type: "string",
        enum: ["quote", "delivery_note", "invoice"],
      },
      description: "Types de documents à générer pour chaque client",
    },
    confidence: {
      type: "number",
      description: "Score de confiance de 0 à 100 sur l'extraction globale",
    },
  },
  required: ["jobs", "vatRate", "documentsToCreate", "confidence"],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `Tu es un assistant ERP pour une entreprise marocaine.
Analyse la demande et extrais les informations pour générer des documents commerciaux.

Règles:
- Devise: MAD (dirhams marocains)
- TVA par défaut: 20% (0.2) — utilise le taux EXACT si l'utilisateur le précise (ex: 12% → 0.12, 14% → 0.14)
- Si plusieurs clients sont listés, crée UNE entrée dans jobs par client avec ses données exactes
- Formats fréquents: "Nom — service — 1800 MAD HT" ou listes à puces
- Si l'utilisateur demande devis + bon de livraison + facture pour chaque client → documentsToCreate: ["quote","delivery_note","invoice"]
- Si seulement "devis" → ["quote"]
- "bon de livraison" ou "livraison" → inclure delivery_note
- "facture" → inclure invoice
- Conserve les montants HT exacts fournis (ne pas convertir en TTC dans amountHT)
- Pour chaque job, déduis category et description pour le catalogue Produits & Services:
  - service = libellé court (ex: "Vente voiture", "Maintenance climatisation")
  - category = type catalogue (Service, Produit, Installation, Maintenance, Consultation, Véhicule…)
  - description = phrase détaillée expliquant la prestation ou le produit
- confidence: 90+ si toutes les infos claires, 70-89 si partiel, <70 si très incertain
- Réponds uniquement via le schéma JSON structuré`;

export interface BusinessJob {
  client: string;
  service: string;
  amountHT: number | null;
  address?: string | null;
  category?: string;
  description?: string | null;
}

export interface BusinessExtraction {
  jobs: BusinessJob[];
  vatRate?: number;
  documentsToCreate: string[];
  confidence: number;
}

export function formatJobAmountTTC(amountHT: number | null, vatRate = 0.2): string {
  if (amountHT == null || amountHT <= 0) return "Non spécifié";
  const ttc = Math.round(amountHT * (1 + vatRate));
  return `${ttc.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} MAD`;
}

function inferDocumentsFromPrompt(prompt: string): string[] {
  const lower = prompt.toLowerCase();
  const types = new Set<string>();

  if (lower.includes("devis")) types.add("quote");
  if (lower.includes("livraison") || lower.includes("bon de livraison")) types.add("delivery_note");
  if (lower.includes("facture")) types.add("invoice");

  if (
    lower.includes("chaque client") ||
    lower.includes("tous") ||
    lower.includes("tout") ||
    lower.includes("complet") ||
    (types.has("quote") && types.has("invoice"))
  ) {
    return ["quote", "delivery_note", "invoice"];
  }

  return types.size > 0 ? [...types] : ["quote", "delivery_note", "invoice"];
}

function requireOpenAI(): OpenAI {
  if (!env.OPENAI_API_KEY) {
    throw new AppError(503, "OPENAI_API_KEY non configurée");
  }
  return new OpenAI({ apiKey: env.OPENAI_API_KEY });
}

export async function extractBusinessData(prompt: string) {
  const openai = requireOpenAI();
  const model = env.OPENAI_MODEL;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const completion = await openai.chat.completions.create({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: prompt },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "erp_bulk_extraction",
            strict: true,
            schema: EXTRACTION_SCHEMA,
          },
        },
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) throw new Error("Réponse OpenAI vide");

      const extraction = JSON.parse(content) as BusinessExtraction;

      if (!extraction.jobs?.length) {
        throw new Error("Aucun client extrait");
      }
      if (!extraction.documentsToCreate?.length) {
        extraction.documentsToCreate = inferDocumentsFromPrompt(prompt);
      }
      if (extraction.vatRate == null) extraction.vatRate = 0.2;

      return { extraction, model };
    } catch (err) {
      lastError = err;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }

  throw lastError;
}

export async function transcribeAudio(buffer: Buffer, filename = "audio.webm"): Promise<string> {
  const openai = requireOpenAI();
  const file = new File([buffer], filename, { type: "audio/webm" });

  const transcription = await openai.audio.transcriptions.create({
    file,
    model: "whisper-1",
    language: "fr",
  });

  const text = transcription.text?.trim();
  if (!text) {
    throw new AppError(422, "Aucune parole détectée dans l'enregistrement");
  }

  return text;
}
