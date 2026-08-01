import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/authenticate.js";
import { authorize } from "../../middleware/authorize.js";
import { asyncHandler } from "../../middleware/errorHandler.js";
import { validateBody, validateQuery } from "../../middleware/validate.js";
import { requireOrganizationId } from "../../lib/orgContext.js";
import { NotFoundError } from "../../lib/errors.js";
import { PERMISSIONS } from "../rbac/permissions.js";
import * as documentService from "./document.service.js";
import * as businessDocumentService from "./businessDocument.service.js";
import {
  createDocumentSchema,
  updateLineItemsSchema,
  updateStatusSchema,
  updateOrderSchema,
  updateDeliveryNoteSchema,
  updateQuoteSchema,
  updateInvoiceSchema,
  createBusinessDocumentSchema,
} from "./document.dto.js";

const searchSchema = z.object({ search: z.string().optional() });
const businessTypeSchema = z.object({ type: z.enum(["purchase_order", "contract", "report"]) });

const router = Router();
router.use(authenticate);

router.get("/stats", authorize(PERMISSIONS.DOCUMENTS_READ), asyncHandler(async (req, res) => {
  const orgId = requireOrganizationId(req.user!.organizationId);
  res.json(await documentService.getDocumentStats(orgId));
}));

// --- Quotes ---
router.post("/quotes", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(createDocumentSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await documentService.createQuote(requireOrganizationId(req.user!.organizationId), req.body));
}));

router.get("/quotes", authorize(PERMISSIONS.DOCUMENTS_READ), validateQuery(searchSchema), asyncHandler(async (req, res) => {
  const orgId = requireOrganizationId(req.user!.organizationId);
  res.json(await documentService.listQuotes(orgId, (req.query as { search?: string }).search));
}));

router.get("/quotes/:id", authorize(PERMISSIONS.DOCUMENTS_READ), asyncHandler(async (req, res) => {
  const quote = await documentService.getQuote(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!quote) throw new NotFoundError("Devis introuvable");
  res.json(quote);
}));

router.patch("/quotes/:id/line-items", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(updateLineItemsSchema), asyncHandler(async (req, res) => {
  const orgId = requireOrganizationId(req.user!.organizationId);
  const quote = await documentService.updateQuoteLineItems(orgId, String(req.params.id), req.body);
  if (!quote) throw new NotFoundError("Devis introuvable");
  res.json(quote);
}));

router.patch("/quotes/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(updateQuoteSchema), asyncHandler(async (req, res) => {
  const quote = await documentService.updateQuote(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.body);
  if (!quote) throw new NotFoundError("Devis introuvable");
  res.json(quote);
}));

router.delete("/quotes/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), asyncHandler(async (req, res) => {
  const ok = await documentService.deleteQuote(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!ok) throw new NotFoundError("Devis introuvable");
  res.status(204).send();
}));

router.post("/quotes/:id/convert", authorize(PERMISSIONS.DOCUMENTS_WRITE), asyncHandler(async (req, res) => {
  const orgId = requireOrganizationId(req.user!.organizationId);
  const target = (req.body?.target as string) ?? "order";
  if (target === "invoice") {
    res.status(201).json(await documentService.convertQuoteToInvoice(orgId, String(req.params.id), req.user!.id));
  } else if (target === "delivery_note") {
    res.status(201).json(await documentService.convertQuoteToDeliveryNote(orgId, String(req.params.id), req.user!.id));
  } else {
    res.status(201).json(await documentService.convertQuoteToOrder(orgId, String(req.params.id), req.user!.id));
  }
}));

// --- Orders ---
router.post("/orders", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(createDocumentSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await documentService.createOrder(requireOrganizationId(req.user!.organizationId), req.body));
}));

router.get("/orders", authorize(PERMISSIONS.DOCUMENTS_READ), validateQuery(searchSchema), asyncHandler(async (req, res) => {
  const orgId = requireOrganizationId(req.user!.organizationId);
  res.json(await documentService.listOrders(orgId, (req.query as { search?: string }).search));
}));

router.get("/orders/:id", authorize(PERMISSIONS.DOCUMENTS_READ), asyncHandler(async (req, res) => {
  const order = await documentService.getOrder(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!order) throw new NotFoundError("Commande introuvable");
  res.json(order);
}));

router.patch("/orders/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(updateOrderSchema), asyncHandler(async (req, res) => {
  const order = await documentService.updateOrder(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.body);
  if (!order) throw new NotFoundError("Commande introuvable");
  res.json(order);
}));

router.patch("/orders/:id/line-items", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(updateLineItemsSchema), asyncHandler(async (req, res) => {
  const order = await documentService.updateOrderLineItems(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.body);
  if (!order) throw new NotFoundError("Commande introuvable");
  res.json(order);
}));

router.delete("/orders/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), asyncHandler(async (req, res) => {
  const ok = await documentService.deleteOrder(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!ok) throw new NotFoundError("Commande introuvable");
  res.status(204).send();
}));

router.post("/orders/:id/ship", authorize(PERMISSIONS.DOCUMENTS_WRITE), asyncHandler(async (req, res) => {
  res.json(await documentService.shipOrder(requireOrganizationId(req.user!.organizationId), String(req.params.id)));
}));

// --- Delivery notes ---
router.post("/delivery-notes", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(createDocumentSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await documentService.createDeliveryNote(requireOrganizationId(req.user!.organizationId), req.body));
}));

router.get("/delivery-notes", authorize(PERMISSIONS.DOCUMENTS_READ), validateQuery(searchSchema), asyncHandler(async (req, res) => {
  res.json(await documentService.listDeliveryNotes(requireOrganizationId(req.user!.organizationId), (req.query as { search?: string }).search));
}));

router.get("/delivery-notes/:id", authorize(PERMISSIONS.DOCUMENTS_READ), asyncHandler(async (req, res) => {
  const note = await documentService.getDeliveryNote(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!note) throw new NotFoundError("Bon de livraison introuvable");
  res.json(note);
}));

router.patch("/delivery-notes/:id/line-items", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(updateLineItemsSchema), asyncHandler(async (req, res) => {
  const note = await documentService.updateDeliveryNoteLineItems(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.body);
  if (!note) throw new NotFoundError("Bon de livraison introuvable");
  res.json(note);
}));

router.patch("/delivery-notes/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(updateDeliveryNoteSchema), asyncHandler(async (req, res) => {
  const note = await documentService.updateDeliveryNote(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.body);
  if (!note) throw new NotFoundError("Bon de livraison introuvable");
  res.json(note);
}));

router.delete("/delivery-notes/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), asyncHandler(async (req, res) => {
  const ok = await documentService.deleteDeliveryNote(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!ok) throw new NotFoundError("Bon de livraison introuvable");
  res.status(204).send();
}));

// --- Invoices ---
router.post("/invoices", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(createDocumentSchema), asyncHandler(async (req, res) => {
  res.status(201).json(await documentService.createInvoice(requireOrganizationId(req.user!.organizationId), req.body));
}));

router.get("/invoices", authorize(PERMISSIONS.DOCUMENTS_READ), validateQuery(searchSchema), asyncHandler(async (req, res) => {
  res.json(await documentService.listInvoices(requireOrganizationId(req.user!.organizationId), (req.query as { search?: string }).search));
}));

router.get("/invoices/:id", authorize(PERMISSIONS.DOCUMENTS_READ), asyncHandler(async (req, res) => {
  const invoice = await documentService.getInvoice(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!invoice) throw new NotFoundError("Facture introuvable");
  res.json(invoice);
}));

router.patch("/invoices/:id/line-items", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(updateLineItemsSchema), asyncHandler(async (req, res) => {
  const invoice = await documentService.updateInvoiceLineItems(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.body);
  if (!invoice) throw new NotFoundError("Facture introuvable");
  res.json(invoice);
}));

router.patch("/invoices/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(updateInvoiceSchema), asyncHandler(async (req, res) => {
  const invoice = await documentService.updateInvoice(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.body);
  if (!invoice) throw new NotFoundError("Facture introuvable");
  res.json(invoice);
}));

router.delete("/invoices/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), asyncHandler(async (req, res) => {
  const ok = await documentService.deleteInvoice(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!ok) throw new NotFoundError("Facture introuvable");
  res.status(204).send();
}));

router.post("/invoices/:id/remind", authorize(PERMISSIONS.DOCUMENTS_SEND), asyncHandler(async (req, res) => {
  res.json(await documentService.remindInvoice(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.user!.id));
}));

// --- Business documents (PO, contracts, reports) ---
router.get("/business/:type", authorize(PERMISSIONS.DOCUMENTS_READ), validateQuery(searchSchema), asyncHandler(async (req, res) => {
  const { type } = businessTypeSchema.parse(req.params);
  const orgId = requireOrganizationId(req.user!.organizationId);
  res.json(await businessDocumentService.listBusinessDocuments(orgId, type, (req.query as { search?: string }).search));
}));

router.post("/business/:type", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(createBusinessDocumentSchema), asyncHandler(async (req, res) => {
  const { type } = businessTypeSchema.parse(req.params);
  res.status(201).json(await businessDocumentService.createBusinessDocument(requireOrganizationId(req.user!.organizationId), type, req.body));
}));

router.get("/business/:type/:id", authorize(PERMISSIONS.DOCUMENTS_READ), asyncHandler(async (req, res) => {
  const doc = await businessDocumentService.getBusinessDocument(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!doc) throw new NotFoundError("Document introuvable");
  res.json(doc);
}));

router.patch("/business/:type/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), validateBody(createBusinessDocumentSchema.partial().extend({ status: z.string().optional() })), asyncHandler(async (req, res) => {
  const doc = await businessDocumentService.updateBusinessDocument(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.body);
  if (!doc) throw new NotFoundError("Document introuvable");
  res.json(doc);
}));

router.delete("/business/:type/:id", authorize(PERMISSIONS.DOCUMENTS_WRITE), asyncHandler(async (req, res) => {
  const ok = await businessDocumentService.deleteBusinessDocument(requireOrganizationId(req.user!.organizationId), String(req.params.id));
  if (!ok) throw new NotFoundError("Document introuvable");
  res.status(204).send();
}));

router.post("/business/:type/:id/send", authorize(PERMISSIONS.DOCUMENTS_SEND), asyncHandler(async (req, res) => {
  const { sendBusinessDocumentByEmail } = await import("./document.email.service.js");
  res.json(await sendBusinessDocumentByEmail(requireOrganizationId(req.user!.organizationId), String(req.params.id), req.user!.id));
}));

export default router;
