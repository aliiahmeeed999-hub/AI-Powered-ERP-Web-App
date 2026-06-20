import { env } from "../../config/env.js";
import { logger } from "../logger.js";
import OpenAI from "openai";
import { logOpenAICall } from "./openaiTelemetry.js";
import type {
  ChatIntent,
  IntentClassificationResult,
  IntentEntities,
  WorkflowState,
} from "./chatTypes.js";

export type { ChatIntent, WorkflowState, IntentClassificationResult, IntentEntities };

const DOCUMENT_INTENTS: ChatIntent[] = [
  "quote_creation",
  "invoice_creation",
  "delivery_note_creation",
];

const GREETING_ONLY_PATTERNS = [
  /^bonjour\s*[!.?]*$/i,
  /^bonsoir\s*[!.?]*$/i,
  /^salut\s*[!.?]*$/i,
  /^hello\s*[!.?]*$/i,
  /^hi\s*[!.?]*$/i,
  /^coucou\s*[!.?]*$/i,
  /^hey\s*[!.?]*$/i,
  /^salam\s*[!.?]*$/i,
  /^marhaba\s*[!.?]*$/i,
  /^السلام/i,
];

const GREETING_PREFIX = /^(bonjour|bonsoir|salut|hello|hi|coucou|hey|salam|marhaba)\b/i;

const THANKS_PATTERNS = [
  /^merci\b/i,
  /^thank/i,
  /^شكر/i,
  /^c\s*est bon\b/i,
  /^parfait\b/i,
  /^super\b/i,
  /^ok\s*merci/i,
];

const HELP_PATTERNS = [
  /comment\s+[çc]a\s+marche/i,
  /^aide\b/i,
  /^help\b/i,
  /j['']ai\s+besoin\s+d['']aide/i,
  /besoin\s+d['']aide/i,
  /que\s+pouvez[\-\s]vous\s+faire/i,
  /que\s+savez[\-\s]vous\s+faire/i,
  /comment\s+utiliser/i,
];

const CANCEL_PATTERNS = [
  /^annul/i,
  /^cancel/i,
  /^stop\b/i,
  /^abandon/i,
  /laisse\s+tomber/i,
  /oublie/i,
];

const CONFIRM_PATTERNS = [
  /^oui\b/i,
  /^yes\b/i,
  /^ok\b/i,
  /^d[\''']accord/i,
  /^confirme/i,
  /^valide/i,
  /^c[\''']est\s+correct/i,
];

const QUOTE_PATTERNS = [
  /\bdevis\b/i,
  /\bdevi\b/i,
  /\bquote\b/i,
  /fais\s+(?:un\s+|moi\s+un\s+|le\s+)?devis/i,
  /cr[ée]e?\s+(?:un\s+)?devis/i,
  /fai\s+(?:un\s+)?devi/i,
];

const INVOICE_PATTERNS = [
  /\bfacture\b/i,
  /\bfacutre\b/i,
  /\bfactur\b/i,
  /\binvoice\b/i,
  /fais\s+(?:une\s+)?facture/i,
  /cr[ée]e?\s+(?:une\s+)?facture/i,
];

const DELIVERY_PATTERNS = [
  /bon\s+de\s+livraison/i,
  /\blivraison\b/i,
  /delivery\s+note/i,
];

const CLIENT_SEARCH_PATTERNS = [
  /(?:cherch|trouv|retrouv).{0,25}\bclient\b/i,
  /\bclient\s+(?:nomm[ée]?|appel[ée]?|nom)\s/i,
];

const CLIENT_MGMT_PATTERNS = [
  /(?:ajout|cr[ée]e?|nouveau|liste|modifi|supprim).{0,20}\bclient/i,
];

const PRODUCT_MGMT_PATTERNS = [
  /(?:ajout|cr[ée]e?|nouveau|liste|modifi|supprim).{0,20}\bproduit/i,
  /produits?\s*&\s*services/i,
  /catalogue/i,
];

const DOC_SEARCH_PATTERNS = [
  /(?:cherch|trouv|o[ùu]\s+est|liste|affich|montre).{0,30}\b(?:devis|facture|bon|document|livraison)/i,
];

const DOC_MODIFY_PATTERNS = [
  /modifi.{0,20}\b(?:devis|facture|bon|document)/i,
  /corrige.{0,20}\b(?:devis|facture)/i,
];

const QUOTE_ACCEPTED_PATTERNS = [
  /devis\s+(?:a\s+[ée]t[ée]|est)\s+accept/i,
  /accept[ée]\s+(?:le\s+)?devis/i,
];

const DELIVERY_DONE_PATTERNS = [
  /livraison\s+(?:effectu[ée]e|faite|termin[ée]e)/i,
  /(?:bon\s+de\s+livraison|bl)\s+(?:livr[ée]|fait)/i,
];

const TYPO_INDICATORS = [
  /\bdevi\b/i,
  /\bfacutre\b/i,
  /\bfactur\b/i,
  /\bfai\s+un\b/i,
  /climatisat/i,
];

function normalizeMessage(message: string): string {
  return message.trim().replace(/\s+/g, " ");
}

export function isDocumentIntent(intent: ChatIntent): boolean {
  return DOCUMENT_INTENTS.includes(intent);
}

function inferDocumentTypes(message: string): string[] {
  const types: string[] = [];
  if (QUOTE_PATTERNS.some((p) => p.test(message))) types.push("quote");
  if (DELIVERY_PATTERNS.some((p) => p.test(message))) types.push("delivery_note");
  if (INVOICE_PATTERNS.some((p) => p.test(message))) types.push("invoice");
  return types;
}

function isGreetingOnly(message: string): boolean {
  const text = normalizeMessage(message);
  if (GREETING_ONLY_PATTERNS.some((p) => p.test(text))) return true;
  return false;
}

function isGreetingWithContext(message: string): boolean {
  const text = normalizeMessage(message);
  if (!GREETING_PREFIX.test(text)) return false;
  return !isGreetingOnly(text);
}

function likelyHasTypos(message: string): boolean {
  return TYPO_INDICATORS.some((p) => p.test(message));
}

export function classifyIntentLocally(
  message: string,
  workflowState: WorkflowState,
): IntentClassificationResult {
  const text = normalizeMessage(message);

  if (CANCEL_PATTERNS.some((p) => p.test(text))) {
    return { intent: "cancellation", confidence: 0.95, entities: {}, provider: "local" };
  }

  if (CONFIRM_PATTERNS.some((p) => p.test(text))) {
    return { intent: "confirmation", confidence: 0.88, entities: {}, provider: "local" };
  }

  if (QUOTE_ACCEPTED_PATTERNS.some((p) => p.test(text))) {
    return { intent: "quote_accepted", confidence: 0.9, entities: { documentTypes: ["delivery_note"] }, provider: "local" };
  }

  if (DELIVERY_DONE_PATTERNS.some((p) => p.test(text))) {
    return { intent: "delivery_completed", confidence: 0.9, entities: { documentTypes: ["invoice"] }, provider: "local" };
  }

  if (isGreetingOnly(text)) {
    return { intent: "greeting", confidence: 0.98, entities: {}, provider: "local" };
  }

  if (isGreetingWithContext(text)) {
    return { intent: "general_conversation", confidence: 0.75, entities: {}, provider: "local" };
  }

  if (THANKS_PATTERNS.some((p) => p.test(text))) {
    return { intent: "general_conversation", confidence: 0.95, entities: {}, provider: "local" };
  }

  if (HELP_PATTERNS.some((p) => p.test(text))) {
    return { intent: "help", confidence: 0.95, entities: {}, provider: "local" };
  }

  if (CLIENT_SEARCH_PATTERNS.some((p) => p.test(text))) {
    const nameMatch = text.match(/client\s+([A-Za-zÀ-ü][A-Za-zÀ-ü0-9\s'-]{1,40})/i);
    return {
      intent: "client_search",
      confidence: 0.9,
      entities: { clientName: nameMatch?.[1]?.trim() },
      provider: "local",
    };
  }

  if (CLIENT_MGMT_PATTERNS.some((p) => p.test(text))) {
    return { intent: "client_management", confidence: 0.85, entities: {}, provider: "local" };
  }

  if (PRODUCT_MGMT_PATTERNS.some((p) => p.test(text))) {
    return { intent: "product_management", confidence: 0.85, entities: {}, provider: "local" };
  }

  if (DOC_MODIFY_PATTERNS.some((p) => p.test(text))) {
    return { intent: "document_modification", confidence: 0.85, entities: {}, provider: "local" };
  }

  if (DOC_SEARCH_PATTERNS.some((p) => p.test(text))) {
    return { intent: "document_search", confidence: 0.85, entities: {}, provider: "local" };
  }

  const docTypes = inferDocumentTypes(text);
  if (docTypes.length === 1 && docTypes[0] === "quote") {
    return { intent: "quote_creation", confidence: likelyHasTypos(text) ? 0.75 : 0.92, entities: { documentTypes: ["quote"] }, provider: "local" };
  }
  if (docTypes.length === 1 && docTypes[0] === "invoice") {
    return { intent: "invoice_creation", confidence: likelyHasTypos(text) ? 0.75 : 0.92, entities: { documentTypes: ["invoice"] }, provider: "local" };
  }
  if (docTypes.length === 1 && docTypes[0] === "delivery_note") {
    return { intent: "delivery_note_creation", confidence: 0.9, entities: { documentTypes: ["delivery_note"] }, provider: "local" };
  }
  if (docTypes.length > 0) {
    return { intent: "quote_creation", confidence: 0.78, entities: { documentTypes: docTypes }, provider: "local" };
  }

  if (workflowState !== "idle") {
    return { intent: "unknown", confidence: 0.65, entities: {}, provider: "local" };
  }

  if (text.length <= 3 || /^\.+$/.test(text)) {
    return { intent: "unknown", confidence: 0.5, entities: {}, provider: "local" };
  }

  return { intent: "unknown", confidence: 0.4, entities: {}, provider: "local" };
}

function shouldConfirmWithOpenAI(
  local: IntentClassificationResult,
  message: string,
  workflowState: WorkflowState,
): boolean {
  if (!env.OPENAI_API_KEY) return false;
  if (likelyHasTypos(message)) return true;
  if (local.confidence < 0.9) return true;
  if (local.intent === "unknown") return true;
  if (isGreetingWithContext(message)) return true;
  if (isDocumentIntent(local.intent) && local.confidence < 0.92) return true;
  return false;
}

const INTENT_SCHEMA = {
  type: "object",
  properties: {
    intent: {
      type: "string",
      enum: [
        "greeting",
        "general_conversation",
        "help",
        "quote_creation",
        "invoice_creation",
        "delivery_note_creation",
        "client_management",
        "client_search",
        "product_management",
        "document_modification",
        "document_search",
        "quote_accepted",
        "delivery_completed",
        "confirmation",
        "cancellation",
        "unknown",
      ],
    },
    confidence: { type: "number" },
    entities: {
      type: "object",
      properties: {
        documentTypes: {
          type: "array",
          items: { type: "string", enum: ["quote", "delivery_note", "invoice"] },
        },
        clientName: { type: ["string", "null"] },
        productName: { type: ["string", "null"] },
      },
      required: ["documentTypes", "clientName", "productName"],
      additionalProperties: false,
    },
  },
  required: ["intent", "confidence", "entities"],
  additionalProperties: false,
};

async function classifyIntentWithOpenAI(
  message: string,
  workflowState: WorkflowState,
  recentContext?: string,
): Promise<IntentClassificationResult> {
  const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });
  const model = env.OPENAI_MODEL;
  const started = Date.now();

  const completion = await openai.chat.completions.create({
    model,
    temperature: 0,
    messages: [
      {
        role: "system",
        content: `Classifie l'intention du message pour un ERP marocain. Tolère les fautes (devi→devis, facutre→facture). "bonjour" seul = greeting. "bonsoir je viens de terminer un chantier" = general_conversation (pas greeting). "cherche le client Ahmed" = client_search.`,
      },
      {
        role: "user",
        content: recentContext
          ? `Workflow: ${workflowState}\nContexte:\n${recentContext}\n\nMessage:\n${message}`
          : `Workflow: ${workflowState}\nMessage:\n${message}`,
      },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: "chat_intent", strict: true, schema: INTENT_SCHEMA },
    },
  });

  logOpenAICall({
    model,
    source: "intent",
    promptTokens: completion.usage?.prompt_tokens,
    completionTokens: completion.usage?.completion_tokens,
    totalTokens: completion.usage?.total_tokens,
    durationMs: Date.now() - started,
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("Intent OpenAI vide");

  const parsed = JSON.parse(content) as {
    intent: ChatIntent;
    confidence: number;
    entities: IntentEntities;
  };

  return {
    intent: parsed.intent,
    confidence: parsed.confidence,
    entities: {
      documentTypes: parsed.entities?.documentTypes ?? undefined,
      clientName: parsed.entities?.clientName ?? undefined,
      productName: parsed.entities?.productName ?? undefined,
    },
    provider: "openai",
    model,
  };
}

export async function classifyIntent(
  message: string,
  workflowState: WorkflowState,
  recentContext?: string,
): Promise<IntentClassificationResult> {
  const local = classifyIntentLocally(message, workflowState);

  if (!shouldConfirmWithOpenAI(local, message, workflowState)) {
    logger.debug(
      { detected_intent: local.intent, current_state: workflowState, confidence: local.confidence, provider: "local" },
      "Intent classified locally",
    );
    return local;
  }

  if (!env.OPENAI_API_KEY) {
    return local;
  }

  try {
    const result = await classifyIntentWithOpenAI(message, workflowState, recentContext);
    logger.debug(
      {
        detected_intent: result.intent,
        current_state: workflowState,
        confidence: result.confidence,
        extracted_entities: result.entities,
        provider: "openai",
      },
      "Intent classified via OpenAI",
    );
    return result;
  } catch (err) {
    logger.warn({ err, message: message.slice(0, 80) }, "OpenAI intent classification failed — using local");
    return local;
  }
}

export function resolveWorkflowStateFromValidation(
  validation: { valid: boolean; missingQuestions: { field: string }[] },
  currentState: WorkflowState,
): WorkflowState {
  if (validation.valid) return "confirm_summary";

  const fields = new Set(validation.missingQuestions.map((q) => q.field));
  if (fields.has("client")) return "collecting_client";
  if (fields.has("service") || fields.has("lineItem.product")) return "collecting_products";
  if (fields.has("amountHT") || fields.has("lineItem.unitPrice") || fields.has("lineItem.quantity") || fields.has("vatRate") || fields.has("documentsToCreate")) {
    return "collecting_details";
  }

  return currentState === "idle" ? "collecting_client" : currentState;
}

export function intentToDocumentTypes(intent: ChatIntent): string[] | undefined {
  switch (intent) {
    case "quote_creation":
      return ["quote"];
    case "invoice_creation":
      return ["invoice"];
    case "delivery_note_creation":
      return ["delivery_note"];
    case "quote_accepted":
      return ["delivery_note"];
    case "delivery_completed":
      return ["invoice"];
    default:
      return undefined;
  }
}

/** @deprecated Use generateConversationalResponse from openai.ts */
export function getConversationalResponse(_intent: ChatIntent, _workflowState: WorkflowState): string {
  return "";
}
