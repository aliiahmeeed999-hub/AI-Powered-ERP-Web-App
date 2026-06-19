import { prisma } from "../../lib/prisma.js";
import { getDocumentStats } from "../documents/document.service.js";
import { getAIHistoryStats } from "../ai/ai.service.js";

export async function getAnalytics(organizationId: string) {
  const [docStats, aiStats, activeClients, monthlyRevenueRaw, topServicesRaw, customerGrowthRaw, heatmapRaw] =
    await Promise.all([
      getDocumentStats(organizationId),
      getAIHistoryStats(organizationId),
      prisma.client.count({ where: { organizationId, status: "Actif" } }),
      prisma.$queryRaw<Array<{ month: string; revenue: number }>>`
        SELECT to_char(created_at, 'YYYY-MM') as month,
               COALESCE(SUM(total), 0)::float as revenue
        FROM invoices
        WHERE organization_id = ${organizationId}
        GROUP BY month
        ORDER BY month DESC
        LIMIT 6
      `,
      prisma.$queryRaw<Array<{ name: string; count: bigint; revenue: number }>>`
        SELECT service as name,
               COUNT(*)::bigint as count,
               COALESCE(SUM(amount_ttc), 0)::float as revenue
        FROM quotes
        WHERE organization_id = ${organizationId} AND service IS NOT NULL
        GROUP BY service
        ORDER BY revenue DESC
        LIMIT 5
      `,
      prisma.$queryRaw<Array<{ month: string; count: bigint }>>`
        SELECT to_char(created_at, 'YYYY-MM') as month,
               COUNT(*)::bigint as count
        FROM clients
        WHERE organization_id = ${organizationId}
        GROUP BY month
        ORDER BY month
      `,
      prisma.$queryRaw<Array<{ day: number; hour: number; value: bigint }>>`
        SELECT EXTRACT(DOW FROM created_at)::int as day,
               EXTRACT(HOUR FROM created_at)::int as hour,
               COUNT(*)::bigint as value
        FROM ai_sessions
        WHERE organization_id = ${organizationId}
        GROUP BY day, hour
      `,
    ]);

  const monthlyRevenue = monthlyRevenueRaw.reverse();
  const topServices = topServicesRaw.map((s) => ({
    name: s.name,
    revenue: s.revenue ?? 0,
    count: Number(s.count),
  }));

  const documentVolume = {
    devis: docStats.quotes.total,
    factures: docStats.invoices.total,
    livraisons: docStats.deliveries.total,
  };

  return {
    kpis: {
      monthlyRevenue: docStats.invoices.paidAmount,
      revenueGrowth:
        docStats.invoices.total > 0
          ? Math.round((docStats.invoices.paidAmount / docStats.invoices.total) * 100)
          : 0,
      activeClients,
      clientGrowth: customerGrowthRaw.reduce((sum, row) => sum + Number(row.count), 0),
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
    customerGrowth: customerGrowthRaw.map((r) => ({
      month: r.month,
      count: Number(r.count),
    })),
    heatmap: heatmapRaw.map((r) => ({
      day: r.day,
      hour: r.hour,
      value: Number(r.value),
    })),
  };
}
