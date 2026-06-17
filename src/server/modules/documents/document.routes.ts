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
import { createDocumentSchema } from "./document.dto.js";

const searchSchema = z.object({ search: z.string().optional() });

const updateQuoteStatusSchema = z.object({
  status: z.string().min(1, "Statut requis"),
});

const router = Router();

router.use(authenticate);

router.get(
  "/stats",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await documentService.getDocumentStats(orgId));
  }),
);

router.post(
  "/quotes",
  authorize(PERMISSIONS.DOCUMENTS_WRITE),
  validateBody(createDocumentSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const quote = await documentService.createQuote(orgId, req.body);
    res.status(201).json(quote);
  }),
);

router.post(
  "/orders",
  authorize(PERMISSIONS.DOCUMENTS_WRITE),
  validateBody(createDocumentSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const order = await documentService.createOrder(orgId, req.body);
    res.status(201).json(order);
  }),
);

router.post(
  "/delivery-notes",
  authorize(PERMISSIONS.DOCUMENTS_WRITE),
  validateBody(createDocumentSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const note = await documentService.createDeliveryNote(orgId, req.body);
    res.status(201).json(note);
  }),
);

router.post(
  "/invoices",
  authorize(PERMISSIONS.DOCUMENTS_WRITE),
  validateBody(createDocumentSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const invoice = await documentService.createInvoice(orgId, req.body);
    res.status(201).json(invoice);
  }),
);

router.get(
  "/quotes",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  validateQuery(searchSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { search } = req.query as { search?: string };
    res.json(await documentService.listQuotes(orgId, search));
  }),
);

router.get(
  "/quotes/:id",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const quote = await documentService.getQuote(orgId, String(req.params.id));
    if (!quote) throw new NotFoundError("Devis introuvable");
    res.json(quote);
  }),
);

router.patch(
  "/quotes/:id",
  authorize(PERMISSIONS.DOCUMENTS_WRITE),
  validateBody(updateQuoteStatusSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const quote = await documentService.updateQuoteStatus(orgId, String(req.params.id), req.body.status);
    if (!quote) throw new NotFoundError("Devis introuvable");
    res.json(quote);
  }),
);

router.post(
  "/quotes/:id/send",
  authorize(PERMISSIONS.DOCUMENTS_SEND),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const quote = await documentService.updateQuoteStatus(orgId, String(req.params.id), "Envoyé");
    if (!quote) throw new NotFoundError("Devis introuvable");
    res.json(quote);
  }),
);

router.post(
  "/quotes/:id/convert",
  authorize(PERMISSIONS.DOCUMENTS_WRITE),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const order = await documentService.convertQuoteToOrder(orgId, String(req.params.id));
    res.status(201).json(order);
  }),
);

router.get(
  "/orders",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  validateQuery(searchSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { search } = req.query as { search?: string };
    res.json(await documentService.listOrders(orgId, search));
  }),
);

router.get(
  "/orders/:id",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const order = await documentService.getOrder(orgId, String(req.params.id));
    if (!order) throw new NotFoundError("Commande introuvable");
    res.json(order);
  }),
);

router.post(
  "/orders/:id/ship",
  authorize(PERMISSIONS.DOCUMENTS_WRITE),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await documentService.shipOrder(orgId, String(req.params.id)));
  }),
);

router.get(
  "/delivery-notes",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  validateQuery(searchSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { search } = req.query as { search?: string };
    res.json(await documentService.listDeliveryNotes(orgId, search));
  }),
);

router.get(
  "/delivery-notes/:id",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const note = await documentService.getDeliveryNote(orgId, String(req.params.id));
    if (!note) throw new NotFoundError("Bon de livraison introuvable");
    res.json(note);
  }),
);

router.get(
  "/invoices",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  validateQuery(searchSchema),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const { search } = req.query as { search?: string };
    res.json(await documentService.listInvoices(orgId, search));
  }),
);

router.get(
  "/invoices/:id",
  authorize(PERMISSIONS.DOCUMENTS_READ),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    const invoice = await documentService.getInvoice(orgId, String(req.params.id));
    if (!invoice) throw new NotFoundError("Facture introuvable");
    res.json(invoice);
  }),
);

router.post(
  "/invoices/:id/remind",
  authorize(PERMISSIONS.DOCUMENTS_SEND),
  asyncHandler(async (req, res) => {
    const orgId = requireOrganizationId(req.user!.organizationId);
    res.json(await documentService.remindInvoice(orgId, String(req.params.id), req.user!.id));
  }),
);

export default router;
