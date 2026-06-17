import type { GeneratedDocuments } from "./documents";

export type AISessionStatus = "Succès" | "Partiel" | "Révision requise" | "Échec";

export interface AIExtractedData {
  client: string;
  service: string;
  amount: string;
  address?: string;
  sourceType?: "text" | "voice" | "document";
  sourceFileName?: string;
}

export interface AISession {
  id: string;
  timestamp: string;
  prompt: string;
  extractedData: AIExtractedData;
  confidence: number;
  documentsGenerated: string[];
  status: AISessionStatus;
  documents?: GeneratedDocuments;
  processingTimeMs?: number;
}

export interface AIGenerateResponse {
  session: AISession;
  documents: GeneratedDocuments;
  provider?: "openai" | "local";
  model?: string;
  fallbackReason?: string;
}

export interface AIStatus {
  openaiConfigured: boolean;
  openaiAvailable?: boolean;
  openaiError?: string | null;
  openaiErrorCode?: string | null;
  provider: "openai" | "local";
  model: string;
  features: {
    textExtraction: boolean;
    documentExtraction: boolean;
    voiceTranscription: boolean;
    localFallback: boolean;
    streaming?: boolean;
  };
}

export interface AIHistoryStats {
  totalSessions: number;
  totalDocuments: number;
  averageConfidence: number;
  averageProcessingTimeMs: number;
  successRate: number;
  statusBreakdown: { name: string; value: number; color: string }[];
  documentTypeBreakdown: { name: string; value: number; color: string }[];
}
