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
  const login = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: "admin@infojob.ma", password: "Admin123!" }),
  });
  const token = (login.body as { token?: string }).token;
  if (!token) {
    console.error("Login failed", login);
    process.exit(1);
  }

  console.log("=== CREATE CLIENT ===");
  const created = await request(
    "/clients",
    {
      method: "POST",
      body: JSON.stringify({
        name: "Test User",
        company: "TEST COMPANY CRUD",
        phone: "+212 6 00 00 00 01",
        email: "test@example.com",
        city: "Casablanca",
      }),
    },
    token,
  );
  console.log(created.status, JSON.stringify(created.body, null, 2));

  const clientId = (created.body as { id?: string }).id;
  if (!clientId) process.exit(1);

  console.log("\n=== UPDATE CLIENT ===");
  const updated = await request(
    `/clients/${clientId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ name: "Test User Updated" }),
    },
    token,
  );
  console.log(updated.status, JSON.stringify(updated.body, null, 2));

  console.log("\n=== DELETE CLIENT (no docs) ===");
  const deleted = await request(`/clients/${clientId}`, { method: "DELETE" }, token);
  console.log(deleted.status, JSON.stringify(deleted.body, null, 2));

  console.log("\n=== CREATE PRODUCT ===");
  const product = await request(
    "/products",
    {
      method: "POST",
      body: JSON.stringify({
        name: "Test Product CRUD",
        description: "Test desc",
        category: "Test",
        price: 999,
      }),
    },
    token,
  );
  console.log(product.status, JSON.stringify(product.body, null, 2));

  const productId = (product.body as { id?: string }).id;
  if (!productId) process.exit(1);

  console.log("\n=== UPDATE PRODUCT ===");
  const productUpdated = await request(
    `/products/${productId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ name: "Test Product Updated" }),
    },
    token,
  );
  console.log(productUpdated.status, JSON.stringify(productUpdated.body, null, 2));

  console.log("\n=== DELETE PRODUCT ===");
  const productDeleted = await request(`/products/${productId}`, { method: "DELETE" }, token);
  console.log(productDeleted.status, JSON.stringify(productDeleted.body, null, 2));

  console.log("\n=== DELETE SEED CLIENT (with docs?) ===");
  const clients = await request("/clients", {}, token);
  const first = (clients.body as { clients?: { id: string; company: string }[] }).clients?.[0];
  if (first) {
    const delSeed = await request(`/clients/${first.id}`, { method: "DELETE" }, token);
    console.log(`Delete ${first.company}:`, delSeed.status, JSON.stringify(delSeed.body, null, 2));
  }
}

main().catch(console.error);
