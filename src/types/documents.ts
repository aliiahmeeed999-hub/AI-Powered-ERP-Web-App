export type QuoteStatus = "Brouillon" | "Envoyé" | "Accepté" | "Rejeté";
export type OrderStatus = "Confirmé" | "En attente" | "Annulé";
export type DeliveryStatus = "En préparation" | "Expédié" | "En transit" | "Livré" | "Non expédié";
export type DeliveryNoteStatus = "En préparation" | "En transit" | "Livré" | "Retardé";
export type InvoiceStatus = "Payée" | "En attente" | "En retard" | "Partiellement payée";

export interface Quote {
  id: string;
  client: string;
  date: string;
  amount: string;
  status: QuoteStatus;
  service?: string;
  amountHT?: number;
  aiGenerated?: boolean;
}

export interface Order {
  id: string;
  client: string;
  date: string;
  amount: string;
  status: OrderStatus;
  deliveryStatus: DeliveryStatus;
  service?: string;
  aiGenerated?: boolean;
}

export interface DeliveryNote {
  id: string;
  client: string;
  date: string;
  driver: string;
  address: string;
  status: DeliveryNoteStatus;
  service?: string;
  aiGenerated?: boolean;
}

export interface Invoice {
  id: string;
  client: string;
  date: string;
  dueDate: string;
  amount: string;
  status: InvoiceStatus;
  paid: number;
  total: number;
  service?: string;
  aiGenerated?: boolean;
}

export type DocumentType = "quote" | "delivery_note" | "invoice";

export interface GeneratedDocuments {
  quote?: Quote;
  deliveryNote?: DeliveryNote;
  invoice?: Invoice;
}
