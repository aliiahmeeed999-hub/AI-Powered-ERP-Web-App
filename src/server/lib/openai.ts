import OpenAI from "openai";
import { env } from "../config/env.js";
import { AppError } from "./errors.js";
import { logOpenAICall } from "./ai/openaiTelemetry.js";
import type { ChatIntent, WorkflowState } from "./ai/chatTypes.js";

const LINE_ITEM_SCHEMA = {
  type: "object",
  properties: {
    product: { type: "string", description: "Nom du produit ou service" },
    quantity: { type: "number", description: "Quantité (> 0)" },
    unitPrice: { type: "number", description: "Prix unitaire HT en MAD" },
    description: {
      type: ["string", "null"],
      description: "Description détaillée optionnelle",
    },
  },
  required: ["product", "quantity", "unitPrice", "description"],
  additionalProperties: false,
};

const JOB_SCHEMA = {
  type: "object",
  properties: {
    client: {
      type: ["string", "null"],
      description: "Nom du client ou entreprise uniquement (pas de produits ni quantités)",
    },
    service: {
      type: "string",
      description: "Libellé court principal si une seule ligne, sinon résumé",
    },
    amountHT: {
      type: ["number", "null"],
      description: "Total HT en MAD (somme des lineItems si présents)",
    },
    lineItems: {
      type: "array",
      items: LINE_ITEM_SCHEMA,
      description: "Lignes détaillées produit/quantité/prix unitaire",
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
  required: ["client", "service", "amountHT", "lineItems", "address", "category", "description"],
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
      description: "Taux de TVA décimal (0.2 pour 20 %)",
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
- TVA par défaut: 20% (0.2) — utilise le taux EXACT si l'utilisateur le précise (ex: 12% → 0.12)
- client = nom de personne ou entreprise UNIQUEMENT (ex: "Ahmed", "InfoJob SARL") — jamais "Client Général"
- Si plusieurs produits: remplis lineItems avec product, quantity, unitPrice; amountHT = somme(qty × prix)
- Si un seul produit sans détail: lineItems peut être [] et utiliser service + amountHT
- Formats: "Ahmed 3 clim samsung 4200 facture" → client Ahmed, lineItem clim samsung qty 3, prix unitaire si total précisé
- documentsToCreate selon demande (devis→quote, facture→invoice, livraison→delivery_note)
- confidence: 90+ si clair, 70-89 si partiel, <70 si incertain
- Réponds uniquement via le schéma JSON structuré`;

export interface BusinessLineItem {
  product: string;
  quantity: number;
  unitPrice: number;
  description?: string | null;
}

export interface BusinessJob {
  client: string;
  service: string;
  amountHT: number | null;
  lineItems?: BusinessLineItem[];
  address?: string | null;
  category?: string;
  description?: string | null;
}

export interface BusinessExtraction {
  jobs: BusinessJob[];
  vatRate?: number;
  documentsToCreate: string[];
  confidence: number;
  extractionSource?: "openai" | "local-fallback";
}

export interface ChatCompletionMessage {
  role: "system" | "user" | "assistant";
  content: string;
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

function normalizeJobFromApi(job: BusinessJob): BusinessJob {
  const lineItems = job.lineItems?.length ? job.lineItems : undefined;
  let amountHT = job.amountHT;
  if (lineItems?.length) {
    amountHT = Math.round(
      lineItems.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0) * 100,
    ) / 100;
  }
  return {
    ...job,
    client: (job.client ?? "").trim(),
    service: (job.service ?? "").trim() || lineItems?.[0]?.product || "",
    lineItems,
    amountHT,
  };
}

function normalizeExtraction(extraction: BusinessExtraction, promptHint = ""): BusinessExtraction {
  if (!extraction.jobs?.length) {
    throw new Error("Aucun client extrait");
  }
  if (!extraction.documentsToCreate?.length) {
    extraction.documentsToCreate = inferDocumentsFromPrompt(promptHint);
  }
  if (extraction.vatRate == null) extraction.vatRate = 0.2;
  extraction.jobs = extraction.jobs.map(normalizeJobFromApi);
  extraction.extractionSource = "openai";
  return extraction;
}

export async function extractBusinessDataFromMessages(
  messages: ChatCompletionMessage[],
  options?: { existingDraft?: BusinessExtraction | null; unfilledFields?: string[] },
) {
  const openai = requireOpenAI();
  const model = env.OPENAI_MODEL;
  const started = Date.now();

  const contextParts: string[] = [];
  if (options?.existingDraft) {
    contextParts.push(
      `Brouillon existant (ne pas effacer les champs déjà remplis):\n${JSON.stringify(options.existingDraft, null, 2)}`,
    );
  }
  if (options?.unfilledFields?.length) {
    contextParts.push(`Champs encore manquants: ${options.unfilledFields.join(", ")}`);
  }

  const systemContent =
    contextParts.length > 0
      ? `${SYSTEM_PROMPT}\n\n${contextParts.join("\n\n")}`
      : SYSTEM_PROMPT;

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const completion = await openai.chat.completions.create({
        model,
        temperature: 0.2,
        messages: [{ role: "system", content: systemContent }, ...messages],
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

      logOpenAICall({
        model,
        source: "extraction",
        promptTokens: completion.usage?.prompt_tokens,
        completionTokens: completion.usage?.completion_tokens,
        totalTokens: completion.usage?.total_tokens,
        durationMs: Date.now() - started,
      });

      const extraction = normalizeExtraction(
        JSON.parse(content) as BusinessExtraction,
        messages.map((m) => m.content).join("\n"),
      );

      return { extraction, model, usage: completion.usage };
    } catch (err) {
      lastError = err;
      if (attempt < 2) await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }

  throw lastError;
}

export async function extractBusinessData(prompt: string) {
  return extractBusinessDataFromMessages([{ role: "user", content: prompt }]);
}

const CONVERSATIONAL_SYSTEM = `Tu es l'assistant ERP InfoJob pour une entreprise marocaine.
Réponds en français, de façon chaleureuse et naturelle (style ChatGPT), en 1 à 4 phrases.
Tu aides à créer devis, factures et bons de livraison.
Ne demande jamais de créer un document si l'utilisateur salue seulement ou remercie.
Ne mentionne pas JSON, API ou prompts système.`;

export async function generateConversationalResponse(input: {
  intent: ChatIntent;
  workflowState: WorkflowState;
  userMessage: string;
  recentMessages: ChatCompletionMessage[];
}): Promise<{ text: string; model: string; fallback: boolean }> {
  if (!env.OPENAI_API_KEY) {
    return {
      text: getOfflineConversationalFallback(input.intent, input.workflowState),
      model: "offline-fallback",
      fallback: true,
    };
  }

  const openai = requireOpenAI();
  const model = env.OPENAI_MODEL;
  const started = Date.now();

  const intentGuide: Record<string, string> = {
    greeting: "Accueille l'utilisateur chaleureusement et propose ton aide sans demander de montants.",
    general_conversation: "Réponds poliment (remerciement, small talk).",
    help: "Explique brièvement ce que tu peux faire (devis, factures, bons de livraison, recherche clients).",
    client_management: "Propose de rechercher un client ou créer un document pour lui.",
    client_search: "Indique que tu vas chercher le client demandé.",
    product_management: "Oriente vers le catalogue ou la création de document.",
    document_modification: "Explique comment modifier un document existant dans l'application.",
    document_search: "Explique où trouver les documents ou propose d'en créer un.",
    confirmation: "Confirme ou demande ce que l'utilisateur souhaite faire.",
    cancellation: "Confirme l'annulation avec bienveillance.",
    quote_accepted: "Propose de créer un bon de livraison suite à l'acceptation du devis.",
    delivery_completed: "Propose de générer la facture suite à la livraison.",
    unknown: "Demande poliment de préciser le besoin (devis, facture, livraison).",
  };

  try {
    const completion = await openai.chat.completions.create({
      model,
      temperature: 0.7,
      messages: [
        { role: "system", content: CONVERSATIONAL_SYSTEM },
        {
          role: "system",
          content: `Intent détecté: ${input.intent}. État workflow: ${input.workflowState}. Consigne: ${intentGuide[input.intent] ?? intentGuide.unknown}`,
        },
        ...input.recentMessages.slice(-8),
        { role: "user", content: input.userMessage },
      ],
    });

    const text = completion.choices[0]?.message?.content?.trim();
    if (!text) throw new Error("Réponse conversationnelle vide");

    logOpenAICall({
      model,
      source: "conversational",
      promptTokens: completion.usage?.prompt_tokens,
      completionTokens: completion.usage?.completion_tokens,
      totalTokens: completion.usage?.total_tokens,
      durationMs: Date.now() - started,
    });

    return { text, model, fallback: false };
  } catch (err) {
    logOpenAICall({
      model,
      source: "conversational",
      durationMs: Date.now() - started,
      fallback: true,
    });
    return {
      text: getOfflineConversationalFallback(input.intent, input.workflowState),
      model: "offline-fallback",
      fallback: true,
    };
  }
}

function getOfflineConversationalFallback(intent: ChatIntent, workflowState: WorkflowState): string {
  switch (intent) {
    case "greeting":
      return "Bonjour ! Comment puis-je vous aider aujourd'hui ?";
    case "general_conversation":
      return "Je vous en prie. N'hésitez pas si vous avez besoin d'autre chose.";
    case "help":
      return "Je peux créer des devis, factures et bons de livraison, rechercher des clients et vous guider pas à pas.";
    case "confirmation":
      return workflowState === "idle"
        ? "Que souhaitez-vous faire ? Je peux créer un devis, une facture ou un bon de livraison."
        : "D'accord. Continuez à me donner les informations manquantes.";
    case "cancellation":
      return "D'accord, j'annule la demande en cours. Comment puis-je vous aider ?";
    default:
      return "Je peux créer un devis, une facture ou un bon de livraison. Que souhaitez-vous faire ?";
  }
}

export async function transcribeAudio(buffer: Buffer, filename = "audio.webm"): Promise<string> {
  const openai = requireOpenAI();
  const file = new File([buffer], filename, { type: "audio/webm" });
  const started = Date.now();

  const transcription = await openai.audio.transcriptions.create({
    file,
    model: "whisper-1",
    language: "fr",
  });

  logOpenAICall({
    model: "whisper-1",
    source: "transcription",
    durationMs: Date.now() - started,
  });

  const text = transcription.text?.trim();
  if (!text) {
    throw new AppError(422, "Aucune parole détectée dans l'enregistrement");
  }

  return text;
}
