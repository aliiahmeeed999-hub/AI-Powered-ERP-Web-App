import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma.js";

type DbClient = Prisma.TransactionClient | typeof prisma;

export async function nextDocumentNumber(
  organizationId: string,
  prefix: string,
  db: DbClient = prisma,
): Promise<string> {
  const year = new Date().getFullYear();

  const yearShort = String(year).slice(-2);

  const existing = await db.documentCounter.findUnique({
    where: { organizationId_prefix: { organizationId, prefix } },
  });

  const value = (existing?.value ?? 0) + 1;

  await db.documentCounter.upsert({
    where: { organizationId_prefix: { organizationId, prefix } },
    update: { value },
    create: { organizationId, prefix, value },
  });

  const padded = String(value).padStart(4, "0");

  if (prefix === "DEV") return `DEVIS ${padded}-${yearShort}`;
  if (prefix === "FAC") return `FA ${padded}-${yearShort}`;
  if (prefix === "BL") return `BL ${padded}-${yearShort}`;
  if (prefix === "BC") return `BC ${padded}-${yearShort}`;
  if (prefix === "PO") return `PO ${padded}-${yearShort}`;
  if (prefix === "CTR") return `CTR ${padded}-${yearShort}`;
  if (prefix === "RPT") return `RPT ${padded}-${yearShort}`;

  return `${prefix}-${year}-${String(value).padStart(3, "0")}`;
}
