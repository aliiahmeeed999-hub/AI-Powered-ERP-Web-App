import { env } from "../../config/env.js";
import { AppError } from "../errors.js";
import { logger } from "../logger.js";
import {
  extractBusinessData as openaiExtract,
  transcribeAudio as openaiTranscribe,
  type BusinessExtraction,
} from "../openai.js";
import { extractBusinessDataLocally } from "./localExtractor.js";
import { getOpenAIErrorMessage, probeOpenAI } from "./openaiHealth.js";

export type AIProviderMode = "openai" | "local";

export interface ExtractionResult {
  extraction: BusinessExtraction;
  model: string;
  provider: AIProviderMode;
  fallbackReason?: string;
}

export function getAIProviderMode(): AIProviderMode {
  return env.OPENAI_API_KEY ? "openai" : "local";
}

export function isOpenAIConfigured(): boolean {
  return Boolean(env.OPENAI_API_KEY);
}

export async function extractBusinessData(prompt: string): Promise<ExtractionResult> {
  if (env.OPENAI_API_KEY) {
    try {
      const { extraction, model } = await openaiExtract(prompt);
      return { extraction, model, provider: "openai" };
    } catch (err) {
      const fallbackReason = getOpenAIErrorMessage(err);
      logger.warn({ err, fallbackReason }, "OpenAI extraction failed — falling back to local rules");
      return {
        extraction: extractBusinessDataLocally(prompt),
        model: "local-rules-v1",
        provider: "local",
        fallbackReason,
      };
    }
  }

  return {
    extraction: extractBusinessDataLocally(prompt),
    model: "local-rules-v1",
    provider: "local",
    fallbackReason: "OPENAI_API_KEY non configurée dans le fichier .env.",
  };
}

export async function transcribeAudio(buffer: Buffer, filename = "audio.webm"): Promise<string> {
  if (!env.OPENAI_API_KEY) {
    throw new AppError(
      503,
      "La transcription vocale nécessite OPENAI_API_KEY. Utilisez le mode texte ou configurez votre clé API.",
      "AI_TRANSCRIBE_UNAVAILABLE",
    );
  }

  try {
    return await openaiTranscribe(buffer, filename);
  } catch (err) {
    if (err instanceof AppError) throw err;
    const message = getOpenAIErrorMessage(err);
    logger.warn({ err, message }, "OpenAI transcription failed");
    throw new AppError(503, message, "AI_TRANSCRIBE_FAILED");
  }
}

export async function getAIStatus(forceProbe = false) {
  const probe = await probeOpenAI(forceProbe);
  const configured = probe.configured;
  const available = probe.available;

  return {
    openaiConfigured: configured,
    openaiAvailable: available,
    openaiError: probe.error ?? null,
    openaiErrorCode: probe.errorCode ?? null,
    provider: available ? "openai" : "local",
    model: available ? probe.model : "local-rules-v1",
    features: {
      textExtraction: true,
      documentExtraction: true,
      voiceTranscription: available,
      localFallback: true,
      streaming: true,
    },
  };
}
