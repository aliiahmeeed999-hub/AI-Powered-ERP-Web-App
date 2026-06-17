import { Router } from "express";
import { db } from "../db/database.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const q = req.query.q?.trim();
    if (!q || q.length < 2) {
      return res.json({ results: [] });
    }

    const pattern = `%${q}%`;
    const results = [];

    const clients = db
      .prepare("SELECT id, company as title, 'client' as type FROM clients WHERE company LIKE ? OR name LIKE ? LIMIT 5")
      .all(pattern, pattern);
    results.push(...clients.map((c) => ({ ...c, href: "/clients" })));

    const quotes = db
      .prepare("SELECT id as title, client, 'quote' as type FROM quotes WHERE id LIKE ? OR client LIKE ? LIMIT 5")
      .all(pattern, pattern);
    results.push(...quotes.map((q) => ({ id: q.title, title: q.title, subtitle: q.client, type: q.type, href: "/quotes" })));

    const orders = db
      .prepare("SELECT id as title, client, 'order' as type FROM orders WHERE id LIKE ? OR client LIKE ? LIMIT 5")
      .all(pattern, pattern);
    results.push(...orders.map((o) => ({ id: o.title, title: o.title, subtitle: o.client, type: o.type, href: "/orders" })));

    const invoices = db
      .prepare("SELECT id as title, client, 'invoice' as type FROM invoices WHERE id LIKE ? OR client LIKE ? LIMIT 5")
      .all(pattern, pattern);
    results.push(...invoices.map((i) => ({ id: i.title, title: i.title, subtitle: i.client, type: i.type, href: "/invoices" })));

    res.json({ results: results.slice(0, 15) });
  }),
);

export default router;
