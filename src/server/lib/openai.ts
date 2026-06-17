import OpenAI from "openai";
import { env } from "../config/env.js";
import { AppError } from "./errors.js";

const EXTRACTION_SCHEMA = {
  type: "object",
  properties: {
    client: { type: "string", description: "Nom du client ou entreprise" },
    service: { type: "string", description: "Description du service ou prestation" },
    amountHT: {
      type: ["number", "null"],
      description: "Montant hors taxes en MAD, null si non spécifié",
    },
    address: {
      type: ["string", "null"],
      description: "Adresse de livraison si mentionnée",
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
      description: "Types de documents à générer selon la demande",
    },
    confidence: {
      type: "number",
      description: "Score de confiance de 0 à 100 sur l'extraction",
    },
  },
  required: ["client", "service", "amountHT", "documentsToCreate", "confidence"],
  additionalProperties: false,
};

const SYSTEM_PROMPT = `Tu es un assistant ERP pour une entreprise marocaine.
Analyse la demande de l'utilisateur et extrais les informations pour générer des documents commerciaux.

Règles:
- Devise: MAD (dirhams marocains)
- TVA par défaut: 20% (0.2)
- Si l'utilisateur demande tous les documents ou une chaîne complète, inclure: quote, delivery_note, invoice
- Si seulement "devis" → ["quote"]
- "bon de livraison" ou "livraison" → delivery_note
- "facture" → invoice
- confidence: 90+ si toutes les infos claires, 70-89 si partiel, <70 si très incertain
- Réponds uniquement via le schéma JSON structuré`;

export interface BusinessExtraction {
  client: string;
  service: string;
  amountHT: number | null;
  address?: string | null;
  vatRate?: number;
  documentsToCreate: string[];
  confidence: number;
}

function inferDocumentsFromPrompt(prompt: string): string[] {
  const lower = prompt.toLowerCase();
  const types = new Set<string>();

  if (lower.includes("devis")) types.add("quote");
  if (lower.includes("livraison") || lower.includes("bon de livraison")) types.add("delivery_note");
  if (lower.includes("facture")) types.add("invoice");

  if (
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
            name: "erp_extraction",
            strict: true,
            schema: EXTRACTION_SCHEMA,
          },
        },
      });

      const content = completion.choices[0]?.message?.content;
      if (!content) throw new Error("Réponse OpenAI vide");

      const extraction = JSON.parse(content) as BusinessExtraction;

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
