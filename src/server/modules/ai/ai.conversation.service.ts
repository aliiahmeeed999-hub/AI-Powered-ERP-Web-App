import type { Prisma } from "@prisma/client";
import { Prisma as PrismaClient } from "@prisma/client";

import { prisma } from "../../lib/prisma.js";
import { AppError, NotFoundError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { extractBusinessDataFromChat } from "../../lib/ai/aiProvider.js";
import {
  buildConfirmationSummary,
  formatMissingQuestionsMessage,
  getUnfilledFields,
  validateDraft,
  type ValidationQuestion,
} from "../../lib/ai/validation.js";
import { mergeExtractionDraft } from "../../lib/ai/draftMerge.js";
import { resolveDocumentsToCreate } from "../../lib/ai/documentTypes.js";
import {
  searchClientMatches,
  searchProductMatches,
  type ClientMatchOption,
  type ProductMatchOption,
} from "../../lib/ai/conversationSearch.js";
import {
  classifyIntent,
  intentToDocumentTypes,
  isDocumentIntent,
  resolveWorkflowStateFromValidation,
  type ChatIntent,
  type WorkflowState,
} from "../../lib/ai/intentClassifier.js";
import { generateConversationalResponse, type ChatCompletionMessage } from "../../lib/openai.js";
import type { AISettings } from "../../lib/ai/aiSettings.js";
import type { BusinessExtraction } from "../../lib/openai.js";
import { detectConfirmationIntent, detectFullCancellation } from "../../lib/ai/detectConfirmationIntent.js";
import { buildPendingDocumentForConversation } from "../../lib/ai/pendingDocument.js";
import type { AIResponseAction, DocumentCreationPayload } from "../../types/aiDocumentFlow.js";
import { emitDashboardRefresh } from "../../realtime/socketServer.js";
import { getClient } from "../clients/client.service.js";
import { createDocumentsFromExtraction } from "../documents/document.service.js";
import * as aiService from "./ai.service.js";

export type AIConversationStep =
  | "conversation"
  | "ask_missing_fields"
  | "select_client"
  | "select_product"
  | "confirm_summary"
  | "generate_documents"
  | "done"
  | "error";

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
}

export interface ChatSuggestion {
  type: "client" | "product";
  id: string;
  label: string;
  meta?: string;
  jobIndex?: number;
}

export interface PendingDisambiguation {
  type: "client" | "product";
  jobIndex: number;
  query: string;
}

export interface ChatTurnInput {
  organizationId: string;
  userId: string;
  message: string;
  clientId?: string;
  selection?: {
    type: "client" | "product";
    id: string;
    jobIndex?: number;
  };
  sourceType?: string;
  sourceFileName?: string;
  aiSettings: AISettings;
}

export interface ChatTurnResult {
  stateId: string;
  step: AIConversationStep;
  workflowState: WorkflowState;
  intent?: ChatIntent;
  assistantMessage: string;
  messages: ChatMessage[];
  extractedDraft?: BusinessExtraction;
  suggestions?: ChatSuggestion[];
  missingQuestions?: ValidationQuestion[];
  summary?: string;
  provider?: string;
  model?: string;
  fallbackReason?: string;
  session?: ChatConfirmResult["session"];
  documents?: ChatConfirmResult["documents"];
  documentBatches?: ChatConfirmResult["documentBatches"];
  totalDocuments?: number;
  clientCount?: number;
  productsSynced?: ChatConfirmResult["productsSynced"];
  action?: AIResponseAction;
  pendingDocument?: DocumentCreationPayload;
}

export interface ChatConfirmResult {
  stateId: string;
  step: "done";
  assistantMessage: string;
  session: Awaited<ReturnType<typeof aiService.saveAISession>>;
  documents: Awaited<ReturnType<typeof createDocumentsFromExtraction>>["documents"];
  documentBatches?: Awaited<ReturnType<typeof createDocumentsFromExtraction>>["batches"];
  totalDocuments?: number;
  clientCount?: number;
  productsSynced?: Awaited<ReturnType<typeof createDocumentsFromExtraction>>["productsSynced"];
}

function nowIso(): string {
  return new Date().toISOString();
}

function parseJsonArray<T>(value: Prisma.JsonValue | null | undefined): T[] {
  if (!value || !Array.isArray(value)) return [];
  return value as T[];
}

function parseJsonRecord(value: Prisma.JsonValue | null | undefined): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, string>;
}

function parseDraft(value: Prisma.JsonValue | null | undefined): BusinessExtraction | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as unknown as BusinessExtraction;
}

function buildChatCompletionMessages(messages: ChatMessage[]): ChatCompletionMessage[] {
  return messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));
}

function buildConversationPrompt(messages: ChatMessage[]): string {
  return messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => `${m.role === "user" ? "Utilisateur" : "Assistant"}: ${m.content}`)
    .join("\n\n");
}

function isWorkflowIntent(intent: ChatIntent): boolean {
  return isDocumentIntent(intent);
}

function applyClientSelection(
  draft: BusinessExtraction,
  jobIndex: number,
  company: string,
): BusinessExtraction {
  const jobs = draft.jobs.map((job, index) =>
    index === jobIndex ? { ...job, client: company } : job,
  );
  return { ...draft, jobs };
}

function applySelectedClients(
  draft: BusinessExtraction,
  selectedClientIds: Record<string, string>,
  clientLabels: Record<string, string>,
): BusinessExtraction {
  const jobs = draft.jobs.map((job, index) => {
    const selectedId = selectedClientIds[String(index)];
    if (selectedId && clientLabels[selectedId]) {
      return { ...job, client: clientLabels[selectedId] };
    }
    return job;
  });
  return { ...draft, jobs };
}

function toClientSuggestions(
  matches: ClientMatchOption[],
  jobIndex: number,
): ChatSuggestion[] {
  return matches.map((m) => ({
    type: "client" as const,
    id: m.id,
    label: m.company,
    meta: m.name !== m.company ? m.name : undefined,
    jobIndex,
  }));
}

function toProductSuggestions(
  matches: ProductMatchOption[],
  jobIndex: number,
): ChatSuggestion[] {
  return matches.map((m) => ({
    type: "product" as const,
    id: m.id,
    label: m.name,
    meta: `${m.price.toLocaleString("fr-FR")} MAD`,
    jobIndex,
  }));
}

async function loadOrCreateConversation(organizationId: string, userId: string) {
  const existing = await prisma.aIConversation.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });
  if (existing && existing.status === "active") return existing;

  if (existing) {
    return prisma.aIConversation.update({
      where: { id: existing.id },
      data: {
        messages: [],
        draftExtraction: PrismaClient.JsonNull,
        missingFields: PrismaClient.JsonNull,
        validationErrors: PrismaClient.JsonNull,
        selectedClientId: null,
        selectedClientIds: PrismaClient.JsonNull,
        selectedProductIds: PrismaClient.JsonNull,
        clientMatches: PrismaClient.JsonNull,
        productMatches: PrismaClient.JsonNull,
        pendingDisambiguation: PrismaClient.JsonNull,
        workflowState: "idle",
        currentIntent: null,
        step: "conversation",
        status: "active",
        sourceType: null,
        sourceFileName: null,
      },
    });
  }

  return prisma.aIConversation.create({
    data: {
      organizationId,
      userId,
      messages: [],
      step: "conversation",
      status: "active",
      workflowState: "idle",
    },
  });
}

async function resolveClientLabels(
  organizationId: string,
  selectedClientIds: Record<string, string>,
): Promise<Record<string, string>> {
  const labels: Record<string, string> = {};
  const uniqueIds = [...new Set(Object.values(selectedClientIds))];
  await Promise.all(
    uniqueIds.map(async (id) => {
      const client = await getClient(organizationId, id);
      labels[id] = client.company;
    }),
  );
  return labels;
}

function parseWorkflowState(value: string | null | undefined): WorkflowState {
  const allowed: WorkflowState[] = [
    "idle",
    "collecting_client",
    "collecting_products",
    "collecting_details",
    "confirm_summary",
    "done",
  ];
  if (value && allowed.includes(value as WorkflowState)) {
    return value as WorkflowState;
  }
  return "idle";
}

function shouldEnterDocumentWorkflow(
  intent: ChatIntent,
  workflowState: WorkflowState,
  hasSelection: boolean,
  sourceType: string,
  message: string,
): boolean {
  if (hasSelection) return true;
  if (isWorkflowIntent(intent)) return true;
  if (sourceType === "document" && message.length > 50) return true;
  if (message.includes("[Document importé")) return true;

  const conversationalInterrupt = [
    "greeting",
    "general_conversation",
    "help",
    "client_management",
    "client_search",
    "product_management",
    "document_modification",
    "document_search",
  ].includes(intent);

  if (workflowState !== "idle") {
    if (conversationalInterrupt) return false;
    return true;
  }

  return false;
}

async function saveConversationTurn(
  conversationId: string,
  data: {
    messages: ChatMessage[];
    step: AIConversationStep;
    workflowState: WorkflowState;
    currentIntent: ChatIntent | null;
    draftExtraction?: BusinessExtraction | null;
    missingFields?: ValidationQuestion[];
    validationErrors?: string[];
    selectedClientId?: string | null;
    selectedClientIds?: Record<string, string>;
    selectedProductIds?: Record<string, string>;
    clientMatches?: Record<string, ClientMatchOption[]>;
    productMatches?: Record<string, ProductMatchOption[]>;
    pendingDisambiguation?: PendingDisambiguation | null;
    sourceType?: string | null;
    sourceFileName?: string | null;
  },
) {
  return prisma.aIConversation.update({
    where: { id: conversationId },
    data: {
      messages: data.messages as unknown as Prisma.InputJsonValue,
      step: data.step,
      workflowState: data.workflowState,
      currentIntent: data.currentIntent,
      status: "active",
      draftExtraction:
        data.draftExtraction === null
          ? PrismaClient.JsonNull
          : data.draftExtraction
            ? (data.draftExtraction as unknown as Prisma.InputJsonValue)
            : undefined,
      missingFields: data.missingFields
        ? (data.missingFields as unknown as Prisma.InputJsonValue)
        : PrismaClient.JsonNull,
      validationErrors: data.validationErrors
        ? (data.validationErrors as unknown as Prisma.InputJsonValue)
        : PrismaClient.JsonNull,
      selectedClientId: data.selectedClientId,
      selectedClientIds: data.selectedClientIds
        ? (data.selectedClientIds as unknown as Prisma.InputJsonValue)
        : PrismaClient.JsonNull,
      selectedProductIds: data.selectedProductIds
        ? (data.selectedProductIds as unknown as Prisma.InputJsonValue)
        : PrismaClient.JsonNull,
      clientMatches: data.clientMatches
        ? (data.clientMatches as unknown as Prisma.InputJsonValue)
        : PrismaClient.JsonNull,
      productMatches: data.productMatches
        ? (data.productMatches as unknown as Prisma.InputJsonValue)
        : PrismaClient.JsonNull,
      pendingDisambiguation:
        data.pendingDisambiguation === null
          ? PrismaClient.JsonNull
          : data.pendingDisambiguation
            ? (data.pendingDisambiguation as unknown as Prisma.InputJsonValue)
            : undefined,
      sourceType: data.sourceType,
      sourceFileName: data.sourceFileName,
    },
  });
}

export async function processChatTurn(input: ChatTurnInput): Promise<ChatTurnResult> {
  const conversation = await loadOrCreateConversation(input.organizationId, input.userId);
  const messages = parseJsonArray<ChatMessage>(conversation.messages);
  let workflowState = parseWorkflowState(conversation.workflowState);
  let selectedClientId = conversation.selectedClientId;
  let selectedClientIds = parseJsonRecord(conversation.selectedClientIds);
  let selectedProductIds = parseJsonRecord(conversation.selectedProductIds);
  let sourceType = conversation.sourceType ?? input.sourceType ?? "text";
  let sourceFileName = conversation.sourceFileName ?? input.sourceFileName;
  const hasSelection = Boolean(input.selection);

  if (input.sourceType) sourceType = input.sourceType;
  if (input.sourceFileName) sourceFileName = input.sourceFileName;

  if (input.selection?.type === "client") {
    const jobIndex = input.selection.jobIndex ?? 0;
    if (conversation.draftExtraction) {
      const draft = parseDraft(conversation.draftExtraction);
      if (draft) {
        const client = await getClient(input.organizationId, input.selection.id);
        if (draft.jobs.length === 1) {
          selectedClientId = input.selection.id;
        }
        selectedClientIds = { ...selectedClientIds, [String(jobIndex)]: input.selection.id };
        messages.push({
          role: "user",
          content: `Client sélectionné : ${client.company}`,
          timestamp: nowIso(),
        });
      }
    }
  } else if (input.selection?.type === "product") {
    const jobIndex = input.selection.jobIndex ?? 0;
    selectedProductIds = {
      ...selectedProductIds,
      [String(jobIndex)]: input.selection.id,
    };
    messages.push({
      role: "user",
      content: `Produit sélectionné (poste ${jobIndex + 1})`,
      timestamp: nowIso(),
    });
  } else if (input.message.trim()) {
    messages.push({
      role: "user",
      content: input.message.trim(),
      timestamp: nowIso(),
    });
  }

  if (input.clientId && !selectedClientId) {
    selectedClientId = input.clientId;
  }

  const latestUserMessage =
    input.selection?.type === "client"
      ? `Client sélectionné`
      : input.selection?.type === "product"
        ? `Produit sélectionné`
        : input.message.trim();

  const recentContext = buildConversationPrompt(messages.slice(-6));
  const intentResult = await classifyIntent(latestUserMessage, workflowState, recentContext);
  let intent = intentResult.intent;

  logger.info(
    {
      detected_intent: intent,
      current_state: workflowState,
      extracted_entities: intentResult.entities,
      confidence: intentResult.confidence,
      userId: input.userId,
      organizationId: input.organizationId,
    },
    "Chat intent classified",
  );

  if (detectFullCancellation(latestUserMessage)) {
    const assistantMessage =
      "Très bien, demande annulée. N'hésitez pas à décrire un nouveau besoin quand vous voulez.";
    messages.push({ role: "assistant", content: assistantMessage, timestamp: nowIso() });
    const updated = await saveConversationTurn(conversation.id, {
      messages,
      step: "conversation",
      workflowState: "idle",
      currentIntent: null,
      draftExtraction: null,
      missingFields: [],
      validationErrors: [],
      selectedClientId: null,
      selectedClientIds: {},
      selectedProductIds: {},
      clientMatches: {},
      productMatches: {},
      pendingDisambiguation: null,
      sourceType: null,
      sourceFileName: null,
    });
    return {
      stateId: updated.id,
      step: "conversation",
      workflowState: "idle",
      intent: "cancellation",
      action: "reset",
      assistantMessage,
      messages: parseJsonArray<ChatMessage>(updated.messages),
    };
  }

  if (intent === "cancellation") {
    const conv = await generateConversationalResponse({
      intent,
      workflowState,
      userMessage: latestUserMessage,
      recentMessages: buildChatCompletionMessages(messages),
    });
    const assistantMessage = conv.text;
    messages.push({ role: "assistant", content: assistantMessage, timestamp: nowIso() });

    const updated = await saveConversationTurn(conversation.id, {
      messages,
      step: "conversation",
      workflowState: "idle",
      currentIntent: null,
      draftExtraction: null,
      missingFields: [],
      validationErrors: [],
      selectedClientId: null,
      selectedClientIds: {},
      selectedProductIds: {},
      clientMatches: {},
      productMatches: {},
      pendingDisambiguation: null,
      sourceType: null,
      sourceFileName: null,
    });

    logger.info({ detected_intent: intent, current_state: "idle" }, "Workflow cancelled");

    return {
      stateId: updated.id,
      step: "conversation",
      workflowState: "idle",
      intent,
      assistantMessage,
      messages: parseJsonArray<ChatMessage>(updated.messages),
      provider: conv.fallback ? "local" : "openai",
      model: conv.model,
      fallbackReason: conv.fallback ? "Réponse de secours (OpenAI indisponible)" : undefined,
    };
  }

  if (
    conversation.step === "confirm_summary" &&
    input.message.trim() &&
    !hasSelection
  ) {
    const draftForConfirm = parseDraft(conversation.draftExtraction);
    const selectedForConfirm =
      selectedClientId ||
      parseJsonRecord(conversation.selectedClientIds)["0"] ||
      null;
    const pendingDocument = draftForConfirm
      ? buildPendingDocumentForConversation(draftForConfirm, selectedForConfirm)
      : undefined;
    const confirmIntent = detectConfirmationIntent(latestUserMessage);

    if (confirmIntent === "yes") {
      const confirmResult = await confirmChatConversation(
        input.organizationId,
        input.userId,
        conversation.id,
        input.aiSettings,
      );
      const finalMessages = parseJsonArray<ChatMessage>(
        (
          await prisma.aIConversation.findUnique({
            where: { id: conversation.id },
            select: { messages: true },
          })
        )?.messages,
      );

      return {
        stateId: confirmResult.stateId,
        step: "done",
        workflowState: "done",
        intent: "confirmation",
        action: "created",
        assistantMessage: confirmResult.assistantMessage,
        messages: finalMessages.length > 0 ? finalMessages : messages,
        session: confirmResult.session,
        documents: confirmResult.documents,
        documentBatches: confirmResult.documentBatches,
        totalDocuments: confirmResult.totalDocuments,
        clientCount: confirmResult.clientCount,
        productsSynced: confirmResult.productsSynced,
        pendingDocument,
      };
    }

    if (confirmIntent === "no") {
      const assistantMessage =
        "D'accord, je n'ai rien créé. Souhaitez-vous modifier certaines informations, ou annuler complètement ?";
      messages.push({ role: "assistant", content: assistantMessage, timestamp: nowIso() });
      const updated = await saveConversationTurn(conversation.id, {
        messages,
        step: "confirm_summary",
        workflowState: "confirm_summary",
        currentIntent: intent,
        draftExtraction: draftForConfirm,
        sourceType,
        sourceFileName,
      });
      return {
        stateId: updated.id,
        step: "confirm_summary",
        workflowState: "confirm_summary",
        intent,
        action: "cancelled",
        assistantMessage,
        messages: parseJsonArray<ChatMessage>(updated.messages),
        extractedDraft: draftForConfirm ?? undefined,
        pendingDocument,
      };
    }

    if (confirmIntent === "ambiguous") {
      const assistantMessage =
        "Je ne suis pas sûr de comprendre. Voulez-vous confirmer la création, modifier quelque chose, ou annuler ?";
      messages.push({ role: "assistant", content: assistantMessage, timestamp: nowIso() });
      const updated = await saveConversationTurn(conversation.id, {
        messages,
        step: "confirm_summary",
        workflowState: "confirm_summary",
        currentIntent: intent,
        draftExtraction: draftForConfirm,
        sourceType,
        sourceFileName,
      });
      return {
        stateId: updated.id,
        step: "confirm_summary",
        workflowState: "confirm_summary",
        intent,
        action: "clarify",
        assistantMessage,
        messages: parseJsonArray<ChatMessage>(updated.messages),
        extractedDraft: draftForConfirm ?? undefined,
        pendingDocument,
      };
    }
  }

  const enterDocumentWorkflow = shouldEnterDocumentWorkflow(
    intent,
    workflowState,
    hasSelection,
    sourceType,
    latestUserMessage,
  );

  if (!enterDocumentWorkflow) {
    if (intent === "confirmation" && conversation.step === "confirm_summary") {
      const confirmResult = await confirmChatConversation(
        input.organizationId,
        input.userId,
        conversation.id,
        input.aiSettings,
      );
      const finalMessages = parseJsonArray<ChatMessage>(
        (
          await prisma.aIConversation.findUnique({
            where: { id: conversation.id },
            select: { messages: true },
          })
        )?.messages,
      );

      return {
        stateId: confirmResult.stateId,
        step: "done",
        workflowState: "done",
        intent,
        assistantMessage: confirmResult.assistantMessage,
        messages: finalMessages.length > 0 ? finalMessages : messages,
        session: confirmResult.session,
        documents: confirmResult.documents,
        documentBatches: confirmResult.documentBatches,
        totalDocuments: confirmResult.totalDocuments,
        clientCount: confirmResult.clientCount,
        productsSynced: confirmResult.productsSynced,
      };
    }

    if (intent === "quote_accepted" || intent === "delivery_completed") {
      const docTypes = intentToDocumentTypes(intent) ?? [];
      const conv = await generateConversationalResponse({
        intent,
        workflowState,
        userMessage: latestUserMessage,
        recentMessages: buildChatCompletionMessages(messages),
      });
      const nextDoc = docTypes[0] === "delivery_note" ? "bon de livraison" : "facture";
      const assistantMessage = `${conv.text}\n\nPour créer la ${nextDoc}, indiquez le client et les détails (produits, quantités, montants).`;
      messages.push({ role: "assistant", content: assistantMessage, timestamp: nowIso() });

      const seedDraft: BusinessExtraction = {
        jobs: [{ client: "", service: "", amountHT: null, lineItems: [] }],
        documentsToCreate: docTypes,
        confidence: 60,
      };

      const updated = await saveConversationTurn(conversation.id, {
        messages,
        step: "ask_missing_fields",
        workflowState: "collecting_client",
        currentIntent: intent,
        draftExtraction: seedDraft,
        missingFields: [{ field: "client", question: "Pour quel client ?" }],
        sourceType,
        sourceFileName,
      });

      return {
        stateId: updated.id,
        step: "ask_missing_fields",
        workflowState: "collecting_client",
        intent,
        assistantMessage,
        messages: parseJsonArray<ChatMessage>(updated.messages),
        extractedDraft: seedDraft,
        missingQuestions: [{ field: "client", question: "Pour quel client ?" }],
        provider: conv.fallback ? "local" : "openai",
        model: conv.model,
        fallbackReason: conv.fallback ? "Réponse de secours (OpenAI indisponible)" : undefined,
      };
    }

    if (intent === "client_search") {
      const query =
        intentResult.entities.clientName ??
        (latestUserMessage.replace(/.*client\s+/i, "").trim() || latestUserMessage);
      const matches = await searchClientMatches(input.organizationId, query, 5);
      const matchLines =
        matches.length > 0
          ? matches.map((m) => `• ${m.company}${m.name !== m.company ? ` (${m.name})` : ""}`).join("\n")
          : "Aucun client correspondant trouvé dans la base.";

      const conv = await generateConversationalResponse({
        intent: "client_search",
        workflowState,
        userMessage: `${latestUserMessage}\n\nRésultats trouvés:\n${matchLines}`,
        recentMessages: buildChatCompletionMessages(messages),
      });

      const assistantMessage =
        matches.length > 0
          ? `${conv.text}\n\n${matchLines}\n\nSouhaitez-vous créer un document pour l'un de ces clients ?`
          : conv.text;

      messages.push({ role: "assistant", content: assistantMessage, timestamp: nowIso() });

      const suggestions = matches.map((m) => ({
        type: "client" as const,
        id: m.id,
        label: m.company,
        meta: m.name !== m.company ? m.name : undefined,
        jobIndex: 0,
      }));

      const updated = await saveConversationTurn(conversation.id, {
        messages,
        step: "conversation",
        workflowState: "idle",
        currentIntent: intent,
        sourceType,
        sourceFileName,
        clientMatches: { "0": matches },
      });

      return {
        stateId: updated.id,
        step: "conversation",
        workflowState: "idle",
        intent,
        assistantMessage,
        messages: parseJsonArray<ChatMessage>(updated.messages),
        suggestions,
        provider: conv.fallback ? "local" : "openai",
        model: conv.model,
      };
    }

    const conv = await generateConversationalResponse({
      intent,
      workflowState,
      userMessage: latestUserMessage,
      recentMessages: buildChatCompletionMessages(messages),
    });
    const assistantMessage = conv.text;
    messages.push({ role: "assistant", content: assistantMessage, timestamp: nowIso() });

    const preserveWorkflow =
      workflowState !== "idle" &&
      !["greeting", "cancellation"].includes(intent);

    const updated = await saveConversationTurn(conversation.id, {
      messages,
      step: preserveWorkflow ? (conversation.step as AIConversationStep) : "conversation",
      workflowState: preserveWorkflow ? workflowState : "idle",
      currentIntent: intent,
      sourceType,
      sourceFileName,
    });

    logger.info(
      {
        detected_intent: intent,
        current_state: preserveWorkflow ? workflowState : "idle",
        missing_fields: [],
      },
      "Conversational response — no document workflow",
    );

    return {
      stateId: updated.id,
      step: preserveWorkflow ? (conversation.step as AIConversationStep) : "conversation",
      workflowState: preserveWorkflow ? workflowState : "idle",
      intent,
      assistantMessage,
      messages: parseJsonArray<ChatMessage>(updated.messages),
      extractedDraft: preserveWorkflow
        ? (parseDraft(conversation.draftExtraction) ?? undefined)
        : undefined,
      provider: conv.fallback ? "local" : "openai",
      model: conv.model,
      fallbackReason: conv.fallback ? "Réponse de secours (OpenAI indisponible)" : undefined,
    };
  }

  if (isWorkflowIntent(intent)) {
    workflowState = "collecting_client";
  } else if (workflowState === "idle") {
    workflowState = "collecting_client";
  }

  const existingDraft = parseDraft(conversation.draftExtraction);
  const chatMessages = buildChatCompletionMessages(messages);
  const unfilledFields = existingDraft ? [...getUnfilledFields(existingDraft)] : undefined;

  let extractionResult;
  try {
    extractionResult = await extractBusinessDataFromChat(chatMessages, {
      allowLocalFallback: false,
      existingDraft,
      unfilledFields,
    });
  } catch (err) {
    const message =
      err instanceof AppError
        ? err.message
        : "Impossible d'analyser votre demande pour le moment. Pouvez-vous reformuler ?";
    messages.push({ role: "assistant", content: message, timestamp: nowIso() });
    const updated = await saveConversationTurn(conversation.id, {
      messages,
      step: "error",
      workflowState,
      currentIntent: intent,
      draftExtraction: existingDraft,
      sourceType,
      sourceFileName,
    });
    return {
      stateId: updated.id,
      step: "error",
      workflowState,
      intent,
      assistantMessage: message,
      messages: parseJsonArray<ChatMessage>(updated.messages),
      extractedDraft: existingDraft ?? undefined,
    };
  }

  const { extraction, provider, model, fallbackReason } = extractionResult;

  let draft = mergeExtractionDraft(existingDraft, extraction);
  const conversationText = messages
    .filter((m) => m.role === "user")
    .map((m) => m.content)
    .join("\n");
  draft = {
    ...draft,
    documentsToCreate: resolveDocumentsToCreate({
      intent,
      entityDocTypes: intentResult.entities.documentTypes,
      extractionDocTypes: draft.documentsToCreate,
      conversationText,
    }),
  };

  if (selectedClientId && draft.jobs.length === 1) {
    const client = await getClient(input.organizationId, selectedClientId);
    draft = applyClientSelection(draft, 0, client.company);
  } else if (Object.keys(selectedClientIds).length > 0) {
    const labels = await resolveClientLabels(input.organizationId, selectedClientIds);
    draft = applySelectedClients(draft, selectedClientIds, labels);
  }

  const clientMatchesByJob: Record<string, ClientMatchOption[]> = {};
  const productMatchesByJob: Record<string, ProductMatchOption[]> = {};
  let pendingDisambiguation: PendingDisambiguation | null = null;
  const allSuggestions: ChatSuggestion[] = [];

  for (let i = 0; i < draft.jobs.length; i++) {
    const job = draft.jobs[i];
    const hasSelectedClient = Boolean(selectedClientId || selectedClientIds[String(i)]);

    if (job.client && !hasSelectedClient) {
      const matches = await searchClientMatches(input.organizationId, job.client);
      if (matches.length > 0) {
        clientMatchesByJob[String(i)] = matches;
        allSuggestions.push(...toClientSuggestions(matches, i));
        if (matches.length > 1 && !pendingDisambiguation) {
          pendingDisambiguation = { type: "client", jobIndex: i, query: job.client };
        } else if (matches.length === 1 && matches[0].score >= 90) {
          selectedClientIds = { ...selectedClientIds, [String(i)]: matches[0].id };
          draft = applyClientSelection(draft, i, matches[0].company);
        }
      }
    }

    const hasSelectedProduct = Boolean(selectedProductIds[String(i)]);
    if (job.service && !hasSelectedProduct) {
      const matches = await searchProductMatches(
        input.organizationId,
        job.service,
        job.amountHT,
      );
      if (matches.length > 0) {
        productMatchesByJob[String(i)] = matches;
        if (matches.length >= 1 && matches[0].score >= 75) {
          allSuggestions.push(...toProductSuggestions(matches.slice(0, 3), i));
          if (matches.length > 1 && !pendingDisambiguation) {
            pendingDisambiguation = { type: "product", jobIndex: i, query: job.service };
          }
        }
      }
    }
  }

  const validation = validateDraft(draft);
  draft = validation.normalizedDraft;
  workflowState = resolveWorkflowStateFromValidation(validation, workflowState);

  let step: AIConversationStep;
  let assistantMessage: string;
  let summary: string | undefined;

  if (pendingDisambiguation?.type === "client") {
    step = "select_client";
    workflowState = "collecting_client";
    const job = draft.jobs[pendingDisambiguation.jobIndex];
    assistantMessage = `J'ai trouvé plusieurs clients correspondant à « ${job?.client ?? pendingDisambiguation.query} ». Lequel souhaitez-vous utiliser ?`;
  } else if (pendingDisambiguation?.type === "product") {
    step = "select_product";
    workflowState = "collecting_products";
    const job = draft.jobs[pendingDisambiguation.jobIndex];
    assistantMessage = `Des produits similaires existent déjà pour « ${job?.service ?? pendingDisambiguation.query} ». Souhaitez-vous en utiliser un ou en créer un nouveau ? (Répondez « nouveau » pour créer)`;
  } else if (!validation.valid) {
    step = "ask_missing_fields";
    assistantMessage = formatMissingQuestionsMessage(validation.missingQuestions);
  } else {
    step = "confirm_summary";
    workflowState = "confirm_summary";
    summary = buildConfirmationSummary(draft);
    assistantMessage = summary;
  }

  logger.info(
    {
      detected_intent: intent,
      current_state: workflowState,
      extracted_entities: {
        jobs: draft.jobs,
        documentsToCreate: draft.documentsToCreate,
        vatRate: draft.vatRate,
      },
      missing_fields: validation.missingQuestions.map((q) => q.field),
    },
    "Document workflow turn processed",
  );

  messages.push({
    role: "assistant",
    content: assistantMessage,
    timestamp: nowIso(),
  });

  const updated = await saveConversationTurn(conversation.id, {
    messages,
    step,
    workflowState,
    currentIntent: intent,
    draftExtraction: draft,
    missingFields: validation.missingQuestions,
    validationErrors: validation.validationErrors,
    selectedClientId,
    selectedClientIds,
    selectedProductIds,
    clientMatches: clientMatchesByJob,
    productMatches: productMatchesByJob,
    pendingDisambiguation,
    sourceType,
    sourceFileName,
  });

  return {
    stateId: updated.id,
    step,
    workflowState,
    intent,
    action: step === "confirm_summary" ? "confirm" : "collecting",
    assistantMessage,
    messages: parseJsonArray<ChatMessage>(updated.messages),
    extractedDraft: draft,
    suggestions: allSuggestions.length > 0 ? allSuggestions : undefined,
    missingQuestions: validation.missingQuestions.length > 0 ? validation.missingQuestions : undefined,
    summary,
    pendingDocument:
      step === "confirm_summary"
        ? buildPendingDocumentForConversation(
            draft,
            selectedClientId || selectedClientIds["0"] || null,
          )
        : undefined,
    provider,
    model,
    fallbackReason,
  };
}

export async function confirmChatConversation(
  organizationId: string,
  userId: string,
  stateId: string,
  aiSettings: AISettings,
): Promise<ChatConfirmResult> {
  const conversation = await prisma.aIConversation.findFirst({
    where: { id: stateId, organizationId, userId, status: "active" },
  });

  if (!conversation) {
    throw new NotFoundError("Conversation IA introuvable ou expirée");
  }

  const draft = parseDraft(conversation.draftExtraction);
  if (!draft) {
    throw new AppError(422, "Aucun brouillon à confirmer. Continuez la conversation.", "NO_DRAFT");
  }

  const validation = validateDraft(draft);
  if (!validation.valid) {
    throw new AppError(
      422,
      "Des informations sont encore manquantes. Complétez la conversation avant de confirmer.",
      "DRAFT_INCOMPLETE",
    );
  }

  if (conversation.step !== "confirm_summary") {
    throw new AppError(
      422,
      "La confirmation n'est pas disponible tant que le récapitulatif n'est pas prêt.",
      "NOT_READY",
    );
  }

  const messages = parseJsonArray<ChatMessage>(conversation.messages);
  const userPrompt = messages
    .filter((m) => m.role === "user")
    .map((m) => m.content)
    .join("\n");

  const startTime = Date.now();
  const clientId =
    conversation.selectedClientId ??
    parseJsonRecord(conversation.selectedClientIds)["0"] ??
    undefined;

  const { documents, documentsGenerated, batches, totalDocuments, clientCount, productsSynced } =
    await createDocumentsFromExtraction(
      organizationId,
      validation.normalizedDraft,
      userId,
      clientId,
      undefined,
      aiSettings,
    );

  const session = await aiService.saveAISession({
    organizationId,
    prompt: userPrompt || "Conversation IA",
    extraction: validation.normalizedDraft,
    documents,
    documentsGenerated,
    batches,
    processingTimeMs: Date.now() - startTime,
    userId,
    sourceType: conversation.sourceType ?? "text",
    sourceFileName: conversation.sourceFileName ?? undefined,
    aiSettings,
  });

  const doneMessage = `${totalDocuments} document(s) créé(s) pour ${clientCount} client(s).`;

  await prisma.aIConversation.update({
    where: { id: conversation.id },
    data: {
      step: "done",
      status: "completed",
      workflowState: "done",
      messages: [
        ...messages,
        { role: "assistant", content: doneMessage, timestamp: nowIso() },
      ] as unknown as Prisma.InputJsonValue,
    },
  });

  emitDashboardRefresh(organizationId);

  return {
    stateId: conversation.id,
    step: "done",
    assistantMessage: doneMessage,
    session,
    documents,
    documentBatches: batches,
    totalDocuments,
    clientCount,
    productsSynced,
  };
}

export async function resetChatConversation(organizationId: string, userId: string) {
  const existing = await prisma.aIConversation.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });

  if (!existing) {
    return { reset: true, stateId: null };
  }

  await prisma.aIConversation.update({
    where: { id: existing.id },
    data: {
      messages: [],
      draftExtraction: PrismaClient.JsonNull,
      missingFields: PrismaClient.JsonNull,
      validationErrors: PrismaClient.JsonNull,
      selectedClientId: null,
      selectedClientIds: PrismaClient.JsonNull,
      selectedProductIds: PrismaClient.JsonNull,
      clientMatches: PrismaClient.JsonNull,
      productMatches: PrismaClient.JsonNull,
      pendingDisambiguation: PrismaClient.JsonNull,
      workflowState: "idle",
      currentIntent: null,
      step: "conversation",
      status: "active",
      sourceType: null,
      sourceFileName: null,
    },
  });

  return { reset: true, stateId: existing.id };
}

export async function getChatConversation(organizationId: string, userId: string) {
  const conversation = await prisma.aIConversation.findUnique({
    where: { organizationId_userId: { organizationId, userId } },
  });

  if (!conversation || conversation.status !== "active") {
    return null;
  }

  const draft = parseDraft(conversation.draftExtraction);
  const selectedClientId =
    conversation.selectedClientId ||
    parseJsonRecord(conversation.selectedClientIds)["0"] ||
    null;
  const pendingDocument =
    conversation.step === "confirm_summary" && draft
      ? buildPendingDocumentForConversation(draft, selectedClientId)
      : undefined;

  return {
    stateId: conversation.id,
    step: conversation.step as AIConversationStep,
    workflowState: parseWorkflowState(conversation.workflowState),
    intent: (conversation.currentIntent as ChatIntent | null) ?? undefined,
    messages: parseJsonArray<ChatMessage>(conversation.messages),
    extractedDraft: draft ?? undefined,
    pendingDocument,
    sourceType: conversation.sourceType ?? undefined,
    sourceFileName: conversation.sourceFileName ?? undefined,
  };
}
