/**
 * End-to-end API workflow tests.
 * Requires: PostgreSQL running, migrations applied, seed data, API on PORT (default 3001).
 *
 * Run: npm run test:e2e
 */
import "dotenv/config";

const BASE = `http://localhost:${process.env.PORT ?? 3001}/api`;
const ADMIN_EMAIL = "admin@infojob.ma";
const ADMIN_PASSWORD = "Admin123!";

let passed = 0;
let failed = 0;
let token = "";
let refreshToken = "";

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${message}`);
  } else {
    failed++;
    console.error(`  ✗ ${message}`);
  }
}

async function api<T = unknown>(
  path: string,
  options: RequestInit & { auth?: boolean } = {},
): Promise<{ status: number; body: T }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (options.auth !== false && token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE}${path}`, { ...options, headers });
  const body = (await res.json().catch(() => ({}))) as T;
  return { status: res.status, body };
}

async function testAuth() {
  console.log("\n[Auth]");
  const login = await api<{ accessToken: string; refreshToken: string }>("/auth/login", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  assert(login.status === 200, "Login returns 200");
  token = login.body.accessToken;
  refreshToken = login.body.refreshToken;
  assert(Boolean(token), "Access token received");

  const me = await api<{ email: string }>("/auth/me");
  assert(me.status === 200 && me.body.email === ADMIN_EMAIL, "GET /auth/me");

  const refresh = await api<{ accessToken: string }>("/auth/refresh", {
    method: "POST",
    auth: false,
    body: JSON.stringify({ refreshToken }),
  });
  assert(refresh.status === 200 && Boolean(refresh.body.accessToken), "Token refresh");
  token = refresh.body.accessToken;
}

async function testClientsAndProducts() {
  console.log("\n[Clients & Products]");
  const clientRes = await api<{ id: string }>("/clients", {
    method: "POST",
    body: JSON.stringify({
      name: `E2E Contact ${Date.now()}`,
      company: `E2E Client ${Date.now()}`,
      email: `e2e-${Date.now()}@test.local`,
      phone: "0600000000",
      ice: "000000000000001",
    }),
  });
  assert(clientRes.status === 201, "Create client");
  const clientId = (clientRes.body as { id: string }).id;

  const clients = await api<{ clients: Array<{ id: string }> }>("/clients");
  assert(clients.status === 200 && clients.body.clients.length > 0, "List clients");

  const productRes = await api<{ id: string }>("/products", {
    method: "POST",
    body: JSON.stringify({
      name: `E2E Product ${Date.now()}`,
      price: 100,
      category: "service",
    }),
  });
  assert(productRes.status === 201, "Create product");
  const productId = (productRes.body as { id: string }).id;

  return { clientId, productId };
}

async function testDocuments(clientId: string, productId: string) {
  console.log("\n[Documents]");
  const lineItems = [
    { description: "Prestation E2E", quantity: 2, unitPrice: 500, productId },
  ];

  const quoteRes = await api<{ id: string; status: string }>("/documents/quotes", {
    method: "POST",
    body: JSON.stringify({ clientId, lineItems }),
  });
  assert(quoteRes.status === 201, "Create quote");
  const quoteId = quoteRes.body.id;

  const quoteGet = await api<{ lineItems: unknown[] }>(`/documents/quotes/${quoteId}`);
  assert(quoteGet.status === 200 && Array.isArray(quoteGet.body.lineItems), "Quote has line items");

  const convertRes = await api<{ id: string }>(`/documents/quotes/${quoteId}/convert`, {
    method: "POST",
    body: JSON.stringify({ target: "invoice" }),
  });
  assert(convertRes.status === 201, "Convert quote to invoice");

  const invoiceRes = await api<{ id: string }>("/documents/invoices", {
    method: "POST",
    body: JSON.stringify({ clientId, lineItems }),
  });
  assert(invoiceRes.status === 201, "Create invoice");
  const invoiceId = invoiceRes.body.id;

  const blRes = await api<{ id: string }>("/documents/delivery-notes", {
    method: "POST",
    body: JSON.stringify({ clientId, lineItems }),
  });
  assert(blRes.status === 201, "Create delivery note");

  const stats = await api<{ quotes: { total: number }; orders: { total: number } }>("/documents/stats");
  assert(stats.status === 200 && stats.body.quotes.total >= 1, "Document stats");

  return { quoteId, invoiceId };
}

async function testSettingsAndUsers() {
  console.log("\n[Settings & Users]");
  const settings = await api<Record<string, string>>("/settings");
  assert(settings.status === 200, "Get settings");

  const updated = await api<Record<string, string>>("/settings", {
    method: "PATCH",
    body: JSON.stringify({ companyName: "INFO JOB SERVICE E2E" }),
  });
  assert(updated.status === 200, "Update settings");

  const users = await api<{ users: Array<{ id: string }> }>("/users");
  assert(users.status === 200 && users.body.users.length >= 1, "List users");
}

async function testPermissions() {
  console.log("\n[Permissions]");
  const clients = await api("/clients");
  assert(clients.status === 200, "Authenticated user can read clients");
}

async function main() {
  console.log("E2E API Tests —", BASE);
  try {
    const health = await fetch(`http://localhost:${process.env.PORT ?? 3001}/api/health`);
    if (!health.ok) {
      console.error("API not reachable. Start server with: npm run dev:server");
      process.exit(1);
    }
  } catch {
    console.error("API not reachable. Start server with: npm run dev:server");
    process.exit(1);
  }

  await testAuth();
  const { clientId, productId } = await testClientsAndProducts();
  await testDocuments(clientId, productId);
  await testSettingsAndUsers();
  await testPermissions();

  console.log(`\n--- Results: ${passed} passed, ${failed} failed ---`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
