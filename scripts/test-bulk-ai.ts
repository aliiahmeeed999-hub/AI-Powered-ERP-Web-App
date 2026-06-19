import "dotenv/config";
import { extractBusinessDataLocally } from "../src/server/lib/ai/localExtractor.js";

const BULK_PROMPT = `Génère des documents commerciaux (devis, bons de livraison et factures) pour les clients suivants. Utilise ces données exactement :

Ali Benyoussef — installation climatisation — 1800 MAD HT
Sara El Amrani — maintenance climatisation — 1200 MAD HT
Youssef Kettani — installation split AC — 2500 MAD HT
Imane Zahraoui — réparation système HVAC — 2200 MAD HT
Omar El Fassi — installation clim centrale — 5000 MAD HT
Nadia Boulahrouz — entretien climatiseur — 1500 MAD HT
Hamza Rachidi — installation + maintenance AC — 3200 MAD HT

Pour chaque client, génère : un devis, un bon de livraison et une facture. Ajoute TVA 20%, calcule le TTC, et crée des numéros de documents uniques (DEV, BL, FAC). Assure la cohérence entre tous les documents.`;

const API = "http://localhost:3001/api";

async function request(path: string, options: RequestInit = {}, token?: string) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {
    /* keep text */
  }
  return { status: res.status, body };
}

async function main() {
  console.log("=== Local extraction ===");
  const local = extractBusinessDataLocally(BULK_PROMPT);
  console.log(
    JSON.stringify(
      {
        jobs: local.jobs.length,
        documentsToCreate: local.documentsToCreate,
        clients: local.jobs.map((j) => ({ client: j.client, amountHT: j.amountHT })),
      },
      null,
      2,
    ),
  );

  const login = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "admin@infojob.ma", password: "Admin123!" }),
  });
  if (login.status !== 200) {
    console.error("Login failed", login);
    process.exit(1);
  }
  const token = (login.body as { token?: string }).token!;

  console.log("\n=== API bulk generate ===");
  const generate = await request(
    "/ai/generate",
    {
      method: "POST",
      body: JSON.stringify({ prompt: BULK_PROMPT, sourceType: "text" }),
    },
    token,
  );

  const body = generate.body as {
    totalDocuments?: number;
    clientCount?: number;
    documentBatches?: { client: string; documentsGenerated?: string[]; documents: Record<string, { id?: string }> }[];
    session?: { documentsGenerated?: string[]; status?: string };
    provider?: string;
    fallbackReason?: string;
  };

  console.log("HTTP", generate.status);
  console.log(
    JSON.stringify(
      {
        provider: body.provider,
        fallbackReason: body.fallbackReason ?? null,
        clientCount: body.clientCount,
        totalDocuments: body.totalDocuments,
        status: body.session?.status,
        batches: body.documentBatches?.map((b) => ({
          client: b.client,
          quote: b.documents.quote?.id,
          bl: b.documents.deliveryNote?.id,
          fac: b.documents.invoice?.id,
        })),
      },
      null,
      2,
    ),
  );

  const ok =
    generate.status === 200 &&
    body.clientCount === 7 &&
    body.totalDocuments === 21 &&
    (body.documentBatches?.length ?? 0) === 7;

  console.log("\n=== RESULT ===");
  console.log(ok ? "PASS: 7 clients × 3 documents = 21" : "FAIL: See details above");
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
