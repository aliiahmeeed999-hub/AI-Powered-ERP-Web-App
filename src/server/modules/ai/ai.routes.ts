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
import { PERMISSIONS } from "../rbac/permissions.js";
import { createDocumentsFromExtraction } from "../documents/document.service.js";
import { getClient } from "../clients/client.service.js";
import * as aiService from "./ai.service.js";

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

router.use(authenticate);

router.get(
  "/status",
  authorize(PERMISSIONS.AI_USE),
  asyncHandler(async (req, res) => {
    const force = req.query.refresh === "1" || req.query.force === "1";
    res.json(await getAIStatus(force));
  }),
);

router.post(
  "/transcribe",
  authorize(PERMISSIONS.AI_USE),
  upload.single("audio"),
  asyncHandler(async (req, res) => {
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
    const { prompt, clientId, sourceType, sourceFileName } = req.body;

    const startTime = Date.now();
    const { extraction, provider, model, fallbackReason } = await extractBusinessData(prompt.trim());
    let resolvedExtraction = extraction;
    if (clientId) {
      const selectedClient = await getClient(orgId, clientId);
      resolvedExtraction = { ...extraction, client: selectedClient.company };
    }
    const { documents, documentsGenerated } = await createDocumentsFromExtraction(
      orgId,
      resolvedExtraction,
      req.user!.id,
      clientId,
    );

    const session = await aiService.saveAISession({
      organizationId: orgId,
      prompt,
      extraction: resolvedExtraction,
      documents,
      documentsGenerated,
      processingTimeMs: Date.now() - startTime,
      userId: req.user!.id,
      sourceType,
      sourceFileName,
    });

    res.json({ session, documents, provider, model, fallbackReason });
  }),
);

router.post(
  "/generate/stream",
  authorize(PERMISSIONS.AI_USE),
  validateBody(generateSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { prompt, clientId, sourceType, sourceFileName } = req.body;

    initSSE(res);

    try {
      sendSSE(res, "progress", { step: "analyze", message: "Analyse de la demande en cours..." });

      const startTime = Date.now();
      const { extraction, provider, model, fallbackReason } = await extractBusinessData(prompt.trim());
      let resolvedExtraction = extraction;
      if (clientId) {
        const selectedClient = await getClient(orgId, clientId);
        resolvedExtraction = { ...extraction, client: selectedClient.company };
      }

      sendSSE(res, "extraction", {
        client: resolvedExtraction.client,
        service: resolvedExtraction.service,
        confidence: resolvedExtraction.confidence,
        provider,
        model,
      });

      sendSSE(res, "progress", { step: "documents", message: "Création des documents commerciaux..." });

      const { documents, documentsGenerated } = await createDocumentsFromExtraction(
        orgId,
        resolvedExtraction,
        req.user!.id,
        clientId,
      );

      sendSSE(res, "progress", { step: "save", message: "Enregistrement de la session IA..." });

      const session = await aiService.saveAISession({
        organizationId: orgId,
        prompt,
        extraction: resolvedExtraction,
        documents,
        documentsGenerated,
        processingTimeMs: Date.now() - startTime,
        userId: req.user!.id,
        sourceType,
        sourceFileName,
      });

      sendSSE(res, "complete", { session, documents, provider, model, fallbackReason });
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

export default router;
