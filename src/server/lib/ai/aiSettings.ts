import { AppError } from "../errors.js";
import { getSettings } from "../../modules/settings/settings.service.js";

export interface AISettings {
  enabled: boolean;
  autoValidation: boolean;
  confidenceThreshold: number;
  voiceProcessing: boolean;
  machineLearning: boolean;
}

export function parseAISettings(raw: Record<string, string | undefined> = {}): AISettings {
  const parsed = Number.parseInt(raw.aiConfidenceThreshold ?? "85", 10);
  const confidenceThreshold = Number.isFinite(parsed)
    ? Math.min(100, Math.max(70, parsed))
    : 85;

  return {
    enabled: raw.aiEnabled !== "false",
    autoValidation: raw.aiAutoValidation !== "false",
    confidenceThreshold,
    voiceProcessing: raw.aiVoiceProcessing !== "false",
    machineLearning: raw.aiMachineLearning === "true",
  };
}

export async function getAISettings(organizationId: string): Promise<AISettings> {
  const settings = await getSettings(organizationId);
  return parseAISettings(settings);
}

export async function requireAIEnabled(organizationId: string): Promise<AISettings> {
  const settings = await getAISettings(organizationId);
  if (!settings.enabled) {
    throw new AppError(
      403,
      "Le traitement IA est désactivé. Activez-le dans Paramètres → Configuration IA.",
      "AI_DISABLED",
    );
  }
  return settings;
}

export function requireVoiceProcessing(settings: AISettings): void {
  if (!settings.voiceProcessing) {
    throw new AppError(
      403,
      "La reconnaissance vocale est désactivée. Activez-la dans Paramètres → Configuration IA.",
      "AI_VOICE_DISABLED",
    );
  }
}
