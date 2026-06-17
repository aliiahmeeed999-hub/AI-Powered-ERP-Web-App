import { Router } from "express";
import multer from "multer";
import { extractBusinessData, transcribeAudio } from "../openai.js";
import { createDocumentsFromExtraction } from "../services/documents.js";
import { extractTextFromFile } from "../services/documentParser.js";
import { getAIHistory, getAIHistoryStats, saveAISession } from "../services/aiSessions.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

router.post(
  "/transcribe",
  upload.single("audio"),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      return res.status(400).json({ error: "Fichier audio requis" });
    }

    const text = await transcribeAudio(req.file.buffer, req.file.originalname || "recording.webm");
    res.json({ text, sourceType: "voice" });
  }),
);

router.post(
  "/extract-document",
  upload.single("document"),
  asyncHandler(async (req, res) => {
    const text = await extractTextFromFile(req.file);
    res.json({
      text,
      fileName: req.file.originalname,
      sourceType: "document",
    });
  }),
);

router.post(
  "/generate",
  asyncHandler(async (req, res) => {
    const { prompt, sourceType, sourceFileName } = req.body;

    if (!prompt?.trim()) {
      return res.status(400).json({ error: "Le prompt est requis" });
    }

    const startTime = Date.now();
    const { extraction } = await extractBusinessData(prompt.trim());
    const { documents, documentsGenerated } = createDocumentsFromExtraction(extraction, req.user?.id);

    const session = saveAISession({
      prompt,
      extraction,
      documents,
      documentsGenerated,
      processingTimeMs: Date.now() - startTime,
      userId: req.user?.id,
      sourceType: sourceType ?? "text",
      sourceFileName,
    });

    res.json({ session, documents });
  }),
);

router.get("/history", asyncHandler(async (_req, res) => {
  res.json(getAIHistory());
}));

router.get("/history/stats", asyncHandler(async (_req, res) => {
  res.json(getAIHistoryStats());
}));

router.get("/history/export", asyncHandler(async (_req, res) => {
  const history = getAIHistory();
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", "attachment; filename=ai-history.json");
  res.json(history);
}));

export default router;
