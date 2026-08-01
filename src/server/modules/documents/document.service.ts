import { prisma } from "../../lib/prisma.js";
import type { Prisma } from "@prisma/client";
import { AppError, ConflictError, NotFoundError } from "../../lib/errors.js";
import {
  mapQuote,
  mapOrder,
  mapDeliveryNote,
  mapInvoice,
} from "../../lib/mappers.js";
import { nextDocumentNumber } from "../../lib/documents/counters.js";
import { documentIdCandidates, routeForDocumentId } from "../../lib/documents/documentIds.js";
import { formatAmountMad, formatDateFr, computeTtcFromHt } from "../../lib/formatters.js";
import { findClientByCompany } from "../clients/client.service.js";
import { searchClientMatches } from "../../lib/ai/conversationSearch.js";
import { createNotification } from "../notifications/notification.service.js";
import { logActivity } from "../../lib/activityLog.js";
import type { BusinessExtraction, BusinessJob } from "../../lib/openai.js";
import { upsertProductsFromJobs } from "../products/product.service.js";
import { refreshClientRevenue } from "../../lib/clientRevenue.js";
import type {
  CreateDocumentDto,
  LineItemDto,
  UpdateDeliveryNoteDto,
  UpdateInvoiceDto,
  UpdateLineItemsDto,
  UpdateQuoteDto,
} from "./document.dto.js";

import type { AISettings } from "../../lib/ai/aiSettings.js";

const DOCUMENT_LABELS: Record<string, string> = {
  quote: "Devis",
  delivery_note: "Bon de Livraison",
  invoice: "Facture",
};

const DEFAULT_DRIVER = "Non assigné";

export function resolveSessionStatus(
  confidence: number,
  requestedCount: number,
  createdCount: number,
  options?: Pick<AISettings, "confidenceThreshold" | "autoValidation">,
): string {
  const threshold = options?.confidenceThreshold ?? 80;

  if (createdCount === 0) return "Échec";
  if (createdCount < requestedCount) return "Partiel";
  if (options?.autoValidation === false) {
    return confidence < threshold ? "Révision requise" : "Succès";
  }
  if (confidence < threshold) return "Révision requise";
  return "Succès";
}

export interface AIDocumentBatchResult {
  client: string;
  service: string;
  amountHT: number | null;
  documents: Record<string, unknown>;
  documentsGenerated: string[];
}

async function createDocumentsForJob(
  organizationId: string,
  job: BusinessJob,
  extraction: BusinessExtraction,
  userId?: string,
  clientId?: string,
  aiSettings?: AISettings,
): Promise<AIDocumentBatchResult> {
  const date = formatDateFr();
  const dueDate = formatDateFr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
  const vatRate = extraction.vatRate ?? 0.2;
  const lineItemsFromJob = job.lineItems?.length
    ? job.lineItems.map((item) => ({
        description: item.description?.trim() || item.product,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        total: Math.round(item.quantity * item.unitPrice * 100) / 100,
      }))
    : null;
  const amountHT =
    lineItemsFromJob?.reduce((sum, item) => sum + item.total, 0) ??
    job.amountHT ??
    0;
  const amountTTC = Math.round(amountHT * (1 + vatRate) * 100) / 100;
  const amountFormatted = amountHT > 0 ? formatAmountMad(amountTTC) : "Non spécifié";
  const driver = DEFAULT_DRIVER;
  const autoValidated =
    aiSettings?.autoValidation !== false &&
    extraction.confidence >= (aiSettings?.confidenceThreshold ?? 80);
  const quoteStatus = "Brouillon";
  const deliveryStatus = autoValidated ? "En transit" : "En préparation";

  let client;
  let clientName = job.client;

  if (clientId) {
    client = await prisma.client.findFirst({ where: { id: clientId, organizationId } });
    if (!client) throw new NotFoundError("Client introuvable");
    clientName = client.company;
  } else {
    client = await findClientByCompany(organizationId, job.client);
    if (!client) {
      const matches = await searchClientMatches(organizationId, job.client, 3);
      if (matches.length > 0 && matches[0].score >= 70) {
        client = await prisma.client.findFirst({
          where: { id: matches[0].id, organizationId },
        });
        if (client) clientName = client.company;
      }
    }
    if (!client) {
      const address = job.address || "Casablanca, Maroc";
      client = await prisma.client.create({
        data: {
          organizationId,
          name: job.client,
          company: job.client,
          city: "Casablanca",
          address,
          status: "Actif",
        },
      });
    }
  }

  const address = job.address || client.address || client.city || "Casablanca, Maroc";
  const documents: Record<string, unknown> = {};
  const documentsGenerated: string[] = [];
  const lineItems = lineItemsFromJob ?? [
    {
      description: job.service,
      quantity: 1,
      unitPrice: amountHT,
      total: amountHT,
    },
  ];
  const deliveryLineItems = lineItemsFromJob
    ? lineItemsFromJob.map((item) => ({ ...item, unitPrice: 0, total: 0 }))
    : [
        {
          description: job.service,
          quantity: 1,
          unitPrice: 0,
          total: 0,
        },
      ];

  await prisma.$transaction(async (tx) => {
    for (const type of extraction.documentsToCreate.filter((t) => t !== "order")) {
      if (type === "quote") {
        const id = await nextDocumentNumber(organizationId, "DEV", tx);
        const row = await tx.quote.create({
          data: {
            id,
            organizationId,
            clientId: client!.id,
            client: clientName,
            date,
            amount: amountFormatted,
            amountHt: amountHT,
            amountTtc: amountTTC,
            status: quoteStatus,
            service: job.service,
            lineItems,
            aiGenerated: true,
          },
        });
        documents.quote = mapQuote(row);
        documentsGenerated.push(DOCUMENT_LABELS.quote);
      }

      if (type === "delivery_note") {
        const id = await nextDocumentNumber(organizationId, "BL", tx);
        const row = await tx.deliveryNote.create({
          data: {
            id,
            organizationId,
            clientId: client!.id,
            client: clientName,
            date,
            driver,
            address,
            status: deliveryStatus,
            service: job.service,
            lineItems: deliveryLineItems,
            aiGenerated: true,
          },
        });
        documents.deliveryNote = mapDeliveryNote(row);
        documentsGenerated.push(DOCUMENT_LABELS.delivery_note);
      }

      if (type === "invoice") {
        const id = await nextDocumentNumber(organizationId, "FAC", tx);
        const row = await tx.invoice.create({
          data: {
            id,
            organizationId,
            clientId: client!.id,
            client: clientName,
            date,
            dueDate,
            amount: amountFormatted,
            status: "En attente",
            paid: 0,
            total: amountTTC,
            amountHt: amountHT,
            vatRate,
            service: job.service,
            lineItems,
            aiGenerated: true,
          },
        });
        documents.invoice = mapInvoice(row);
        documentsGenerated.push(DOCUMENT_LABELS.invoice);
      }
    }
  });

  await refreshClientRevenue(organizationId, client!.id);

  if (userId && documentsGenerated.length > 0) {
    const firstId =
      (documents.quote as { id?: string } | undefined)?.id ??
      (documents.deliveryNote as { id?: string } | undefined)?.id ??
      (documents.invoice as { id?: string } | undefined)?.id;

    await createNotification({
      organizationId,
      userId,
      title: "Document généré",
      message: `${documentsGenerated.join(", ")} créé(s) pour ${job.client}${firstId ? ` — ${firstId}` : ""}`,
      link: documentLinkForGenerated(documents, firstId),
      category: "documents",
    });
  }

  return {
    client: job.client,
    service: job.service,
    amountHT: job.amountHT,
    documents,
    documentsGenerated,
  };
}

export async function createDocumentsFromExtraction(
  organizationId: string,
  extraction: BusinessExtraction,
  userId?: string,
  clientId?: string,
  onJobProgress?: (current: number, total: number, client: string) => void,
  aiSettings?: AISettings,
) {
  const jobs = extraction.jobs?.length ? extraction.jobs : [];
  if (jobs.length === 0) {
    throw new AppError(422, "Aucun client extrait de la demande");
  }

  const productsSynced = await upsertProductsFromJobs(organizationId, jobs);

  const batches: AIDocumentBatchResult[] = [];
  const documentsGenerated: string[] = [];
  const useClientId = jobs.length === 1 ? clientId : undefined;

  for (let i = 0; i < jobs.length; i++) {
    const job = jobs[i];
    onJobProgress?.(i + 1, jobs.length, job.client);
    const batch = await createDocumentsForJob(
      organizationId,
      job,
      extraction,
      userId,
      useClientId,
      aiSettings,
    );
    batches.push(batch);
    documentsGenerated.push(...batch.documentsGenerated);
  }

  const firstBatch = batches[0];
  const documents: Record<string, unknown> = {
    ...firstBatch.documents,
    batches: batches.map((batch) => ({
      client: batch.client,
      service: batch.service,
      amountHT: batch.amountHT,
      documents: batch.documents,
    })),
  };

  return {
    documents,
    documentsGenerated,
    batches,
    totalDocuments: documentsGenerated.length,
    clientCount: jobs.length,
    productsSynced,
  };
}

async function resolveClient(organizationId: string, clientId: string) {
  const client = await prisma.client.findFirst({ where: { id: clientId, organizationId } });
  if (!client) throw new NotFoundError("Client introuvable");
  return client;
}

function normalizeStoredLineItems(items: LineItemDto[]) {
  return items.map((item) => {
    const discount = item.discount ?? 0;
    const subtotal = item.quantity * item.unitPrice;
    const total = Math.round(subtotal * (1 - discount / 100) * 100) / 100;
    return {
      description: item.description.trim(),
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      discount,
      total,
      ...(item.productId ? { productId: item.productId } : {}),
    };
  });
}

function normalizeDeliveryLineItems(items: LineItemDto[]) {
  return normalizeStoredLineItems(items).map((item) => ({
    ...item,
    unitPrice: 0,
    total: 0,
  }));
}

function resolveDocumentLineData(data: CreateDocumentDto, type?: "delivery_note", vatRate = 0.2) {
  if (data.lineItems?.length) {
    const lineItems =
      type === "delivery_note"
        ? normalizeDeliveryLineItems(data.lineItems)
        : normalizeStoredLineItems(data.lineItems);
    const amountHT =
      type === "delivery_note"
        ? 0
        : Math.round(lineItems.reduce((sum, item) => sum + item.total, 0) * 100) / 100;
    const amountTTC = computeTtcFromHt(amountHT, vatRate);
    const service = lineItems.map((item) => item.description).join(", ");
    return { lineItems, amountHT, amountTTC, service, vatRate };
  }

  const amountHT = data.amountHT ?? 0;
  const amountTTC = computeTtcFromHt(amountHT, vatRate);
  const service = data.service?.trim() ?? "";
  const lineItems =
    type === "delivery_note"
      ? [{ description: service, quantity: 1, unitPrice: 0, total: 0 }]
      : buildLineItems(service, amountHT);
  return { lineItems, amountHT, amountTTC, service, vatRate };
}

function buildLineItems(service: string, amountHT: number) {
  return [{ description: service, quantity: 1, unitPrice: amountHT, total: amountHT }];
}

function resolveLineItemsUpdate(data: UpdateLineItemsDto, vatRate = 0.2) {
  const lineItems = normalizeStoredLineItems(data.lineItems);
  const amountHT = Math.round(lineItems.reduce((sum, item) => sum + item.total, 0) * 100) / 100;
  const amountTTC = computeTtcFromHt(amountHT, vatRate);
  const service = lineItems.map((item) => item.description).join(", ");
  return { lineItems, amountHT, amountTTC, service, vatRate };
}

function resolveDeliveryLineItemsUpdate(data: UpdateLineItemsDto) {
  const lineItems = normalizeDeliveryLineItems(data.lineItems);
  const service = lineItems.map((item) => item.description).join(", ");
  return { lineItems, service };
}

async function enrichWithClient<T extends { clientId: string }>(document: T) {
  const client = await prisma.client.findFirst({ where: { id: document.clientId } });
  return {
    ...document,
    clientPhone: client?.phone ?? null,
    clientEmail: client?.email ?? null,
    clientIce: client?.ice ?? null,
    contactName: client?.name ?? null,
  };
}

async function applyClientUpdates(
  organizationId: string,
  currentClientId: string,
  data: { clientId?: string; client?: string; clientIce?: string },
): Promise<{ clientId?: string; client?: string }> {
  const updates: { clientId?: string; client?: string } = {};

  if (data.clientId) {
    const client = await prisma.client.findFirst({
      where: { id: data.clientId, organizationId },
    });
    if (!client) throw new NotFoundError("Client introuvable");
    updates.clientId = client.id;
    updates.client = data.client?.trim() || client.company;
  } else if (data.client?.trim()) {
    updates.client = data.client.trim();
  }

  if (data.clientIce !== undefined) {
    const targetClientId = updates.clientId ?? currentClientId;
    await prisma.client.update({
      where: { id: targetClientId },
      data: { ice: data.clientIce.trim() || null },
    });
  }

  return updates;
}

function applyAmountUpdates(
  existing: { amountHt?: number | null; amountTtc?: number | null; vatRate?: number | null; total?: number | null },
  data: { amountHT?: number; amountTTC?: number; vatRate?: number },
) {
  const vatRate = data.vatRate ?? existing.vatRate ?? 0.2;
  let amountHT = data.amountHT ?? existing.amountHt ?? existing.total ?? 0;
  let amountTTC =
    data.amountTTC ??
    existing.amountTtc ??
    existing.total ??
    computeTtcFromHt(amountHT, vatRate);

  if (data.amountHT != null && data.amountTTC == null) {
    amountTTC = computeTtcFromHt(amountHT, vatRate);
  } else if (data.amountTTC != null && data.amountHT == null && amountHT > 0) {
    amountHT = existing.amountHt ?? amountHT;
  }

  amountHT = Math.round(amountHT * 100) / 100;
  amountTTC = Math.round(amountTTC * 100) / 100;

  return {
    amountHT,
    amountTTC,
    amount: formatAmountMad(amountTTC),
    vatRate,
  };
}

async function assertDocumentNumberAvailable(
  organizationId: string,
  model: "quote" | "invoice" | "deliveryNote",
  newId: string,
) {
  const existing =
    model === "quote"
      ? await prisma.quote.findFirst({ where: { id: newId, organizationId } })
      : model === "invoice"
        ? await prisma.invoice.findFirst({ where: { id: newId, organizationId } })
        : await prisma.deliveryNote.findFirst({ where: { id: newId, organizationId } });

  if (existing) throw new ConflictError("Ce numéro de document existe déjà");
}

async function findQuoteRow(organizationId: string, rawId: string) {
  for (const candidate of documentIdCandidates("quote", rawId)) {
    const row = await prisma.quote.findFirst({ where: { id: candidate, organizationId } });
    if (row) return row;
  }
  return null;
}

async function findInvoiceRow(organizationId: string, rawId: string) {
  for (const candidate of documentIdCandidates("invoice", rawId)) {
    const row = await prisma.invoice.findFirst({ where: { id: candidate, organizationId } });
    if (row) return row;
  }
  return null;
}

async function findDeliveryNoteRow(organizationId: string, rawId: string) {
  for (const candidate of documentIdCandidates("delivery_note", rawId)) {
    const row = await prisma.deliveryNote.findFirst({ where: { id: candidate, organizationId } });
    if (row) return row;
  }
  return null;
}

function documentLinkForGenerated(
  documents: Record<string, unknown>,
  firstId?: string,
): string | undefined {
  if (firstId) {
    const route = routeForDocumentId(firstId);
    if (route) return `${route}?id=${encodeURIComponent(firstId)}`;
  }

  const quoteId = (documents.quote as { id?: string } | undefined)?.id;
  if (quoteId) return `/quotes?id=${encodeURIComponent(quoteId)}`;

  const deliveryId = (documents.deliveryNote as { id?: string } | undefined)?.id;
  if (deliveryId) return `/delivery-notes?id=${encodeURIComponent(deliveryId)}`;

  const invoiceId = (documents.invoice as { id?: string } | undefined)?.id;
  if (invoiceId) return `/invoices?id=${encodeURIComponent(invoiceId)}`;

  return undefined;
}

export async function createQuote(organizationId: string, data: CreateDocumentDto) {
  const client = await resolveClient(organizationId, data.clientId);
  const { lineItems, amountHT, amountTTC, service } = resolveDocumentLineData(data);
  const id = await nextDocumentNumber(organizationId, "DEV");
  const row = await prisma.quote.create({
    data: {
      id,
      organizationId,
      clientId: client.id,
      client: client.company,
      date: formatDateFr(),
      amount: formatAmountMad(amountTTC),
      amountHt: amountHT,
      amountTtc: amountTTC,
      status: "Brouillon",
      service,
      lineItems,
    },
  });
  await refreshClientRevenue(organizationId, client.id);
  return mapQuote(row);
}

export async function createOrder(organizationId: string, data: CreateDocumentDto) {
  const client = await resolveClient(organizationId, data.clientId);
  const { lineItems, amountHT, amountTTC, service } = resolveDocumentLineData(data);
  const id = await nextDocumentNumber(organizationId, "BC");
  const row = await prisma.order.create({
    data: {
      id,
      organizationId,
      clientId: client.id,
      client: client.company,
      date: formatDateFr(),
      amount: formatAmountMad(amountTTC),
      amountHt: amountHT,
      amountTtc: amountTTC,
      status: "Confirmé",
      deliveryStatus: "En préparation",
      service,
      lineItems,
    },
  });
  return mapOrder(row);
}

export async function createDeliveryNote(organizationId: string, data: CreateDocumentDto) {
  const client = await resolveClient(organizationId, data.clientId);
  const { lineItems, service } = resolveDocumentLineData(data, "delivery_note");
  const driver = DEFAULT_DRIVER;
  const id = await nextDocumentNumber(organizationId, "BL");
  const row = await prisma.deliveryNote.create({
    data: {
      id,
      organizationId,
      clientId: client.id,
      client: client.company,
      date: formatDateFr(),
      driver,
      address: client.address ?? client.city ?? "Casablanca, Maroc",
      status: "En préparation",
      service,
      lineItems,
    },
  });
  return mapDeliveryNote(row);
}

export async function createInvoice(organizationId: string, data: CreateDocumentDto) {
  const client = await resolveClient(organizationId, data.clientId);
  const { lineItems, amountHT, amountTTC, service, vatRate } = resolveDocumentLineData(data);
  const id = await nextDocumentNumber(organizationId, "FAC");
  const row = await prisma.invoice.create({
    data: {
      id,
      organizationId,
      clientId: client.id,
      client: client.company,
      date: formatDateFr(),
      dueDate: formatDateFr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
      amount: formatAmountMad(amountTTC),
      status: "En attente",
      paid: 0,
      total: amountTTC,
      amountHt: amountHT,
      vatRate,
      service,
      lineItems,
    },
  });
  await refreshClientRevenue(organizationId, client.id);
  return mapInvoice(row);
}

function buildDocumentSearchFilter(search: string | undefined, includeDriver = false) {
  if (!search?.trim()) return {};
  const q = search.trim();
  const or: Array<Record<string, unknown>> = [
    { client: { contains: q, mode: "insensitive" } },
    { id: { contains: q, mode: "insensitive" } },
  ];
  if (includeDriver) {
    or.push({ driver: { contains: q, mode: "insensitive" } });
  }
  return { OR: or };
}

export async function listQuotes(organizationId: string, search?: string) {
  const rows = await prisma.quote.findMany({
    where: { organizationId, ...buildDocumentSearchFilter(search) },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapQuote);
}

export async function getQuote(organizationId: string, id: string) {
  const row = await findQuoteRow(organizationId, id);
  if (!row) return null;
  return enrichWithClient(mapQuote(row));
}

export async function convertQuoteToOrder(organizationId: string, id: string, userId?: string) {
  const quote = await getQuote(organizationId, id);
  if (!quote) throw new NotFoundError("Devis introuvable");

  const orderId = await nextDocumentNumber(organizationId, "BC");
  const row = await prisma.order.create({
    data: {
      id: orderId,
      organizationId,
      clientId: quote.clientId,
      quoteId: id,
      client: quote.client,
      date: quote.date,
      amount: quote.amount,
      amountHt: quote.amountHT ?? 0,
      amountTtc: quote.amountTTC ?? 0,
      status: "Confirmé",
      deliveryStatus: "En préparation",
      service: quote.service,
      lineItems: (quote.lineItems ?? undefined) as Prisma.InputJsonValue | undefined,
      aiGenerated: quote.aiGenerated,
    },
  });

  if (userId) {
    await logActivity({
      organizationId,
      userId,
      action: "quote.converted_to_order",
      entityType: "order",
      entityId: orderId,
      metadata: { quoteId: id },
    });
  }

  return mapOrder(row);
}

export async function convertQuoteToInvoice(organizationId: string, id: string, userId?: string) {
  const quote = await getQuote(organizationId, id);
  if (!quote) throw new NotFoundError("Devis introuvable");

  const invoiceId = await nextDocumentNumber(organizationId, "FAC");
  const amountHT = quote.amountHT ?? 0;
  const amountTTC = quote.amountTTC ?? computeTtcFromHt(amountHT);
  const vatRate = amountHT > 0 ? Math.round(((amountTTC - amountHT) / amountHT) * 10000) / 10000 : 0.2;
  const row = await prisma.invoice.create({
    data: {
      id: invoiceId,
      organizationId,
      clientId: quote.clientId,
      client: quote.client,
      date: formatDateFr(),
      dueDate: formatDateFr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
      amount: formatAmountMad(amountTTC),
      status: "En attente",
      paid: 0,
      total: amountTTC,
      amountHt: amountHT,
      vatRate,
      service: quote.service,
      lineItems: (quote.lineItems ?? undefined) as Prisma.InputJsonValue | undefined,
      aiGenerated: quote.aiGenerated,
    },
  });

  if (userId) {
    await logActivity({
      organizationId,
      userId,
      action: "quote.converted_to_invoice",
      entityType: "invoice",
      entityId: invoiceId,
      metadata: { quoteId: id },
    });
  }

  return mapInvoice(row);
}

export async function convertQuoteToDeliveryNote(organizationId: string, id: string, userId?: string) {
  const quote = await getQuote(organizationId, id);
  if (!quote) throw new NotFoundError("Devis introuvable");

  const client = await resolveClient(organizationId, quote.clientId);
  const deliveryNoteId = await nextDocumentNumber(organizationId, "BL");
  const row = await prisma.deliveryNote.create({
    data: {
      id: deliveryNoteId,
      organizationId,
      clientId: quote.clientId,
      client: quote.client,
      date: formatDateFr(),
      driver: DEFAULT_DRIVER,
      address: client.address ?? client.city ?? "Casablanca, Maroc",
      status: "En préparation",
      service: quote.service,
      lineItems: (quote.lineItems ?? undefined) as Prisma.InputJsonValue | undefined,
      aiGenerated: quote.aiGenerated,
    },
  });

  if (userId) {
    await logActivity({
      organizationId,
      userId,
      action: "quote.converted_to_delivery_note",
      entityType: "delivery_note",
      entityId: deliveryNoteId,
      metadata: { quoteId: id },
    });
  }

  return mapDeliveryNote(row);
}

export async function listOrders(organizationId: string, search?: string) {
  const rows = await prisma.order.findMany({
    where: { organizationId, ...buildDocumentSearchFilter(search) },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapOrder);
}

export async function getOrder(organizationId: string, id: string) {
  const row = await prisma.order.findFirst({ where: { id, organizationId } });
  if (!row) return null;
  return enrichWithClient(mapOrder(row));
}

export async function shipOrder(organizationId: string, id: string) {
  const existing = await getOrder(organizationId, id);
  if (!existing) throw new NotFoundError("Commande introuvable");
  const row = await prisma.order.update({
    where: { id },
    data: { deliveryStatus: "Expédié" },
  });
  return mapOrder(row);
}

export async function listDeliveryNotes(organizationId: string, search?: string) {
  const rows = await prisma.deliveryNote.findMany({
    where: { organizationId, ...buildDocumentSearchFilter(search, true) },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapDeliveryNote);
}

export async function getDeliveryNote(organizationId: string, id: string) {
  const row = await findDeliveryNoteRow(organizationId, id);
  if (!row) return null;
  return enrichWithClient(mapDeliveryNote(row));
}

export async function listInvoices(organizationId: string, search?: string) {
  const rows = await prisma.invoice.findMany({
    where: { organizationId, ...buildDocumentSearchFilter(search) },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapInvoice);
}

export async function getInvoice(organizationId: string, id: string) {
  const row = await findInvoiceRow(organizationId, id);
  if (!row) return null;
  return enrichWithClient(mapInvoice(row));
}

export async function remindInvoice(organizationId: string, id: string, userId: string) {
  const { sendInvoiceReminderByEmail } = await import("./document.email.service.js");
  return sendInvoiceReminderByEmail(organizationId, id, userId);
}

export async function updateQuote(organizationId: string, id: string, data: UpdateQuoteDto) {
  const existing = await findQuoteRow(organizationId, id);
  if (!existing) return null;

  const clientUpdates = await applyClientUpdates(organizationId, existing.clientId, data);
  const amountUpdates =
    data.amountHT != null || data.amountTTC != null
      ? applyAmountUpdates(existing, data)
      : null;

  const updateData: Prisma.QuoteUpdateInput = {
    ...(data.date !== undefined && { date: data.date }),
    ...(data.service !== undefined && { service: data.service.trim() || null }),
    ...(data.status !== undefined && { status: data.status }),
    ...clientUpdates,
    ...(amountUpdates && {
      amountHt: amountUpdates.amountHT,
      amountTtc: amountUpdates.amountTTC,
      amount: amountUpdates.amount,
    }),
  };

  const newId = data.newId?.trim();
  if (newId && newId !== existing.id) {
    await assertDocumentNumberAvailable(organizationId, "quote", newId);
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.quote.create({
        data: {
          id: newId,
          organizationId: existing.organizationId,
          clientId: (clientUpdates.clientId as string | undefined) ?? existing.clientId,
          client: (clientUpdates.client as string | undefined) ?? existing.client,
          date: data.date ?? existing.date,
          amount: amountUpdates?.amount ?? existing.amount,
          amountHt: amountUpdates?.amountHT ?? existing.amountHt,
          amountTtc: amountUpdates?.amountTTC ?? existing.amountTtc,
          status: data.status ?? existing.status,
          service: data.service !== undefined ? data.service.trim() || null : existing.service,
          lineItems: existing.lineItems ?? undefined,
          aiGenerated: existing.aiGenerated,
          createdAt: existing.createdAt,
        },
      });
      await tx.order.updateMany({ where: { quoteId: existing.id }, data: { quoteId: newId } });
      await tx.quote.delete({ where: { id: existing.id } });
      return created;
    });
    return enrichWithClient(mapQuote(row));
  }

  const row = await prisma.quote.update({ where: { id: existing.id }, data: updateData });
  return enrichWithClient(mapQuote(row));
}

export async function updateInvoice(organizationId: string, id: string, data: UpdateInvoiceDto) {
  const existing = await findInvoiceRow(organizationId, id);
  if (!existing) return null;

  const clientUpdates = await applyClientUpdates(organizationId, existing.clientId, data);
  const amountUpdates =
    data.amountHT != null || data.amountTTC != null || data.vatRate != null
      ? applyAmountUpdates(existing, data)
      : null;

  let paid = existing.paid;
  if (data.status !== undefined) {
    paid =
      data.status === "Payée"
        ? amountUpdates?.amountTTC ?? existing.total
        : data.status === "Partiellement payée"
          ? existing.paid
          : 0;
  }

  const updateData: Prisma.InvoiceUpdateInput = {
    ...(data.date !== undefined && { date: data.date }),
    ...(data.dueDate !== undefined && { dueDate: data.dueDate }),
    ...(data.service !== undefined && { service: data.service.trim() || null }),
    ...(data.status !== undefined && { status: data.status, paid }),
    ...(data.vatRate !== undefined && { vatRate: data.vatRate }),
    ...clientUpdates,
    ...(amountUpdates && {
      amountHt: amountUpdates.amountHT,
      total: amountUpdates.amountTTC,
      amount: amountUpdates.amount,
      vatRate: amountUpdates.vatRate,
    }),
  };

  const newId = data.newId?.trim();
  if (newId && newId !== existing.id) {
    await assertDocumentNumberAvailable(organizationId, "invoice", newId);
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.invoice.create({
        data: {
          id: newId,
          organizationId: existing.organizationId,
          clientId: (clientUpdates.clientId as string | undefined) ?? existing.clientId,
          client: (clientUpdates.client as string | undefined) ?? existing.client,
          date: data.date ?? existing.date,
          dueDate: data.dueDate ?? existing.dueDate,
          amount: amountUpdates?.amount ?? existing.amount,
          status: data.status ?? existing.status,
          paid: data.status !== undefined ? paid : existing.paid,
          total: amountUpdates?.amountTTC ?? existing.total,
          amountHt: amountUpdates?.amountHT ?? existing.amountHt,
          vatRate: amountUpdates?.vatRate ?? data.vatRate ?? existing.vatRate,
          service: data.service !== undefined ? data.service.trim() || null : existing.service,
          lineItems: existing.lineItems ?? undefined,
          aiGenerated: existing.aiGenerated,
          createdAt: existing.createdAt,
        },
      });
      await tx.invoice.delete({ where: { id: existing.id } });
      return created;
    });
    return enrichWithClient(mapInvoice(row));
  }

  const row = await prisma.invoice.update({ where: { id: existing.id }, data: updateData });
  return enrichWithClient(mapInvoice(row));
}

export async function updateInvoiceStatus(organizationId: string, id: string, status: string) {
  return updateInvoice(organizationId, id, { status });
}

export async function updateQuoteLineItems(
  organizationId: string,
  id: string,
  data: UpdateLineItemsDto,
) {
  const existing = await prisma.quote.findFirst({ where: { id, organizationId } });
  if (!existing) return null;

  const { lineItems, amountHT, amountTTC, service } = resolveLineItemsUpdate(data);
  const row = await prisma.quote.update({
    where: { id },
    data: {
      lineItems,
      amountHt: amountHT,
      amountTtc: amountTTC,
      amount: formatAmountMad(amountTTC),
      service,
    },
  });
  return enrichWithClient(mapQuote(row));
}

export async function updateInvoiceLineItems(
  organizationId: string,
  id: string,
  data: UpdateLineItemsDto,
) {
  const existing = await prisma.invoice.findFirst({ where: { id, organizationId } });
  if (!existing) return null;

  const vatRate = existing.vatRate ?? 0.2;
  const { lineItems, amountHT, amountTTC, service } = resolveLineItemsUpdate(data, vatRate);
  const row = await prisma.invoice.update({
    where: { id },
    data: {
      lineItems,
      total: amountTTC,
      amountHt: amountHT,
      amount: formatAmountMad(amountTTC),
      service,
    },
  });
  return enrichWithClient(mapInvoice(row));
}

export async function updateDeliveryNoteLineItems(
  organizationId: string,
  id: string,
  data: UpdateLineItemsDto,
) {
  const existing = await findDeliveryNoteRow(organizationId, id);
  if (!existing) return null;

  const { lineItems: deliveryLineItems, service } = resolveDeliveryLineItemsUpdate(data);
  const row = await prisma.deliveryNote.update({
    where: { id: existing.id },
    data: { lineItems: deliveryLineItems, service },
  });
  return enrichWithClient(mapDeliveryNote(row));
}

export async function updateDeliveryNote(
  organizationId: string,
  id: string,
  data: UpdateDeliveryNoteDto,
) {
  const existing = await findDeliveryNoteRow(organizationId, id);
  if (!existing) return null;

  const clientUpdates = await applyClientUpdates(organizationId, existing.clientId, data);

  const updateData: Prisma.DeliveryNoteUpdateInput = {
    ...(data.date !== undefined && { date: data.date }),
    ...(data.service !== undefined && { service: data.service.trim() || null }),
    ...(data.status !== undefined && { status: data.status }),
    ...(data.driver !== undefined && { driver: data.driver.trim() }),
    ...(data.address !== undefined && { address: data.address.trim() }),
    ...clientUpdates,
  };

  const newId = data.newId?.trim();
  if (newId && newId !== existing.id) {
    await assertDocumentNumberAvailable(organizationId, "deliveryNote", newId);
    const row = await prisma.$transaction(async (tx) => {
      const created = await tx.deliveryNote.create({
        data: {
          id: newId,
          organizationId: existing.organizationId,
          clientId: (clientUpdates.clientId as string | undefined) ?? existing.clientId,
          orderId: existing.orderId,
          client: (clientUpdates.client as string | undefined) ?? existing.client,
          date: data.date ?? existing.date,
          driver: data.driver !== undefined ? data.driver.trim() : existing.driver,
          address: data.address !== undefined ? data.address.trim() : existing.address,
          status: data.status ?? existing.status,
          service: data.service !== undefined ? data.service.trim() || null : existing.service,
          lineItems: existing.lineItems ?? undefined,
          aiGenerated: existing.aiGenerated,
          createdAt: existing.createdAt,
        },
      });
      await tx.deliveryNote.delete({ where: { id: existing.id } });
      return created;
    });
    return enrichWithClient(mapDeliveryNote(row));
  }

  const row = await prisma.deliveryNote.update({
    where: { id: existing.id },
    data: updateData,
  });
  return enrichWithClient(mapDeliveryNote(row));
}

export async function getDocumentStats(organizationId: string) {
  const [
    quoteCount,
    quoteTotal,
    quotesAccepted,
    quotesPending,
    orderCount,
    ordersInProgress,
    ordersDelivered,
    orderTotalValue,
    deliveryCount,
    deliveriesInTransit,
    deliveriesDelivered,
    invoiceCount,
    invoiceTotals,
    invoicesPending,
  ] = await Promise.all([
    prisma.quote.count({ where: { organizationId } }),
    prisma.quote.aggregate({ where: { organizationId }, _sum: { amountTtc: true } }),
    prisma.quote.count({ where: { organizationId, status: "Accepté" } }),
    prisma.quote.count({ where: { organizationId, status: "Brouillon" } }),
    prisma.order.count({ where: { organizationId } }),
    prisma.order.count({ where: { organizationId, deliveryStatus: { not: "Livré" } } }),
    prisma.order.count({ where: { organizationId, deliveryStatus: "Livré" } }),
    prisma.order.aggregate({ where: { organizationId }, _sum: { amountTtc: true } }),
    prisma.deliveryNote.count({ where: { organizationId } }),
    prisma.deliveryNote.count({ where: { organizationId, status: "En transit" } }),
    prisma.deliveryNote.count({ where: { organizationId, status: "Livré" } }),
    prisma.invoice.count({ where: { organizationId } }),
    prisma.invoice.aggregate({ where: { organizationId }, _sum: { total: true, paid: true } }),
    prisma.invoice.count({
      where: {
        organizationId,
        status: { in: ["En attente", "En retard", "Partiellement payée"] },
      },
    }),
  ]);

  const totalAmount = invoiceTotals._sum.total ?? 0;
  const paidAmount = invoiceTotals._sum.paid ?? 0;

  return {
    quotes: {
      total: quoteCount,
      totalAmount: quoteTotal._sum.amountTtc ?? 0,
      acceptanceRate: quoteCount > 0 ? Math.round((quotesAccepted / quoteCount) * 100) : 0,
      pending: quotesPending,
    },
    orders: {
      total: orderCount,
      inProgress: ordersInProgress,
      delivered: ordersDelivered,
      totalValue: orderTotalValue._sum.amountTtc ?? 0,
    },
    deliveries: {
      total: deliveryCount,
      inTransit: deliveriesInTransit,
      delivered: deliveriesDelivered,
      successRate:
        deliveryCount > 0 ? Math.round((deliveriesDelivered / deliveryCount) * 1000) / 10 : 0,
    },
    invoices: {
      total: invoiceCount,
      totalAmount,
      paidAmount,
      pendingAmount: totalAmount - paidAmount,
      recoveryRate: totalAmount > 0 ? Math.round((paidAmount / totalAmount) * 1000) / 10 : 0,
      pending: invoicesPending,
    },
    documentsGenerated: {
      quotes: quoteCount,
      orders: orderCount,
      deliveries: deliveryCount,
      invoices: invoiceCount,
    },
  };
}

export async function updateOrder(
  organizationId: string,
  id: string,
  data: { status?: string; deliveryStatus?: string },
) {
  const existing = await prisma.order.findFirst({ where: { id, organizationId } });
  if (!existing) return null;
  const row = await prisma.order.update({
    where: { id },
    data: {
      ...(data.status ? { status: data.status } : {}),
      ...(data.deliveryStatus ? { deliveryStatus: data.deliveryStatus } : {}),
    },
  });
  return enrichWithClient(mapOrder(row));
}

export async function updateOrderLineItems(
  organizationId: string,
  id: string,
  data: UpdateLineItemsDto,
) {
  const existing = await prisma.order.findFirst({ where: { id, organizationId } });
  if (!existing) return null;

  const { lineItems, amountHT, amountTTC, service } = resolveLineItemsUpdate(data);
  const row = await prisma.order.update({
    where: { id },
    data: {
      lineItems,
      amountHt: amountHT,
      amountTtc: amountTTC,
      amount: formatAmountMad(amountTTC),
      service,
    },
  });
  return enrichWithClient(mapOrder(row));
}

export async function deleteQuote(organizationId: string, id: string) {
  const existing = await prisma.quote.findFirst({ where: { id, organizationId } });
  if (!existing) return false;
  await prisma.quote.delete({ where: { id } });
  return true;
}

export async function deleteOrder(organizationId: string, id: string) {
  const existing = await prisma.order.findFirst({ where: { id, organizationId } });
  if (!existing) return false;
  const linked = await prisma.deliveryNote.count({ where: { orderId: id } });
  if (linked > 0) throw new AppError(409, "Impossible de supprimer: bons de livraison liés");
  await prisma.order.delete({ where: { id } });
  return true;
}

export async function deleteInvoice(organizationId: string, id: string) {
  const existing = await prisma.invoice.findFirst({ where: { id, organizationId } });
  if (!existing) return false;
  await prisma.invoice.delete({ where: { id } });
  return true;
}

export async function deleteDeliveryNote(organizationId: string, id: string) {
  const existing = await findDeliveryNoteRow(organizationId, id);
  if (!existing) return false;
  await prisma.deliveryNote.delete({ where: { id: existing.id } });
  return true;
}
