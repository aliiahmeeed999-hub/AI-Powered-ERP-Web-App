export type QuoteStatus = "Brouillon";
export type OrderStatus = "Confirmé" | "En attente" | "Annulé";
export type DeliveryStatus = "En préparation" | "Expédié" | "En transit" | "Livré" | "Non expédié";
export type DeliveryNoteStatus = "En préparation" | "En transit" | "Livré" | "Retardé";
export type InvoiceStatus = "Payée" | "En attente" | "En retard" | "Partiellement payée";

export interface Quote {
  id: string;
  clientId?: string;
  client: string;
  date: string;
  amount: string;
  status: QuoteStatus | string;
  service?: string;
  amountHT?: number;
  amountTTC?: number;
  lineItems?: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
  clientPhone?: string | null;
  clientEmail?: string | null;
  clientIce?: string | null;
  contactName?: string | null;
  aiGenerated?: boolean;
}

export interface Order {
  id: string;
  client: string;
  date: string;
  amount: string;
  amountHT?: number;
  amountTTC?: number;
  status: OrderStatus;
  deliveryStatus: DeliveryStatus;
  service?: string;
  lineItems?: Array<{ description: string; quantity: number; unitPrice: number; total: number; discount?: number }>;
  aiGenerated?: boolean;
}

export interface DeliveryNote {
  id: string;
  clientId?: string;
  client: string;
  date: string;
  driver: string;
  address: string;
  status: DeliveryNoteStatus | string;
  service?: string;
  lineItems?: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
  clientIce?: string | null;
  contactName?: string | null;
  clientPhone?: string | null;
  clientEmail?: string | null;
  aiGenerated?: boolean;
}

export interface Invoice {
  id: string;
  clientId?: string;
  client: string;
  date: string;
  dueDate: string;
  amount: string;
  status: InvoiceStatus | string;
  paid: number;
  total: number;
  amountHT?: number;
  amountTTC?: number;
  vatRate?: number;
  service?: string;
  lineItems?: Array<{ description: string; quantity: number; unitPrice: number; total: number }>;
  clientPhone?: string | null;
  clientEmail?: string | null;
  clientIce?: string | null;
  contactName?: string | null;
  aiGenerated?: boolean;
}

export interface GeneratedDocuments {
  quote?: Quote;
  deliveryNote?: DeliveryNote;
  invoice?: Invoice;
}
