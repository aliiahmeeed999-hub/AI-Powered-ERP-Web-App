import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Prisma } from "@prisma/client";
import { prisma } from "../prisma.js";

type DbClient = Prisma.TransactionClient | typeof prisma;

const currentDir = dirname(fileURLToPath(import.meta.url));
const defaultFixturePath = resolve(currentDir, "../../../../server/data/db.json");

/** First devis number issued when no prior devis exists (→ DEVIS 0225-YY). */
export const DEV_SEQUENCE_START = 225;

export function parseQuoteSequenceFromId(id: string): number | null {
  const modern = id.match(/^DEVIS\s+(\d+)-\d{2}$/i);
  if (modern) return Number.parseInt(modern[1], 10);

  const legacy = id.match(/^DEV-\d{4}-(\d+)$/i);
  if (legacy) return Number.parseInt(legacy[1], 10);

  return null;
}

export function resolveNextDevisSequence(counterValue: number | null, maxExistingSequence: number): number {
  const base = Math.max(counterValue ?? 0, maxExistingSequence);
  const next = base + 1;
  return next < DEV_SEQUENCE_START ? DEV_SEQUENCE_START : next;
}

function formatDocumentId(prefix: string, value: number, yearShort: string): string {
  const padded = String(value).padStart(4, "0");

  if (prefix === "DEV") return `DEVIS ${padded}-${yearShort}`;
  if (prefix === "FAC") return `FA ${padded}-${yearShort}`;
  if (prefix === "BL") return `BL ${padded}-${yearShort}`;
  if (prefix === "BC") return `BC ${padded}-${yearShort}`;
  if (prefix === "PO") return `PO ${padded}-${yearShort}`;
  if (prefix === "CTR") return `CTR ${padded}-${yearShort}`;
  if (prefix === "RPT") return `RPT ${padded}-${yearShort}`;

  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(value).padStart(3, "0")}`;
}

async function getLegacyFixtureSequenceNumbers(): Promise<number[]> {
  const fixturePath = process.env.DOCUMENTS_FIXTURE_PATH ?? defaultFixturePath;

  try {
    const content = await readFile(fixturePath, "utf8");
    const data = JSON.parse(content) as { quotes?: Array<{ id?: string }> };
    const ids = data.quotes?.map((quote) => quote.id).filter((id): id is string => typeof id === "string") ?? [];

    return ids
      .map((id) => parseQuoteSequenceFromId(id))
      .filter((sequence): sequence is number => sequence != null);
  } catch {
    return [];
  }
}

async function getMaxQuoteSequenceNumber(organizationId: string, db: DbClient): Promise<number> {
  const quotes = await db.quote.findMany({
    where: { organizationId },
    select: { id: true },
  });

  const sequences = [
    ...quotes.map(({ id }) => parseQuoteSequenceFromId(id)).filter((sequence): sequence is number => sequence != null),
    ...(await getLegacyFixtureSequenceNumbers()),
  ];

  let max = 0;
  for (const sequence of sequences) {
    if (sequence > max) {
      max = sequence;
    }
  }
  return max;
}

export async function nextDocumentNumber(
  organizationId: string,
  prefix: string,
  db: DbClient = prisma,
): Promise<string> {
  const yearShort = String(new Date().getFullYear()).slice(-2);

  const existing = await db.documentCounter.findUnique({
    where: { organizationId_prefix: { organizationId, prefix } },
  });

  let value: number;
  if (prefix === "DEV") {
    const maxExisting = await getMaxQuoteSequenceNumber(organizationId, db);
    value = resolveNextDevisSequence(existing?.value ?? null, maxExisting);
  } else {
    value = (existing?.value ?? 0) + 1;
  }

  await db.documentCounter.upsert({
    where: { organizationId_prefix: { organizationId, prefix } },
    update: { value },
    create: { organizationId, prefix, value },
  });

  return formatDocumentId(prefix, value, yearShort);
}
