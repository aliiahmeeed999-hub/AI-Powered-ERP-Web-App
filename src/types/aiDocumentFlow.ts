export type DocumentFlowType = "devis" | "bl" | "facture";

export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface DocumentCreationPayload {
  type: DocumentFlowType;
  clientName: string;
  clientId: string | null;
  items: LineItem[];
  tva?: number;
  totalHT: number;
  totalTTC: number;
  date: string;
  notes?: string;
  clientNotFound?: boolean;
  documentsToCreate?: string[];
}

export type PatchField =
  | "client"
  | "item.description"
  | "item.quantity"
  | "item.unitPrice"
  | "item.add"
  | "item.remove"
  | "tva"
  | "date"
  | "notes"
  | "reset";

export interface PatchRequest {
  stateId: string;
  pendingDocument: DocumentCreationPayload;
  field: PatchField;
  value?: string | number;
  index?: number;
}

export interface PatchResponse {
  action: "patched";
  pendingDocument: DocumentCreationPayload;
  message: string;
}

export type ConfirmationIntent = "yes" | "no" | "ambiguous";

export type AIResponseAction =
  | "confirm"
  | "created"
  | "cancelled"
  | "clarify"
  | "reset"
  | "patched"
  | "collecting"
  | "error";

export interface StructuredAIResponse {
  action: AIResponseAction;
  message: string;
  documentId?: string;
  documentType?: DocumentFlowType;
  pendingDocument?: DocumentCreationPayload;
}

export interface CreateFromPendingRequest {
  stateId: string;
  pendingDocument: DocumentCreationPayload;
}
