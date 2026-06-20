import { logger } from "../logger.js";

export type OpenAICallSource =
  | "intent"
  | "extraction"
  | "conversational"
  | "transcription";

export interface OpenAICallMetrics {
  model: string;
  source: OpenAICallSource;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  durationMs: number;
  fallback?: boolean;
}

export function logOpenAICall(metrics: OpenAICallMetrics, message = "OpenAI call completed"): void {
  logger.info(
    {
      model: metrics.model,
      source: metrics.source,
      promptTokens: metrics.promptTokens ?? 0,
      completionTokens: metrics.completionTokens ?? 0,
      totalTokens: metrics.totalTokens ?? 0,
      durationMs: metrics.durationMs,
      fallback: metrics.fallback ?? false,
    },
    message,
  );
}

export async function withOpenAICall<T>(
  source: OpenAICallSource,
  model: string,
  fn: () => Promise<{ result: T; usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } }>,
): Promise<T> {
  const started = Date.now();
  const { result, usage } = await fn();
  logOpenAICall({
    model,
    source,
    promptTokens: usage?.prompt_tokens,
    completionTokens: usage?.completion_tokens,
    totalTokens: usage?.total_tokens,
    durationMs: Date.now() - started,
  });
  return result;
}
