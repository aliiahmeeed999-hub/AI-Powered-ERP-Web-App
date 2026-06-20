export type ChatIntent =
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

export type WorkflowState =
  | "idle"
  | "collecting_client"
  | "collecting_products"
  | "collecting_details"
  | "confirm_summary"
  | "done";

export interface IntentEntities {
  documentTypes?: string[];
  clientName?: string;
  productName?: string;
}

export interface IntentClassificationResult {
  intent: ChatIntent;
  confidence: number;
  entities: IntentEntities;
  provider: "local" | "openai";
  model?: string;
}
