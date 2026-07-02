import { Prisma as PrismaClient } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError, NotFoundError } from "../../lib/errors.js";
import { validateDraft } from "../../lib/ai/validation.js";
import { searchClientMatches } from "../../lib/ai/conversationSearch.js";
import {
  applyPendingDocumentPatch,
  draftToPendingDocument,
  pendingDocumentToDraft,
  recalculatePendingDocument,
} from "../../lib/ai/pendingDocument.js";
import type { AISettings } from "../../lib/ai/aiSettings.js";
import type { BusinessExtraction } from "../../lib/openai.js";
import type {
  CreateFromPendingRequest,
  DocumentCreationPayload,
  PatchField,
  PatchRequest,
  PatchResponse,
  StructuredAIResponse,
} from "../../types/aiDocumentFlow.js";
import { createDocumentsFromExtraction } from "../documents/document.service.js";
import { emitDashboardRefresh } from "../../realtime/socketServer.js";
import * as aiService from "./ai.service.js";

function parseDraft(raw: unknown): BusinessExtraction | null {
  if (!raw || typeof raw !== "object") return null;
  return raw as BusinessExtraction;
}

function parseJsonRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, string>;
}

async function loadActiveConversation(
  organizationId: string,
  userId: string,
  stateId: string,
) {
  const conversation = await prisma.aIConversation.findFirst({
    where: { id: stateId, organizationId, userId, status: "active" },
  });
  if (!conversation) {
    throw new NotFoundError("Conversation IA introuvable ou expirée");
  }
  return conversation;
}

async function resolveClientOnPatch(
  organizationId: string,
  clientName: string,
): Promise<Pick<DocumentCreationPayload, "clientId" | "clientName" | "clientNotFound">> {
  const trimmed = clientName.trim();
  if (!trimmed) {
    return { clientId: null, clientName: "", clientNotFound: true };
  }
  const matches = await searchClientMatches(organizationId, trimmed, 5);
  const best = matches[0];
  if (best && best.score >= 75) {
    return { clientId: best.id, clientName: best.company, clientNotFound: false };
  }
  return { clientId: null, clientName: trimmed, clientNotFound: true };
}

async function persistDraftFromPending(
  stateId: string,
  pending: DocumentCreationPayload,
  existing: BusinessExtraction | null,
  clientId: string | null,
) {
  const draft = pendingDocumentToDraft(pending, existing);
  const validation = validateDraft(draft);
  await prisma.aIConversation.update({
    where: { id: stateId },
    data: {
      draftExtraction: validation.normalizedDraft as unknown as PrismaClient.InputJsonValue,
      selectedClientId: clientId,
      selectedClientIds: clientId ? ({ "0": clientId } as PrismaClient.InputJsonValue) : PrismaClient.JsonNull,
      step: validation.valid ? "confirm_summary" : "ask_missing_fields",
      workflowState: validation.valid ? "confirm_summary" : "collecting_details",
      missingFields: validation.missingQuestions as unknown as PrismaClient.InputJsonValue,
      validationErrors: validation.validationErrors as unknown as PrismaClient.InputJsonValue,
    },
  });
  return validation;
}

export async function patchPendingDocument(
  organizationId: string,
  userId: string,
  body: PatchRequest,
): Promise<PatchResponse | StructuredAIResponse> {
  const conversation = await loadActiveConversation(organizationId, userId, body.stateId);
  const existingDraft = parseDraft(conversation.draftExtraction);

  if (body.field === "reset") {
    const existingMessages = Array.isArray(conversation.messages)
      ? (conversation.messages as { role: string; content: string; timestamp?: string }[])
      : [];
    await prisma.aIConversation.update({
      where: { id: conversation.id },
      data: {
        messages: existingMessages as PrismaClient.InputJsonValue,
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
    return {
      action: "reset",
      message:
        "Très bien, demande annulée. N'hésitez pas à décrire un nouveau besoin quand vous voulez.",
    };
  }

  let patched = applyPendingDocumentPatch(
    body.pendingDocument,
    body.field as PatchField,
    body.value,
    body.index,
  );

  if (body.field === "client") {
    const resolved = await resolveClientOnPatch(organizationId, String(body.value ?? ""));
    patched = recalculatePendingDocument({
      ...patched,
      ...resolved,
    });
  }

  const validation = await persistDraftFromPending(
    conversation.id,
    patched,
    existingDraft,
    patched.clientId,
  );

  if (!validation.valid) {
    throw new AppError(
      422,
      "Certaines informations sont encore manquantes après la modification.",
      "DRAFT_INCOMPLETE",
    );
  }

  return {
    action: "patched",
    pendingDocument: patched,
    message: "Mis à jour. Voici le récapitulatif corrigé :",
  };
}

export async function createFromPendingDocument(
  organizationId: string,
  userId: string,
  body: CreateFromPendingRequest,
  aiSettings: AISettings,
): Promise<StructuredAIResponse & {
  stateId: string;
  session: Awaited<ReturnType<typeof aiService.saveAISession>>;
  documents: Awaited<ReturnType<typeof createDocumentsFromExtraction>>["documents"];
  documentBatches?: Awaited<ReturnType<typeof createDocumentsFromExtraction>>["batches"];
  totalDocuments?: number;
  clientCount?: number;
  productsSynced?: Awaited<ReturnType<typeof createDocumentsFromExtraction>>["productsSynced"];
}> {
  const conversation = await loadActiveConversation(organizationId, userId, body.stateId);
  const existingDraft = parseDraft(conversation.draftExtraction);

  if (conversation.step !== "confirm_summary") {
    throw new AppError(
      422,
      "La création n'est disponible qu'après validation du récapitulatif.",
      "NOT_READY",
    );
  }

  let pending = recalculatePendingDocument(body.pendingDocument);
  if (pending.clientName && !pending.clientId) {
    const resolved = await resolveClientOnPatch(organizationId, pending.clientName);
    pending = { ...pending, ...resolved };
  }

  const draft = pendingDocumentToDraft(pending, existingDraft);
  const validation = validateDraft(draft);
  if (!validation.valid) {
    throw new AppError(
      422,
      "Des informations sont encore manquantes. Complétez le récapitulatif avant de confirmer.",
      "DRAFT_INCOMPLETE",
    );
  }

  const clientId =
    pending.clientId ??
    conversation.selectedClientId ??
    parseJsonRecord(conversation.selectedClientIds)["0"] ??
    undefined;

  const messages = Array.isArray(conversation.messages)
    ? (conversation.messages as { role: string; content: string }[])
    : [];
  const userPrompt = messages
    .filter((m) => m.role === "user")
    .map((m) => m.content)
    .join("\n");

  const startTime = Date.now();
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

  const createdDocs = documents as {
    quote?: { id: string };
    invoice?: { id: string };
    deliveryNote?: { id: string };
  };
  const primaryDocId =
    createdDocs.quote?.id ??
    createdDocs.invoice?.id ??
    createdDocs.deliveryNote?.id ??
    session.id;
  const doneMessage = `✅ ${totalDocuments} document(s) créé(s) avec succès !`;

  await prisma.aIConversation.update({
    where: { id: conversation.id },
    data: {
      step: "done",
      status: "completed",
      workflowState: "done",
      draftExtraction: PrismaClient.JsonNull,
    },
  });

  emitDashboardRefresh(organizationId);

  return {
    action: "created",
    message: doneMessage,
    documentId: primaryDocId,
    documentType: pending.type,
    pendingDocument: pending,
    stateId: conversation.id,
    session,
    documents,
    documentBatches: batches,
    totalDocuments,
    clientCount,
    productsSynced,
  };
}
