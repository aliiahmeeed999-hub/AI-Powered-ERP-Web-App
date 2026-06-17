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

    const monthlyRevenue = db
      .prepare(
        `SELECT strftime('%Y-%m', created_at) as month, SUM(total) as revenue
         FROM invoices GROUP BY month ORDER BY month DESC LIMIT 6`,
      )
      .all()
      .reverse();

    const documentVolume = {
      devis: docStats.quotes.total,
      factures: docStats.invoices.total,
      commandes: docStats.orders.total,
      livraisons: docStats.deliveries.total,
    };

    const topServices = db
      .prepare(
        `SELECT service as name, COUNT(*) as count, SUM(amount_ttc) as revenue
         FROM quotes WHERE service IS NOT NULL GROUP BY service ORDER BY revenue DESC LIMIT 5`,
      )
      .all()
      .map((s) => ({
        name: s.name,
        revenue: s.revenue ?? 0,
        count: s.count,
      }));

    res.json({
      kpis: {
        monthlyRevenue: docStats.invoices.paidAmount,
        revenueGrowth: docStats.invoices.total > 0
          ? Math.round((docStats.invoices.paidAmount / docStats.invoices.total) * 100)
          : 0,
        activeClients: db.prepare("SELECT COUNT(*) as c FROM clients WHERE status = 'Actif'").get().c,
        clientGrowth: db.prepare("SELECT COUNT(*) as c FROM clients WHERE status = 'Actif'").get().c,
        conversionRate: docStats.quotes.acceptanceRate,
        aiAccuracy: aiStats.averageConfidence,
        processingTime: aiStats.averageProcessingTimeMs
          ? `${(aiStats.averageProcessingTimeMs / 1000).toFixed(1)}s`
          : "—",
      },
      monthlyRevenue,
      documentVolume,
      aiStats,
      topServices,
      customerGrowth: db
        .prepare("SELECT strftime('%Y-%m', created_at) as month, COUNT(*) as count FROM clients GROUP BY month ORDER BY month")
        .all(),
      heatmap: db
        .prepare(
          `SELECT CAST(strftime('%w', created_at) AS INTEGER) as day,
                  CAST(strftime('%H', created_at) AS INTEGER) as hour,
                  COUNT(*) as value
           FROM ai_sessions GROUP BY day, hour`,
        )
        .all(),
    });
  }),
);

export default router;
