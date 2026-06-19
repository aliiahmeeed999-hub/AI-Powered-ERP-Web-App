import { prisma } from "../../lib/prisma.js";

export interface SearchResult {
  id: string;
  title: string;
  subtitle?: string;
  type: string;
  href: string;
}

export async function search(organizationId: string, query: string): Promise<SearchResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const [clients, quotes, deliveryNotes, invoices] = await Promise.all([
    prisma.client.findMany({
      where: {
        organizationId,
        OR: [
          { company: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, company: true },
      take: 5,
    }),
    prisma.quote.findMany({
      where: {
        organizationId,
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { client: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, client: true },
      take: 5,
    }),
    prisma.deliveryNote.findMany({
      where: {
        organizationId,
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { client: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, client: true },
      take: 5,
    }),
    prisma.invoice.findMany({
      where: {
        organizationId,
        OR: [
          { id: { contains: q, mode: "insensitive" } },
          { client: { contains: q, mode: "insensitive" } },
        ],
      },
      select: { id: true, client: true },
      take: 5,
    }),
  ]);

  const results: SearchResult[] = [
    ...clients.map((c) => ({
      id: c.id,
      title: c.company,
      type: "client",
      href: "/clients",
    })),
    ...quotes.map((item) => ({
      id: item.id,
      title: item.id,
      subtitle: item.client,
      type: "quote",
      href: `/quotes?id=${encodeURIComponent(item.id)}`,
    })),
    ...deliveryNotes.map((item) => ({
      id: item.id,
      title: item.id,
      subtitle: item.client,
      type: "delivery_note",
      href: `/delivery-notes?id=${encodeURIComponent(item.id)}`,
    })),
    ...invoices.map((item) => ({
      id: item.id,
      title: item.id,
      subtitle: item.client,
      type: "invoice",
      href: `/invoices?id=${encodeURIComponent(item.id)}`,
    })),
  ];

  return results.slice(0, 15);
}
