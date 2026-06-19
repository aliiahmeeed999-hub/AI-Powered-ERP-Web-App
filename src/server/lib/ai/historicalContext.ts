import { prisma } from "../prisma.js";

export async function buildHistoricalPromptContext(organizationId: string): Promise<string> {
  const [products, clients, sessions] = await Promise.all([
    prisma.product.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { name: true, category: true, price: true, description: true },
    }),
    prisma.client.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 40,
      select: { company: true, city: true, address: true },
    }),
    prisma.aISession.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { prompt: true, extractedData: true },
    }),
  ]);

  if (products.length === 0 && clients.length === 0 && sessions.length === 0) {
    return "";
  }

  const lines: string[] = ["Contexte historique de l'entreprise (apprentissage automatique activé):"];

  if (clients.length > 0) {
    lines.push(
      "Clients connus:",
      ...clients.map((client) => {
        const location = client.address?.trim() || client.city?.trim();
        return `- ${client.company}${location ? ` (${location})` : ""}`;
      }),
    );
  }

  if (products.length > 0) {
    lines.push(
      "Produits / services du catalogue:",
      ...products.map((product) => {
        const price =
          product.price != null ? ` — ${product.price.toLocaleString("fr-FR")} MAD HT` : "";
        const category = product.category ? ` [${product.category}]` : "";
        return `- ${product.name}${category}${price}`;
      }),
    );
  }

  if (sessions.length > 0) {
    lines.push(
      "Exemples récents de demandes traitées:",
      ...sessions.slice(0, 8).map((session) => {
        const data = session.extractedData as { client?: string; service?: string } | null;
        const client = data?.client?.trim();
        const service = data?.service?.trim();
        const hint = client && service ? ` → ${client} / ${service}` : "";
        const snippet = session.prompt.trim().replace(/\s+/g, " ").slice(0, 120);
        return `- "${snippet}"${hint}`;
      }),
    );
  }

  return lines.join("\n");
}

export function augmentPromptWithHistory(prompt: string, context: string): string {
  if (!context.trim()) return prompt;
  return `${context}\n\nDemande actuelle:\n${prompt}`;
}
