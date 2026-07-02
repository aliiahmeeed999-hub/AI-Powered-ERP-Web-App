import { prisma } from "../../lib/prisma.js";
import { NotFoundError } from "../../lib/errors.js";
import { mapInvoice } from "../../lib/mappers.js";
import { getSettings } from "../settings/settings.service.js";
import { buildDocumentEmailHtml, sendEmailWithRetry } from "../../lib/email/email.service.js";
import { generateDocumentPdf, type PdfLineItem } from "../../lib/documents/pdfGenerator.js";
import { companyOverridesFromSettings } from "../../lib/documents/documentFormatting.js";
import { logActivity } from "../../lib/activityLog.js";
import { createNotification } from "../notifications/notification.service.js";

function parseLineItems(raw: unknown): PdfLineItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => {
    const row = item as Record<string, unknown>;
    return {
      description: String(row.description ?? row.label ?? ""),
      quantity: Number(row.quantity ?? 1),
      unitPrice: Number(row.unitPrice ?? 0),
      total: Number(row.total ?? 0),
    };
  });
}

async function resolveRecipientEmail(clientId: string): Promise<string> {
  const client = await prisma.client.findFirst({ where: { id: clientId } });
  if (!client?.email?.trim()) {
    throw new NotFoundError("Email client introuvable — renseignez l'email du client");
  }
  return client.email.trim();
}

async function sendDocumentEmail(params: {
  organizationId: string;
  userId?: string;
  documentType: string;
  documentId: string;
  clientId: string;
  clientName: string;
  documentLabel: string;
  amount?: string;
  message: string;
  pdfData: {
    type: string;
    date: string;
    dueDate?: string;
    lineItems: PdfLineItem[];
    amountHT: number;
    amountTTC: number;
    service?: string;
    vatRate?: number;
    clientIce?: string;
    isDeliveryNote?: boolean;
  };
}) {
  const settings = await getSettings(params.organizationId);
  const companyName = settings.companyName || settings.companyLegalName || "INFO JOB SERVICE";
  const to = await resolveRecipientEmail(params.clientId);
  const html = buildDocumentEmailHtml({
    companyName,
    documentLabel: params.documentLabel,
    documentId: params.documentId,
    clientName: params.clientName,
    amount: params.amount,
    message: params.message,
  });

  const pdfBuffer = await generateDocumentPdf({
    type: params.pdfData.type,
    id: params.documentId,
    client: params.clientName,
    date: params.pdfData.date,
    dueDate: params.pdfData.dueDate,
    companyName,
    company: companyOverridesFromSettings(settings),
    lineItems: params.pdfData.lineItems,
    amountHT: params.pdfData.amountHT,
    amountTTC: params.pdfData.amountTTC,
    service: params.pdfData.service,
    vatRate: params.pdfData.vatRate,
    clientIce: params.pdfData.clientIce,
    isDeliveryNote: params.pdfData.isDeliveryNote,
  });

  await sendEmailWithRetry({
    organizationId: params.organizationId,
    userId: params.userId,
    documentType: params.documentType,
    documentId: params.documentId,
    to,
    subject: `${params.documentLabel} ${params.documentId} — ${params.clientName}`,
    html,
    text: params.message,
    pdfBuffer,
    pdfFilename: `${params.documentId}.pdf`,
  });
}

export async function sendInvoiceReminderByEmail(organizationId: string, id: string, userId?: string) {
  const invoice = await prisma.invoice.findFirst({ where: { id, organizationId } });
  if (!invoice) throw new NotFoundError("Facture introuvable");

  await sendDocumentEmail({
    organizationId,
    userId,
    documentType: "invoice_reminder",
    documentId: id,
    clientId: invoice.clientId,
    clientName: invoice.client,
    documentLabel: "Relance facture",
    amount: invoice.amount,
    message: `Rappel: la facture ${id} est en attente de paiement (échéance: ${invoice.dueDate}).`,
    pdfData: {
      type: "FACTURE",
      date: invoice.date,
      dueDate: invoice.dueDate ?? undefined,
      lineItems: parseLineItems(invoice.lineItems),
      amountHT: invoice.amountHt ?? Math.round((invoice.total / (1 + (invoice.vatRate ?? 0.2))) * 100) / 100,
      amountTTC: invoice.total,
      vatRate: invoice.vatRate ?? 0.2,
      service: invoice.service ?? undefined,
    },
  });

  await logActivity({ organizationId, userId, action: "invoice.reminded", entityType: "invoice", entityId: id });
  if (userId) {
    await createNotification({
      organizationId,
      userId,
      title: "Relance envoyée",
      message: `Relance envoyée pour ${id} — ${invoice.client}`,
      category: "payments",
    });
  }
  return mapInvoice(invoice);
}

export async function sendBusinessDocumentByEmail(
  organizationId: string,
  id: string,
  userId?: string,
) {
  const doc = await prisma.businessDocument.findFirst({ where: { id, organizationId } });
  if (!doc) throw new NotFoundError("Document introuvable");
  if (!doc.clientId) throw new NotFoundError("Client requis pour l'envoi par email");

  const label =
    doc.type === "purchase_order"
      ? "Bon de commande fournisseur"
      : doc.type === "contract"
        ? "Contrat"
        : "Rapport";

  await sendDocumentEmail({
    organizationId,
    userId,
    documentType: doc.type,
    documentId: id,
    clientId: doc.clientId,
    clientName: doc.client,
    documentLabel: label,
    amount: doc.amount ?? undefined,
    message: `Veuillez trouver ci-joint: ${label}.`,
    pdfData: {
      type: label.toUpperCase(),
      date: doc.date,
      lineItems: parseLineItems(doc.lineItems),
      amountHT: doc.amountHt ?? 0,
      amountTTC: doc.amountTtc ?? 0,
      service: doc.service ?? doc.content ?? undefined,
    },
  });

  await logActivity({ organizationId, userId, action: `${doc.type}.sent`, entityType: doc.type, entityId: id });
  return doc;
}
