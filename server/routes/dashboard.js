import { Router } from "express";
import { db } from "../db/database.js";
import { getAIHistoryStats } from "../services/aiSessions.js";
import { getDocumentStats } from "../services/documents.js";
import { asyncHandler } from "../middleware/errorHandler.js";

const router = Router();

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const docStats = getDocumentStats();
    const aiStats = getAIHistoryStats();
    const clients = db.prepare("SELECT COUNT(*) as c FROM clients").get().c;
    const products = db.prepare("SELECT COUNT(*) as c FROM products").get().c;

    const totalRevenue = docStats.invoices.paidAmount;
    const totalExpenses = Math.round(docStats.invoices.totalAmount * 0.15);
    const totalProfit = totalRevenue - totalExpenses;

    res.json({
      kpis: {
        totalBalance: totalRevenue,
        totalProfit,
        totalExpenses,
        totalClients: clients,
        totalProducts: products,
        aiSuccessRate: aiStats.successRate,
        documentsGenerated: aiStats.totalDocuments,
      },
      documentStats: docStats,
      aiStats,
      recentDocuments: {
        quotes: db.prepare("SELECT id, client, amount, status FROM quotes ORDER BY created_at DESC LIMIT 5").all(),
        invoices: db.prepare("SELECT id, client, amount, status FROM invoices ORDER BY created_at DESC LIMIT 5").all(),
      },
      topClients: db
        .prepare("SELECT company, revenue FROM clients ORDER BY revenue DESC LIMIT 5")
        .all()
        .map((c) => ({ name: c.company, value: c.revenue })),
      topProducts: db
        .prepare("SELECT name, category, price FROM products ORDER BY price DESC LIMIT 6")
        .all(),
    });
  }),
);

export default router;
