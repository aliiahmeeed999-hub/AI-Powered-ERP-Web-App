import { prisma } from "../../lib/prisma.js";
import { getDocumentStats } from "../documents/document.service.js";
import { getAIHistoryStats } from "../ai/ai.service.js";

export async function getDashboard(organizationId: string) {
  const [docStats, aiStats, clientCount, recentQuotes, recentInvoices, recentDeliveries, topClients] =
    await Promise.all([
      getDocumentStats(organizationId),
      getAIHistoryStats(organizationId),
      prisma.client.count({ where: { organizationId } }),
      prisma.quote.findMany({
        where: { organizationId },
        select: { id: true, client: true, amount: true, amountTtc: true, createdAt: true, aiGenerated: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.invoice.findMany({
        where: { organizationId },
        select: { id: true, client: true, amount: true, total: true, createdAt: true, aiGenerated: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.deliveryNote.findMany({
        where: { organizationId },
        select: { id: true, client: true, createdAt: true, aiGenerated: true },
        orderBy: { createdAt: "desc" },
        take: 8,
      }),
      prisma.client.findMany({
        where: { organizationId },
        select: { company: true, revenue: true },
        orderBy: { revenue: "desc" },
        take: 5,
      }),
    ]);

  const recentActivity = [
    ...recentQuotes.map((q) => ({
      id: q.id,
      type: "quote" as const,
      typeLabel: "Devis",
      client: q.client,
      amount: q.amount,
      date: q.createdAt.toISOString(),
      aiGenerated: q.aiGenerated,
      href: "/quotes",
    })),
    ...recentInvoices.map((i) => ({
      id: i.id,
      type: "invoice" as const,
      typeLabel: "Facture",
      client: i.client,
      amount: i.amount,
      date: i.createdAt.toISOString(),
      aiGenerated: i.aiGenerated,
      href: "/invoices",
    })),
    ...recentDeliveries.map((d) => ({
      id: d.id,
      type: "delivery" as const,
      typeLabel: "Bon de livraison",
      client: d.client,
      amount: null as string | null,
      date: d.createdAt.toISOString(),
      aiGenerated: d.aiGenerated,
      href: "/delivery-notes",
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 10);

  return {
    summary: {
      clients: clientCount,
      quotes: {
        count: docStats.quotes.total,
        totalAmount: docStats.quotes.totalAmount,
      },
      deliveries: {
        count: docStats.deliveries.total,
      },
      invoices: {
        count: docStats.invoices.total,
        totalAmount: docStats.invoices.totalAmount,
      },
    },
    documentBreakdown: [
      { name: "Devis", value: docStats.quotes.total, color: "#6366F1" },
      { name: "Bons de livraison", value: docStats.deliveries.total, color: "#F59E0B" },
      { name: "Factures", value: docStats.invoices.total, color: "#3B82F6" },
    ],
    topClients: topClients.map((c) => ({ name: c.company, revenue: c.revenue })),
    invoiceChart: recentInvoices
      .slice()
      .reverse()
      .map((inv) => ({
        id: inv.id,
        client: inv.client,
        amount: inv.total,
      })),
    recentActivity,
    ai: {
      sessions: aiStats.totalSessions,
      documentsGenerated: aiStats.totalDocuments,
    },
  };
}
