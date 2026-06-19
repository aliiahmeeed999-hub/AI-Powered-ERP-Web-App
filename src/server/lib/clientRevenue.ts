import { prisma } from "./prisma.js";

export async function computeClientRevenue(
  organizationId: string,
  clientId: string,
): Promise<number> {
  const [invoiceSum, quoteSum] = await Promise.all([
    prisma.invoice.aggregate({
      where: { organizationId, clientId },
      _sum: { total: true },
    }),
    prisma.quote.aggregate({
      where: { organizationId, clientId },
      _sum: { amountTtc: true },
    }),
  ]);

  const invoiceTotal = invoiceSum._sum.total ?? 0;
  if (invoiceTotal > 0) return invoiceTotal;
  return quoteSum._sum.amountTtc ?? 0;
}

export async function refreshClientRevenue(organizationId: string, clientId: string) {
  const revenue = await computeClientRevenue(organizationId, clientId);
  await prisma.client.update({
    where: { id: clientId },
    data: { revenue },
  });
  return revenue;
}

export async function getTopClientsByDocumentRevenue(organizationId: string, limit = 5) {
  const invoiceRows = await prisma.$queryRaw<Array<{ name: string; revenue: number }>>`
    SELECT COALESCE(c.company, i.client) as name,
           COALESCE(SUM(i.total), 0)::float as revenue
    FROM invoices i
    LEFT JOIN clients c ON c.id = i.client_id
    WHERE i.organization_id = ${organizationId}
    GROUP BY COALESCE(c.company, i.client)
    HAVING COALESCE(SUM(i.total), 0) > 0
    ORDER BY revenue DESC
    LIMIT ${limit}
  `;

  if (invoiceRows.length > 0) {
    return invoiceRows.map((row) => ({ name: row.name, revenue: row.revenue ?? 0 }));
  }

  const quoteRows = await prisma.$queryRaw<Array<{ name: string; revenue: number }>>`
    SELECT COALESCE(c.company, q.client) as name,
           COALESCE(SUM(q.amount_ttc), 0)::float as revenue
    FROM quotes q
    LEFT JOIN clients c ON c.id = q.client_id
    WHERE q.organization_id = ${organizationId}
    GROUP BY COALESCE(c.company, q.client)
    HAVING COALESCE(SUM(q.amount_ttc), 0) > 0
    ORDER BY revenue DESC
    LIMIT ${limit}
  `;

  return quoteRows.map((row) => ({ name: row.name, revenue: row.revenue ?? 0 }));
}

export async function buildClientRevenueMap(organizationId: string) {
  const [invoiceGroups, quoteGroups] = await Promise.all([
    prisma.invoice.groupBy({
      by: ["clientId"],
      where: { organizationId },
      _sum: { total: true },
    }),
    prisma.quote.groupBy({
      by: ["clientId"],
      where: { organizationId },
      _sum: { amountTtc: true },
    }),
  ]);

  const map = new Map<string, number>();

  for (const row of invoiceGroups) {
    if (row.clientId) {
      map.set(row.clientId, row._sum.total ?? 0);
    }
  }

  for (const row of quoteGroups) {
    if (!row.clientId) continue;
    if ((map.get(row.clientId) ?? 0) <= 0) {
      map.set(row.clientId, row._sum.amountTtc ?? 0);
    }
  }

  return map;
}
