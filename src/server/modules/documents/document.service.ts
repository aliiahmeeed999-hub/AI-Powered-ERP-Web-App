import { prisma } from "../../lib/prisma.js";
import { AppError, NotFoundError } from "../../lib/errors.js";
import {
  mapQuote,
  mapOrder,
  mapDeliveryNote,
  mapInvoice,
} from "../../lib/mappers.js";
import { nextDocumentNumber } from "../../lib/documents/counters.js";
import { formatAmountMad, formatDateFr } from "../../lib/formatters.js";
import { findClientByCompany } from "../clients/client.service.js";
import { createNotification } from "../notifications/notification.service.js";
import type { BusinessExtraction } from "../../lib/openai.js";
import type { CreateDocumentDto } from "./document.dto.js";

const DOCUMENT_LABELS: Record<string, string> = {
  quote: "Devis",
  delivery_note: "Bon de Livraison",
  invoice: "Facture",
};

const DRIVERS = [
  "Hassan Benali",
  "Mohammed Idrissi",
  "Ahmed Tazi",
  "Youssef Alami",
  "Karim Bennani",
];

export function resolveSessionStatus(
  confidence: number,
  requested: string[],
  created: string[],
): string {
  if (created.length === 0) return "Échec";
  if (confidence < 80) return "Révision requise";
  if (created.length < requested.length) return "Partiel";
  return "Succès";
}

export async function createDocumentsFromExtraction(
  organizationId: string,
  extraction: BusinessExtraction,
  userId?: string,
  clientId?: string,
) {
  const date = formatDateFr();
  const dueDate = formatDateFr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
  const amountHT = extraction.amountHT ?? 0;
  const amountTTC = Math.round(amountHT * (1 + (extraction.vatRate ?? 0.2)));
  const amountFormatted = amountHT > 0 ? formatAmountMad(amountTTC) : "Non spécifié";
  const driver = DRIVERS[Math.floor(Math.random() * DRIVERS.length)];

  let client;
  let clientName = extraction.client;

  if (clientId) {
    client = await prisma.client.findFirst({ where: { id: clientId, organizationId } });
    if (!client) throw new NotFoundError("Client introuvable");
    clientName = client.company;
  } else {
    client = await findClientByCompany(organizationId, extraction.client);
    if (!client) {
      const address = extraction.address || "Casablanca, Maroc";
      client = await prisma.client.create({
        data: {
          organizationId,
          name: extraction.client,
          company: extraction.client,
          city: "Casablanca",
          address,
          status: "Actif",
        },
      });
    }
  }

  const address = extraction.address || client.address || client.city || "Casablanca, Maroc";

  const documents: Record<string, unknown> = {};
  const documentsGenerated: string[] = [];
  const lineItems = [
    {
      description: extraction.service,
      quantity: 1,
      unitPrice: amountHT,
      total: amountHT,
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
            status: "Brouillon",
            service: extraction.service,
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
            status: "En préparation",
            service: extraction.service,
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
            service: extraction.service,
            lineItems,
            aiGenerated: true,
          },
        });
        documents.invoice = mapInvoice(row);
        documentsGenerated.push(DOCUMENT_LABELS.invoice);
      }
    }
  });

  if (userId && documentsGenerated.length > 0) {
    const firstId =
      (documents.quote as { id?: string } | undefined)?.id ??
      (documents.deliveryNote as { id?: string } | undefined)?.id ??
      (documents.invoice as { id?: string } | undefined)?.id;

    await createNotification({
      organizationId,
      userId,
      title: "Document généré",
      message: `${documentsGenerated.join(", ")} créé(s) pour ${extraction.client}${firstId ? ` — ${firstId}` : ""}`,
    });
  }

  return { documents, documentsGenerated };
}

async function resolveClient(organizationId: string, clientId: string) {
  const client = await prisma.client.findFirst({ where: { id: clientId, organizationId } });
  if (!client) throw new NotFoundError("Client introuvable");
  return client;
}

function buildLineItems(service: string, amountHT: number) {
  return [{ description: service, quantity: 1, unitPrice: amountHT, total: amountHT }];
}

async function enrichWithClient<T extends { clientId: string }>(document: T) {
  const client = await prisma.client.findFirst({ where: { id: document.clientId } });
  return {
    ...document,
    clientPhone: client?.phone ?? null,
    clientIce: null as string | null,
  };
}

export async function createQuote(organizationId: string, data: CreateDocumentDto) {
  const client = await resolveClient(organizationId, data.clientId);
  const amountHT = data.amountHT;
  const amountTTC = Math.round(amountHT * 1.2);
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
      service: data.service,
      lineItems: buildLineItems(data.service, amountHT),
    },
  });
  return mapQuote(row);
}

export async function createOrder(organizationId: string, data: CreateDocumentDto) {
  const client = await resolveClient(organizationId, data.clientId);
  const amountHT = data.amountHT;
  const amountTTC = Math.round(amountHT * 1.2);
  const id = await nextDocumentNumber(organizationId, "BC");
  const row = await prisma.order.create({
    data: {
      id,
      organizationId,
      clientId: client.id,
      client: client.company,
      date: formatDateFr(),
      amount: formatAmountMad(amountTTC),
      amountTtc: amountTTC,
      status: "Confirmé",
      deliveryStatus: "En préparation",
      service: data.service,
    },
  });
  return mapOrder(row);
}

export async function createDeliveryNote(organizationId: string, data: CreateDocumentDto) {
  const client = await resolveClient(organizationId, data.clientId);
  const driver = DRIVERS[Math.floor(Math.random() * DRIVERS.length)];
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
      service: data.service,
    },
  });
  return mapDeliveryNote(row);
}

export async function createInvoice(organizationId: string, data: CreateDocumentDto) {
  const client = await resolveClient(organizationId, data.clientId);
  const amountHT = data.amountHT;
  const amountTTC = Math.round(amountHT * 1.2);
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
      service: data.service,
      lineItems: buildLineItems(data.service, amountHT),
    },
  });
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
  const row = await prisma.quote.findFirst({ where: { id, organizationId } });
  if (!row) return null;
  return enrichWithClient(mapQuote(row));
}

export async function updateQuoteStatus(organizationId: string, id: string, status: string) {
  const existing = await prisma.quote.findFirst({ where: { id, organizationId } });
  if (!existing) return null;
  const row = await prisma.quote.update({ where: { id }, data: { status } });
  return mapQuote(row);
}

export async function convertQuoteToOrder(organizationId: string, id: string) {
  const quote = await getQuote(organizationId, id);
  if (!quote) throw new NotFoundError("Devis introuvable");
  if (quote.status !== "Accepté") {
    throw new AppError(400, "Seuls les devis acceptés peuvent être convertis");
  }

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
      amountTtc: quote.amountTTC ?? 0,
      status: "Confirmé",
      deliveryStatus: "En préparation",
      service: quote.service,
      aiGenerated: quote.aiGenerated,
    },
  });
  return mapOrder(row);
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
  return mapOrder(row);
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
  const row = await prisma.deliveryNote.findFirst({ where: { id, organizationId } });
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
  const row = await prisma.invoice.findFirst({ where: { id, organizationId } });
  if (!row) return null;
  return enrichWithClient(mapInvoice(row));
}

export async function remindInvoice(organizationId: string, id: string, userId: string) {
  const invoice = await getInvoice(organizationId, id);
  if (!invoice) throw new NotFoundError("Facture introuvable");

  await createNotification({
    organizationId,
    userId,
    title: "Relance envoyée",
    message: `Relance envoyée pour ${id} — ${invoice.client}`,
  });

  return invoice;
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
