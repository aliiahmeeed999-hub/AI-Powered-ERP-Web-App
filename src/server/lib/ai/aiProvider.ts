import { env } from "../../config/env.js";
import { AppError } from "../errors.js";
import { logger } from "../logger.js";
import {
  extractBusinessData as openaiExtract,
  extractBusinessDataFromMessages,
  transcribeAudio as openaiTranscribe,
  type BusinessExtraction,
  type ChatCompletionMessage,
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

export interface ChatExtractionOptions {
  allowLocalFallback?: boolean;
  existingDraft?: BusinessExtraction | null;
  unfilledFields?: string[];
}

export function getAIProviderMode(): AIProviderMode {
  return env.OPENAI_API_KEY ? "openai" : "local";
}

export function isOpenAIConfigured(): boolean {
  return Boolean(env.OPENAI_API_KEY);
}

export async function extractBusinessData(
  prompt: string,
  options?: ChatExtractionOptions,
): Promise<ExtractionResult> {
  return extractBusinessDataFromChat(
    [{ role: "user", content: prompt }],
    options,
  );
}

export async function extractBusinessDataFromChat(
  messages: ChatCompletionMessage[],
  options?: ChatExtractionOptions,
): Promise<ExtractionResult> {
  const allowLocalFallback = options?.allowLocalFallback ?? false;

  if (env.OPENAI_API_KEY) {
    try {
      const { extraction, model } = await extractBusinessDataFromMessages(messages, {
        existingDraft: options?.existingDraft,
        unfilledFields: options?.unfilledFields,
      });
      return { extraction, model, provider: "openai" };
    } catch (err) {
      const fallbackReason = getOpenAIErrorMessage(err);
      logger.warn({ err, fallbackReason }, "OpenAI extraction failed");

      if (!allowLocalFallback) {
        throw new AppError(
          503,
          "L'extraction IA est temporairement indisponible. Réessayez dans un instant ou reformulez votre demande.",
          "AI_EXTRACTION_UNAVAILABLE",
        );
      }

      const flatPrompt = messages.map((m) => m.content).join("\n");
      return {
        extraction: {
          ...extractBusinessDataLocally(flatPrompt),
          extractionSource: "local-fallback",
        },
        model: "local-rules-v1",
        provider: "local",
        fallbackReason,
      };
    }
  }

  if (!allowLocalFallback) {
    throw new AppError(
      503,
      "OPENAI_API_KEY non configurée. L'assistant conversationnel nécessite OpenAI.",
      "AI_NOT_CONFIGURED",
    );
  }

  const flatPrompt = messages.map((m) => m.content).join("\n");
  return {
    extraction: {
      ...extractBusinessDataLocally(flatPrompt),
      extractionSource: "local-fallback",
    },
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
    openaiError: probe.error,
    openaiErrorCode: probe.errorCode,
    provider: getAIProviderMode(),
    model: env.OPENAI_MODEL,
    features: {
      textExtraction: true,
      documentExtraction: true,
      voiceTranscription: configured,
      localFallback: true,
      streaming: true,
    },
  };
}

// Re-export for legacy generate routes
export { openaiExtract };
