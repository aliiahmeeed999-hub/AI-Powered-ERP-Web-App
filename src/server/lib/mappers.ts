import type { Client, Product, Quote, Order, DeliveryNote, Invoice } from "@prisma/client";
import type { Prisma } from "@prisma/client";
import { formatAmountMad } from "./formatters.js";

type LineItems = Prisma.JsonValue;

function parseLineItems(value: LineItems | null | undefined): unknown[] | undefined {
  if (value == null) return undefined;
  if (Array.isArray(value)) return value;
  return undefined;
}

export function mapClient(row: Client) {
  return {
    id: row.id,
    name: row.name,
    company: row.company,
    phone: row.phone,
    email: row.email,
    ice: row.ice,
    city: row.city,
    address: row.address,
    status: row.status,
    revenue: formatAmountMad(row.revenue),
    revenueValue: row.revenue,
  };
}

export function mapProduct(row: Product) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    category: row.category,
    price: row.price != null ? formatAmountMad(row.price) : null,
    priceValue: row.price,
  };
}

export function mapQuote(row: Quote) {
  return {
    id: row.id,
    clientId: row.clientId,
    client: row.client,
    date: row.date,
    amount: row.amount,
    status: row.status,
    service: row.service,
    amountHT: row.amountHt,
    amountTTC: row.amountTtc,
    lineItems: parseLineItems(row.lineItems),
    aiGenerated: row.aiGenerated,
  };
}

export function mapOrder(row: Order) {
  return {
    id: row.id,
    clientId: row.clientId,
    quoteId: row.quoteId,
    client: row.client,
    date: row.date,
    amount: row.amount,
    amountHT: row.amountHt,
    amountTTC: row.amountTtc,
    status: row.status,
    deliveryStatus: row.deliveryStatus,
    service: row.service,
    lineItems: parseLineItems(row.lineItems),
    aiGenerated: row.aiGenerated,
  };
}

export function mapDeliveryNote(row: DeliveryNote) {
  return {
    id: row.id,
    clientId: row.clientId,
    orderId: row.orderId,
    client: row.client,
    date: row.date,
    driver: row.driver,
    address: row.address,
    status: row.status,
    service: row.service,
    lineItems: parseLineItems(row.lineItems),
    aiGenerated: row.aiGenerated,
  };
}

export function mapInvoice(row: Invoice) {
  return {
    id: row.id,
    clientId: row.clientId,
    client: row.client,
    date: row.date,
    dueDate: row.dueDate,
    amount: row.amount,
    status: row.status,
    paid: row.paid,
    total: row.total,
    amountHT: row.amountHt,
    amountTTC: row.total,
    vatRate: row.vatRate,
    service: row.service,
    lineItems: parseLineItems(row.lineItems),
    aiGenerated: row.aiGenerated,
  };
}
