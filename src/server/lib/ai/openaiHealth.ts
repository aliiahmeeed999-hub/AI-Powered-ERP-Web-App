import OpenAI from "openai";
import { env } from "../../config/env.js";

export interface OpenAIProbeResult {
  configured: boolean;
  available: boolean;
  model: string;
  error?: string;
  errorCode?: string;
}

let cachedProbe: { checkedAt: number; result: OpenAIProbeResult } | null = null;
const PROBE_TTL_MS = 60_000;

function parseOpenAIError(err: unknown): { message: string; code?: string } {
  const apiErr = err as {
    status?: number;
    code?: string;
    message?: string;
    error?: { code?: string; message?: string; type?: string };
  };

  const code = apiErr.code ?? apiErr.error?.code ?? apiErr.error?.type;
  const message = apiErr.error?.message ?? apiErr.message ?? "Erreur OpenAI inconnue";
  return { message, code };
}

export function formatOpenAIErrorMessage(code: string | undefined, message: string): string {
  if (code === "insufficient_quota") {
    return "Quota OpenAI épuisé. Ajoutez des crédits sur platform.openai.com/settings/billing puis réessayez.";
  }
  if (code === "invalid_api_key") {
    return "Clé OpenAI invalide. Vérifiez OPENAI_API_KEY dans le fichier .env.";
  }
  if (code === "missing_key") {
    return "OPENAI_API_KEY non configurée dans le fichier .env.";
  }
  return message;
}

export async function probeOpenAI(force = false): Promise<OpenAIProbeResult> {
  const model = env.OPENAI_MODEL;

  if (!env.OPENAI_API_KEY) {
    return {
      configured: false,
      available: false,
      model: "local-rules-v1",
      error: formatOpenAIErrorMessage("missing_key", "OPENAI_API_KEY non configurée"),
      errorCode: "missing_key",
    };
  }

  if (
    !force &&
    cachedProbe &&
    Date.now() - cachedProbe.checkedAt < PROBE_TTL_MS
  ) {
    return cachedProbe.result;
  }

  const client = new OpenAI({ apiKey: env.OPENAI_API_KEY });

  try {
    await client.models.list();

    const result: OpenAIProbeResult = {
      configured: true,
      available: true,
      model,
    };
    cachedProbe = { checkedAt: Date.now(), result };
    return result;
  } catch (err) {
    const { message, code } = parseOpenAIError(err);
    const result: OpenAIProbeResult = {
      configured: true,
      available: false,
      model,
      error: formatOpenAIErrorMessage(code, message),
      errorCode: code,
    };
    cachedProbe = { checkedAt: Date.now(), result };
    return result;
  }
}

export function getOpenAIErrorMessage(err: unknown): string {
  const { message, code } = parseOpenAIError(err);
  return formatOpenAIErrorMessage(code, message);
}
