import type { GeneratedDocuments } from "./documents";



export type AISessionStatus = "Succès" | "Partiel" | "Révision requise" | "Échec";



export interface AIExtractedJob {

  client: string;

  service: string;

  amount: string;

  address?: string;

}



export interface AIExtractedData {

  client: string;

  service: string;

  amount: string;

  jobs?: AIExtractedJob[];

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

  documents?: GeneratedDocuments & {

    batches?: AIDocumentBatch[];

  };

  processingTimeMs?: number;

}



export interface AIDocumentBatch {

  client: string;

  service: string;

  amountHT: number | null;

  documents: GeneratedDocuments;

}



export interface AIGenerateResponse {

  session: AISession;

  documents: GeneratedDocuments & {

    batches?: AIDocumentBatch[];

  };

  documentBatches?: AIDocumentBatch[];

  totalDocuments?: number;

  clientCount?: number;

  provider?: "openai" | "local";

  model?: string;

  fallbackReason?: string;

  productsSynced?: {
    created: number;
    updated: number;
    productIds: string[];
  };

}



export interface AIStatus {

  openaiConfigured: boolean;

  openaiAvailable?: boolean;

  openaiError?: string | null;

  openaiErrorCode?: string | null;

  provider: "openai" | "local";

  model: string;

  settings?: {
    enabled: boolean;
    autoValidation: boolean;
    confidenceThreshold: number;
    voiceProcessing: boolean;
    machineLearning: boolean;
  };

  features: {

    enabled?: boolean;

    textExtraction: boolean;

    documentExtraction: boolean;

    voiceTranscription: boolean;

    machineLearning?: boolean;

    autoValidation?: boolean;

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

