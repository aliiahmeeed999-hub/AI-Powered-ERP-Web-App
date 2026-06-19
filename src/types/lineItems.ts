export interface DocumentLineItemInput {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  productId?: string;
}

export function createEmptyLineItem(): DocumentLineItemInput {
  return { description: "", quantity: 1, unitPrice: 0, total: 0 };
}

export function computeLineItemTotal(quantity: number, unitPrice: number): number {
  return Math.round(quantity * unitPrice * 100) / 100;
}

export function normalizeLineItems(items: Array<{
  description: string;
  quantity: number;
  unitPrice: number;
  productId?: string;
}>): DocumentLineItemInput[] {
  return items.map((item) => ({
    description: item.description.trim(),
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    total: computeLineItemTotal(item.quantity, item.unitPrice),
    productId: item.productId,
  }));
}

export function sumLineItemsHT(items: DocumentLineItemInput[]): number {
  return Math.round(items.reduce((sum, item) => sum + item.total, 0) * 100) / 100;
}

export function lineItemsToServiceSummary(items: DocumentLineItemInput[]): string {
  return items.map((item) => item.description).filter(Boolean).join(", ");
}
