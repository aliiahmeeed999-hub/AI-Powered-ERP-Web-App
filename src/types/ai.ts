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

export type AIConversationStep =
  | "conversation"
  | "ask_missing_fields"
  | "select_client"
  | "select_product"
  | "confirm_summary"
  | "generate_documents"
  | "done"
  | "error";

export type AIWorkflowState =
  | "idle"
  | "collecting_client"
  | "collecting_products"
  | "collecting_details"
  | "confirm_summary"
  | "done";

export type AIChatIntent =
  | "greeting"
  | "general_conversation"
  | "help"
  | "quote_creation"
  | "invoice_creation"
  | "delivery_note_creation"
  | "client_management"
  | "client_search"
  | "product_management"
  | "document_modification"
  | "document_search"
  | "quote_accepted"
  | "delivery_completed"
  | "confirmation"
  | "cancellation"
  | "unknown";

export interface AIChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: string;
}

export interface AIChatSuggestion {
  type: "client" | "product";
  id: string;
  label: string;
  meta?: string;
  jobIndex?: number;
}

export interface AIValidationQuestion {
  field: string;
  question: string;
  jobIndex?: number;
}

export interface AIExtractedDraftJob {
  client: string;
  service: string;
  amountHT: number | null;
  address?: string | null;
  category?: string;
  description?: string | null;
}

export interface AIExtractedDraft {
  jobs: AIExtractedDraftJob[];
  vatRate?: number;
  documentsToCreate: string[];
  confidence: number;
}

export interface AIChatTurnResponse {
  stateId: string;
  step: AIConversationStep;
  workflowState: AIWorkflowState;
  intent?: AIChatIntent;
  action?: import("./aiDocumentFlow").AIResponseAction;
  assistantMessage: string;
  messages: AIChatMessage[];
  extractedDraft?: AIExtractedDraft;
  pendingDocument?: import("./aiDocumentFlow").DocumentCreationPayload;
  suggestions?: AIChatSuggestion[];
  missingQuestions?: AIValidationQuestion[];
  summary?: string;
  provider?: string;
  model?: string;
  fallbackReason?: string;
  documentId?: string;
  documentType?: import("./aiDocumentFlow").DocumentFlowType;
  session?: AISession;
  documents?: GeneratedDocuments & { batches?: AIDocumentBatch[] };
  documentBatches?: AIDocumentBatch[];
  totalDocuments?: number;
  clientCount?: number;
  productsSynced?: AIChatConfirmResponse["productsSynced"];
}

export interface AIChatConfirmResponse {
  stateId: string;
  step: "done";
  assistantMessage: string;
  session: AISession;
  documents: GeneratedDocuments & { batches?: AIDocumentBatch[] };
  documentBatches?: AIDocumentBatch[];
  totalDocuments?: number;
  clientCount?: number;
  productsSynced?: {
    created: number;
    updated: number;
    productIds: string[];
  };
}

export interface AIChatStateResponse {
  state: {
    stateId: string;
    step: AIConversationStep;
    workflowState: AIWorkflowState;
    intent?: AIChatIntent;
    messages: AIChatMessage[];
    extractedDraft?: AIExtractedDraft;
    pendingDocument?: import("./aiDocumentFlow").DocumentCreationPayload;
    sourceType?: string;
    sourceFileName?: string;
  } | null;
}

