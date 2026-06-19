import "dotenv/config";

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
  console.log("=== 1. API Health ===");
  const health = await request("/health");
  console.log(JSON.stringify(health.body, null, 2));

  console.log("\n=== 2. Login ===");
  const login = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "admin@infojob.ma", password: "Admin123!" }),
  });
  if (login.status !== 200) {
    console.error("Login failed", login);
    process.exit(1);
  }
  const token = (login.body as { token?: string }).token;
  if (!token) {
    console.error("No token in login response");
    process.exit(1);
  }
  console.log("Login OK");

  console.log("\n=== 3. AI Status (force refresh) ===");
  const status = await request("/ai/status?refresh=1", {}, token);
  console.log(JSON.stringify(status.body, null, 2));

  console.log("\n=== 4. AI Generate (extraction test) ===");
  const generate = await request(
    "/ai/generate",
    {
      method: "POST",
      body: JSON.stringify({
        prompt:
          "Devis et facture pour Societe Test Maroc, nettoyage bureaux 5000 MAD HT, client a Casablanca",
        sourceType: "text",
      }),
    },
    token,
  );
  console.log("HTTP", generate.status);
  const genBody = generate.body as {
    provider?: string;
    model?: string;
    fallbackReason?: string;
    session?: {
      confidence?: number;
      extractedData?: unknown;
      documentsGenerated?: string[];
    };
    documents?: unknown;
  };
  console.log(
    JSON.stringify(
      {
        provider: genBody.provider,
        model: genBody.model,
        fallbackReason: genBody.fallbackReason ?? null,
        confidence: genBody.session?.confidence,
        extractedData: genBody.session?.extractedData,
        documentsGenerated: genBody.session?.documentsGenerated,
        documentIds: genBody.documents,
      },
      null,
      2,
    ),
  );

  console.log("\n=== 5. Direct OpenAI extraction ===");
  const { extractBusinessData } = await import("../src/server/lib/openai.ts");
  try {
    const direct = await extractBusinessData(
      "Bon de livraison pour Client ABC, fourniture climatisation 3200 MAD HT",
    );
    console.log(
      JSON.stringify(
        { ok: true, model: direct.model, extraction: direct.extraction },
        null,
        2,
      ),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log(JSON.stringify({ ok: false, error: message }, null, 2));
  }

  const aiStatus = status.body as {
    openaiConfigured?: boolean;
    openaiAvailable?: boolean;
    openaiError?: string | null;
    provider?: string;
  };
  const genProvider = genBody.provider;
  const passed =
    aiStatus.openaiConfigured &&
    aiStatus.openaiAvailable &&
    genProvider === "openai" &&
    generate.status === 200;

  console.log("\n=== RESULT ===");
  console.log(passed ? "PASS: OpenAI key valid and AI agent working" : "FAIL: See details above");
  process.exit(passed ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
