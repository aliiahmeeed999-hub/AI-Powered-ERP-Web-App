import { Router } from "express";
import {
  convertQuoteToOrder,
  createDeliveryNote,
  createInvoice,
  createOrder,
  createQuote,
  getDeliveryNote,
  getDocumentStats,
  getInvoice,
  getOrder,
  getQuote,
  listDeliveryNotes,
  listInvoices,
  listOrders,
  listQuotes,
  remindInvoice,
  shipOrder,
  updateQuoteStatus,
} from "../services/documents.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

router.get("/stats", asyncHandler(async (_req, res) => {
  res.json(getDocumentStats());
}));

router.post("/quotes", asyncHandler(async (req, res) => {
  const { clientId, service, amountHT } = req.body;
  if (!clientId || !service?.trim() || amountHT == null) {
    return res.status(400).json({ error: "Client, service et montant HT requis" });
  }
  res.status(201).json(createQuote({ clientId, service: service.trim(), amountHT: Number(amountHT) }));
}));

router.post("/orders", asyncHandler(async (req, res) => {
  const { clientId, service, amountHT } = req.body;
  if (!clientId || !service?.trim() || amountHT == null) {
    return res.status(400).json({ error: "Client, service et montant HT requis" });
  }
  res.status(201).json(createOrder({ clientId, service: service.trim(), amountHT: Number(amountHT) }));
}));

router.post("/delivery-notes", asyncHandler(async (req, res) => {
  const { clientId, service, amountHT } = req.body;
  if (!clientId || !service?.trim()) {
    return res.status(400).json({ error: "Client et service requis" });
  }
  res.status(201).json(createDeliveryNote({ clientId, service: service.trim(), amountHT: Number(amountHT ?? 0) }));
}));

router.post("/invoices", asyncHandler(async (req, res) => {
  const { clientId, service, amountHT } = req.body;
  if (!clientId || !service?.trim() || amountHT == null) {
    return res.status(400).json({ error: "Client, service et montant HT requis" });
  }
  res.status(201).json(createInvoice({ clientId, service: service.trim(), amountHT: Number(amountHT) }));
}));

router.get("/quotes", asyncHandler(async (req, res) => {
  res.json(listQuotes(req.query.search));
}));

router.get("/quotes/:id", asyncHandler(async (req, res) => {
  const quote = getQuote(req.params.id);
  if (!quote) return res.status(404).json({ error: "Devis introuvable" });
  res.json(quote);
}));

router.patch("/quotes/:id", asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!status) return res.status(400).json({ error: "Statut requis" });
  const quote = updateQuoteStatus(req.params.id, status);
  if (!quote) return res.status(404).json({ error: "Devis introuvable" });
  res.json(quote);
}));

router.post("/quotes/:id/send", asyncHandler(async (req, res) => {
  const quote = updateQuoteStatus(req.params.id, "Envoyé");
  if (!quote) return res.status(404).json({ error: "Devis introuvable" });
  res.json(quote);
}));

router.post("/quotes/:id/convert", asyncHandler(async (req, res) => {
  const order = convertQuoteToOrder(req.params.id);
  res.status(201).json(order);
}));

router.get("/orders", asyncHandler(async (req, res) => {
  res.json(listOrders(req.query.search));
}));

router.get("/orders/:id", asyncHandler(async (req, res) => {
  const order = getOrder(req.params.id);
  if (!order) return res.status(404).json({ error: "Commande introuvable" });
  res.json(order);
}));

router.post("/orders/:id/ship", asyncHandler(async (req, res) => {
  const order = shipOrder(req.params.id);
  res.json(order);
}));

router.get("/delivery-notes", asyncHandler(async (req, res) => {
  res.json(listDeliveryNotes(req.query.search));
}));

router.get("/delivery-notes/:id", asyncHandler(async (req, res) => {
  const note = getDeliveryNote(req.params.id);
  if (!note) return res.status(404).json({ error: "Bon de livraison introuvable" });
  res.json(note);
}));

router.get("/invoices", asyncHandler(async (req, res) => {
  res.json(listInvoices(req.query.search));
}));

router.get("/invoices/:id", asyncHandler(async (req, res) => {
  const invoice = getInvoice(req.params.id);
  if (!invoice) return res.status(404).json({ error: "Facture introuvable" });
  res.json(invoice);
}));

router.post("/invoices/:id/remind", asyncHandler(async (req, res) => {
  const invoice = remindInvoice(req.params.id, req.user.id);
  res.json(invoice);
}));

export default router;
