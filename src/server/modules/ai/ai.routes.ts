import { Router } from "express";

import multer from "multer";

import { z } from "zod";

import { authenticate } from "../../middleware/authenticate.js";

import { authorize } from "../../middleware/authorize.js";

import { asyncHandler } from "../../middleware/errorHandler.js";

import { validateBody } from "../../middleware/validate.js";

import { requireOrganizationId } from "../../lib/orgContext.js";

import { AppError } from "../../lib/errors.js";

import { extractTextFromFile } from "../../lib/documentParser.js";

import { initSSE, sendSSE, endSSE } from "../../lib/sse.js";

import {

  extractBusinessData,

  transcribeAudio,

  getAIStatus,

} from "../../lib/ai/aiProvider.js";

import {
  getAISettings,
  requireAIEnabled,
  requireVoiceProcessing,
  type AISettings,
} from "../../lib/ai/aiSettings.js";
import {
  augmentPromptWithHistory,
  buildHistoricalPromptContext,
} from "../../lib/ai/historicalContext.js";

import { formatJobAmountTTC } from "../../lib/openai.js";

import { PERMISSIONS } from "../rbac/permissions.js";

import { createDocumentsFromExtraction } from "../documents/document.service.js";
import { validateDraft } from "../../lib/ai/validation.js";

import { getClient } from "../clients/client.service.js";

import * as aiService from "./ai.service.js";
import * as conversationService from "./ai.conversation.service.js";
import * as patchService from "./ai.patch.service.js";



const router = Router();

const upload = multer({

  storage: multer.memoryStorage(),

  limits: { fileSize: 10 * 1024 * 1024 },

});



const generateSchema = z.object({

  prompt: z.string().min(1, "Le prompt est requis"),

  clientId: z.string().min(1).optional(),

  sourceType: z.string().optional(),

  sourceFileName: z.string().optional(),

});

const chatTurnSchema = z.object({
  message: z.string().min(1, "Le message est requis"),
  clientId: z.string().min(1).optional(),
  selection: z
    .object({
      type: z.enum(["client", "product"]),
      id: z.string().min(1),
      jobIndex: z.number().int().min(0).optional(),
    })
    .optional(),
  sourceType: z.string().optional(),
  sourceFileName: z.string().optional(),
});

const chatConfirmSchema = z.object({
  stateId: z.string().min(1, "stateId requis"),
});

const patchSchema = z.object({
  stateId: z.string().min(1),
  pendingDocument: z.object({
    type: z.enum(["devis", "bl", "facture"]),
    clientName: z.string(),
    clientId: z.string().nullable(),
    items: z.array(
      z.object({
        description: z.string(),
        quantity: z.number(),
        unitPrice: z.number(),
      }),
    ),
    tva: z.number().optional(),
    totalHT: z.number(),
    totalTTC: z.number(),
    date: z.string(),
    notes: z.string().optional(),
    clientNotFound: z.boolean().optional(),
    documentsToCreate: z.array(z.string()).optional(),
  }),
  field: z.enum([
    "client",
    "item.description",
    "item.quantity",
    "item.unitPrice",
    "item.add",
    "item.remove",
    "tva",
    "date",
    "notes",
    "reset",
  ]),
  value: z.union([z.string(), z.number()]).optional(),
  index: z.number().int().min(0).optional(),
});

const createFromPendingSchema = z.object({
  stateId: z.string().min(1),
  pendingDocument: patchSchema.shape.pendingDocument,
});

function applySelectedClient(

  extraction: Awaited<ReturnType<typeof extractBusinessData>>["extraction"],

  clientCompany: string,

) {

  if (extraction.jobs.length !== 1) return extraction;

  return {

    ...extraction,

    jobs: [{ ...extraction.jobs[0], client: clientCompany }],

  };

}

async function preparePromptForExtraction(
  organizationId: string,
  prompt: string,
  aiSettings: AISettings,
): Promise<string> {
  const trimmed = prompt.trim();
  if (!aiSettings.machineLearning) return trimmed;

  const context = await buildHistoricalPromptContext(organizationId);
  return augmentPromptWithHistory(trimmed, context);
}

async function runExtraction(
  organizationId: string,
  prompt: string,
  aiSettings: AISettings,
) {
  const preparedPrompt = await preparePromptForExtraction(organizationId, prompt, aiSettings);
  return extractBusinessData(preparedPrompt);
}



router.use(authenticate);



router.get(

  "/status",

  authorize(PERMISSIONS.AI_USE),

  asyncHandler(async (req, res) => {

    const force = req.query.refresh === "1" || req.query.force === "1";

    const orgId = requireOrganizationId(req.user!.organizationId);

    const aiSettings = await getAISettings(orgId);

    const status = await getAIStatus(force);

    res.json({

      ...status,

      settings: aiSettings,

      features: {

        ...status.features,

        enabled: aiSettings.enabled,

        voiceTranscription:

          status.features.voiceTranscription && aiSettings.enabled && aiSettings.voiceProcessing,

        machineLearning: aiSettings.enabled && aiSettings.machineLearning,

        autoValidation: aiSettings.enabled && aiSettings.autoValidation,

      },

    });

  }),

);



router.post(

  "/transcribe",

  authorize(PERMISSIONS.AI_USE),

  upload.single("audio"),

  asyncHandler(async (req, res) => {

    const orgId = requireOrganizationId(req.user!.organizationId);

    const aiSettings = await requireAIEnabled(orgId);

    requireVoiceProcessing(aiSettings);

    if (!req.file) {

      throw new AppError(400, "Fichier audio requis");

    }

    const text = await transcribeAudio(

      req.file.buffer,

      req.file.originalname || "recording.webm",

    );

    res.json({ text, sourceType: "voice" });

  }),

);



router.post(

  "/extract-document",

  authorize(PERMISSIONS.AI_USE),

  upload.single("document"),

  asyncHandler(async (req, res) => {

    const orgId = requireOrganizationId(req.user!.organizationId);

    await requireAIEnabled(orgId);

    if (!req.file) {
      throw new AppError(400, "Fichier document requis", "DOCUMENT_REQUIRED");
    }

    const text = await extractTextFromFile(req.file);

    res.json({

      text,

      fileName: req.file!.originalname,

      sourceType: "document",

    });

  }),

);



router.post(

  "/generate",

  authorize(PERMISSIONS.AI_USE),

  validateBody(generateSchema),

  asyncHandler(async (req, res) => {

    const orgId = requireOrganizationId(req.user!.organizationId);

    const aiSettings = await requireAIEnabled(orgId);

    const { prompt, clientId, sourceType, sourceFileName } = req.body;



    const startTime = Date.now();

    const { extraction, provider, model, fallbackReason } = await runExtraction(

      orgId,

      prompt,

      aiSettings,

    );

    let resolvedExtraction = extraction;

    if (clientId) {

      const selectedClient = await getClient(orgId, clientId);

      resolvedExtraction = applySelectedClient(extraction, selectedClient.company);

    }

    const validation = validateDraft(resolvedExtraction);
    if (!validation.valid) {
      throw new AppError(
        422,
        `Informations incomplètes ou invalides. Utilisez le chat IA pour compléter puis confirmer.\n${validation.validationErrors.join("\n")}\n${validation.missingQuestions.map((q) => q.question).join("\n")}`,
        "DRAFT_INCOMPLETE",
      );
    }
    resolvedExtraction = validation.normalizedDraft;

    const { documents, documentsGenerated, batches, totalDocuments, clientCount, productsSynced } =

      await createDocumentsFromExtraction(

        orgId,

        resolvedExtraction,

        req.user!.id,

        clientId,

        undefined,

        aiSettings,

      );



    const session = await aiService.saveAISession({

      organizationId: orgId,

      prompt,

      extraction: resolvedExtraction,

      documents,

      documentsGenerated,

      batches,

      processingTimeMs: Date.now() - startTime,

      userId: req.user!.id,

      sourceType,

      sourceFileName,

      aiSettings,

    });



    res.json({

      session,

      documents,

      documentBatches: batches,

      totalDocuments,

      clientCount,

      productsSynced,

      provider,

      model,

      fallbackReason,

    });

  }),

);



router.post(

  "/generate/stream",

  authorize(PERMISSIONS.AI_USE),

  validateBody(generateSchema),

  asyncHandler(async (req, res) => {

    const orgId = requireOrganizationId(req.user!.organizationId);

    const aiSettings = await requireAIEnabled(orgId);

    const { prompt, clientId, sourceType, sourceFileName } = req.body;



    initSSE(res);



    try {

      sendSSE(res, "progress", { step: "analyze", message: "Analyse de la demande en cours..." });



      const startTime = Date.now();

      const { extraction, provider, model, fallbackReason } = await runExtraction(

        orgId,

        prompt,

        aiSettings,

      );

      let resolvedExtraction = extraction;

      if (clientId) {

        const selectedClient = await getClient(orgId, clientId);

        resolvedExtraction = applySelectedClient(extraction, selectedClient.company);

      }

      const validation = validateDraft(resolvedExtraction);
      if (!validation.valid) {
        sendSSE(res, "error", {
          message: validation.validationErrors.join(" ") || "Informations incomplètes — utilisez le chat IA pour confirmer.",
          missingQuestions: validation.missingQuestions,
        });
        endSSE(res);
        return;
      }
      resolvedExtraction = validation.normalizedDraft;

      const vatRate = resolvedExtraction.vatRate ?? 0.2;

      sendSSE(res, "extraction", {

        clientCount: resolvedExtraction.jobs.length,

        clients: resolvedExtraction.jobs.map((job) => job.client),

        jobs: resolvedExtraction.jobs.map((job) => ({

          client: job.client,

          service: job.service,

          amount: formatJobAmountTTC(job.amountHT, vatRate),

        })),

        confidence: resolvedExtraction.confidence,

        provider,

        model,

      });



      sendSSE(res, "progress", {

        step: "documents",

        message:

          resolvedExtraction.jobs.length > 1

            ? `Création des documents pour ${resolvedExtraction.jobs.length} clients...`

            : "Création des documents commerciaux...",

      });



      const { documents, documentsGenerated, batches, totalDocuments, clientCount, productsSynced } =

        await createDocumentsFromExtraction(

          orgId,

          resolvedExtraction,

          req.user!.id,

          clientId,

          (current, total, client) => {

            sendSSE(res, "progress", {

              step: "documents",

              message: `Création pour ${client} (${current}/${total})...`,

            });

          },

          aiSettings,

        );



      sendSSE(res, "progress", { step: "save", message: "Enregistrement de la session IA..." });



      const session = await aiService.saveAISession({

        organizationId: orgId,

        prompt,

        extraction: resolvedExtraction,

        documents,

        documentsGenerated,

        batches,

        processingTimeMs: Date.now() - startTime,

        userId: req.user!.id,

        sourceType,

        sourceFileName,

        aiSettings,

      });



      sendSSE(res, "complete", {

        session,

        documents,

        documentBatches: batches,

        totalDocuments,

        clientCount,

        productsSynced,

        provider,

        model,

        fallbackReason,

      });

    } catch (err) {

      const message = err instanceof Error ? err.message : "Erreur de génération";

      sendSSE(res, "error", { message });

    } finally {

      endSSE(res);

    }

  }),

);



router.get(

  "/history",

  authorize(PERMISSIONS.AI_HISTORY),

  asyncHandler(async (req, res) => {

    const orgId = requireOrganizationId(req.user!.organizationId);

    res.json(await aiService.getAIHistory(orgId));

  }),

);



router.get(

  "/history/stats",

  authorize(PERMISSIONS.AI_HISTORY),

  asyncHandler(async (req, res) => {

    const orgId = requireOrganizationId(req.user!.organizationId);

    res.json(await aiService.getAIHistoryStats(orgId));

  }),

);



router.get(

  "/history/export",

  authorize(PERMISSIONS.AI_HISTORY),

  asyncHandler(async (req, res) => {

    const orgId = requireOrganizationId(req.user!.organizationId);

    const history = await aiService.getAIHistory(orgId);

    res.setHeader("Content-Type", "application/json");

    res.setHeader("Content-Disposition", "attachment; filename=ai-history.json");

    res.json(history);

  }),

);

router.delete(
  "/history",
  authorize(PERMISSIONS.AI_HISTORY),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await aiService.deleteAllAIHistory(orgId));
  }),
);

router.delete(
  "/history/:id",
  authorize(PERMISSIONS.AI_HISTORY),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await aiService.deleteAISession(orgId, String(req.params.id)));
  }),
);

router.get(
  "/chat",
  authorize(PERMISSIONS.AI_USE),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const state = await conversationService.getChatConversation(orgId, req.user!.id);
    res.json({ state });
  }),
);

router.post(
  "/chat",
  authorize(PERMISSIONS.AI_USE),
  validateBody(chatTurnSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const aiSettings = await requireAIEnabled(orgId);
    const { message, clientId, selection, sourceType, sourceFileName } = req.body;

    const result = await conversationService.processChatTurn({
      organizationId: orgId,
      userId: req.user!.id,
      message,
      clientId,
      selection,
      sourceType,
      sourceFileName,
      aiSettings,
    });

    res.json(result);
  }),
);

router.post(
  "/chat/confirm",
  authorize(PERMISSIONS.AI_USE),
  validateBody(chatConfirmSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const aiSettings = await requireAIEnabled(orgId);
    const { stateId } = req.body;

    const result = await conversationService.confirmChatConversation(
      orgId,
      req.user!.id,
      stateId,
      aiSettings,
    );

    res.json(result);
  }),
);

router.post(
  "/chat/reset",
  authorize(PERMISSIONS.AI_USE),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await conversationService.resetChatConversation(orgId, req.user!.id));
  }),
);

router.post(
  "/patch",
  authorize(PERMISSIONS.AI_USE),
  validateBody(patchSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const result = await patchService.patchPendingDocument(orgId, req.user!.id, req.body);
    res.json(result);
  }),
);

router.post(
  "/create",
  authorize(PERMISSIONS.AI_USE),
  validateBody(createFromPendingSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const aiSettings = await requireAIEnabled(orgId);
    const result = await patchService.createFromPendingDocument(
      orgId,
      req.user!.id,
      req.body,
      aiSettings,
    );
    res.json(result);
  }),
);

export default router;

