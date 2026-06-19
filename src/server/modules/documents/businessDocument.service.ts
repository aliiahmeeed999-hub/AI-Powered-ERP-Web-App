import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { nextDocumentNumber } from "../../lib/documents/counters.js";
import { formatAmountMad, formatDateFr, computeTtcFromHt } from "../../lib/formatters.js";
import type { CreateBusinessDocumentDto } from "./document.dto.js";

async function resolveClient(organizationId: string, clientId: string) {
  const client = await prisma.client.findFirst({ where: { id: clientId, organizationId } });
  if (!client) throw new NotFoundError("Client introuvable");
  return client;
}

const TYPE_PREFIX: Record<string, string> = {
  purchase_order: "PO",
  contract: "CTR",
  report: "RPT",
};

const TYPE_LABEL: Record<string, string> = {
  purchase_order: "Bon de commande",
  contract: "Contrat",
  report: "Rapport",
};

function normalizeLineItems(items: Array<{ description: string; quantity: number; unitPrice: number; discount?: number }>) {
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
    };
  });
}

function resolveBusinessLineData(data: CreateBusinessDocumentDto) {
  if (data.lineItems?.length) {
    const lineItems = normalizeLineItems(data.lineItems);
    const amountHT = Math.round(lineItems.reduce((sum, item) => sum + item.total, 0) * 100) / 100;
    const amountTTC = computeTtcFromHt(amountHT);
    const service = lineItems.map((item) => item.description).join(", ");
    return { lineItems, amountHT, amountTTC, service, amount: formatAmountMad(amountTTC) };
  }

  const amountHT = data.amountHT ?? 0;
  const amountTTC = computeTtcFromHt(amountHT);
  const service = data.service?.trim() ?? "";
  const lineItems = service
    ? [{ description: service, quantity: 1, unitPrice: amountHT, discount: 0, total: amountHT }]
    : [];
  return {
    lineItems,
    amountHT,
    amountTTC,
    service,
    amount: amountHT > 0 ? formatAmountMad(amountTTC) : null,
  };
}

export async function listBusinessDocuments(organizationId: string, type: string, search?: string) {
  const where: Record<string, unknown> = { organizationId, type };
  if (search?.trim()) {
    const q = search.trim();
    where.OR = [
      { client: { contains: q, mode: "insensitive" } },
      { id: { contains: q, mode: "insensitive" } },
    ];
  }
  return prisma.businessDocument.findMany({ where, orderBy: { createdAt: "desc" } });
}

export async function getBusinessDocument(organizationId: string, id: string) {
  return prisma.businessDocument.findFirst({ where: { id, organizationId } });
}

export async function createBusinessDocument(
  organizationId: string,
  type: string,
  data: CreateBusinessDocumentDto,
) {
  const prefix = TYPE_PREFIX[type];
  if (!prefix) throw new NotFoundError("Type de document invalide");

  let clientName = "—";
  let clientId: string | undefined;
  if (data.clientId) {
    const client = await resolveClient(organizationId, data.clientId);
    clientName = client.company;
    clientId = client.id;
  }

  const { lineItems, amountHT, amountTTC, service, amount } = resolveBusinessLineData(data);
  const id = await nextDocumentNumber(organizationId, prefix);

  return prisma.businessDocument.create({
    data: {
      id,
      organizationId,
      clientId,
      type,
      client: clientName,
      date: formatDateFr(),
      amount,
      amountHt: amountHT,
      amountTtc: amountTTC,
      status: "Brouillon",
      service,
      lineItems,
      content: data.content,
    },
  });
}

export async function updateBusinessDocument(
  organizationId: string,
  id: string,
  data: Partial<CreateBusinessDocumentDto> & { status?: string },
) {
  const existing = await prisma.businessDocument.findFirst({ where: { id, organizationId } });
  if (!existing) return null;

  const updates: Record<string, unknown> = {};
  if (data.status) updates.status = data.status;
  if (data.content !== undefined) updates.content = data.content;
  if (data.lineItems?.length) {
    const resolved = resolveBusinessLineData({ ...data, clientId: data.clientId });
    Object.assign(updates, {
      lineItems: resolved.lineItems,
      amountHt: resolved.amountHT,
      amountTtc: resolved.amountTTC,
      amount: resolved.amount,
      service: resolved.service,
    });
  }

  return prisma.businessDocument.update({ where: { id }, data: updates });
}

export async function deleteBusinessDocument(organizationId: string, id: string) {
  const existing = await prisma.businessDocument.findFirst({ where: { id, organizationId } });
  if (!existing) return false;
  await prisma.businessDocument.delete({ where: { id } });
  return true;
}

export function businessDocumentLabel(type: string) {
  return TYPE_LABEL[type] ?? type;
}
