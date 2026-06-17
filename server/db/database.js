import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import bcrypt from "bcryptjs";
import { randomUUID } from "crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const DB_PATH = path.join(DATA_DIR, "app.db");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

const MONTHS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

export function formatDateFr(date = new Date()) {
  return `${date.getDate()} ${MONTHS_FR[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatAmountMad(amount) {
  const formatted = Math.round(amount).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${formatted} MAD`;
}

export function nowIso() {
  return new Date().toISOString();
}

function createSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      company TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      city TEXT,
      address TEXT,
      status TEXT NOT NULL DEFAULT 'Actif',
      revenue REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      stock TEXT NOT NULL DEFAULT 'Illimité',
      status TEXT NOT NULL DEFAULT 'Actif',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      client TEXT NOT NULL,
      date TEXT NOT NULL,
      amount TEXT NOT NULL,
      amount_ht REAL,
      amount_ttc REAL,
      status TEXT NOT NULL,
      service TEXT,
      line_items TEXT,
      ai_generated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (client_id) REFERENCES clients(id)
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      quote_id TEXT,
      client TEXT NOT NULL,
      date TEXT NOT NULL,
      amount TEXT NOT NULL,
      amount_ttc REAL,
      status TEXT NOT NULL,
      delivery_status TEXT NOT NULL,
      service TEXT,
      ai_generated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (client_id) REFERENCES clients(id),
      FOREIGN KEY (quote_id) REFERENCES quotes(id)
    );

    CREATE TABLE IF NOT EXISTS delivery_notes (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      order_id TEXT,
      client TEXT NOT NULL,
      date TEXT NOT NULL,
      driver TEXT NOT NULL,
      address TEXT NOT NULL,
      status TEXT NOT NULL,
      service TEXT,
      ai_generated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (client_id) REFERENCES clients(id),
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      client_id TEXT,
      client TEXT NOT NULL,
      date TEXT NOT NULL,
      due_date TEXT NOT NULL,
      amount TEXT NOT NULL,
      status TEXT NOT NULL,
      paid REAL NOT NULL DEFAULT 0,
      total REAL NOT NULL,
      service TEXT,
      line_items TEXT,
      ai_generated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (client_id) REFERENCES clients(id)
    );

    CREATE TABLE IF NOT EXISTS ai_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      prompt TEXT NOT NULL,
      extracted_data TEXT NOT NULL,
      confidence INTEGER NOT NULL,
      documents_generated TEXT NOT NULL,
      status TEXT NOT NULL,
      documents TEXT,
      processing_time_ms INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      title TEXT NOT NULL,
      message TEXT,
      read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS counters (
      prefix TEXT PRIMARY KEY,
      value INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_clients_company ON clients(company);
    CREATE INDEX IF NOT EXISTS idx_products_name ON products(name);
    CREATE INDEX IF NOT EXISTS idx_quotes_client ON quotes(client);
    CREATE INDEX IF NOT EXISTS idx_orders_client ON orders(client);
    CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client);
    CREATE INDEX IF NOT EXISTS idx_ai_sessions_created ON ai_sessions(created_at);
  `);
}

function seedIfEmpty() {
  const userCount = db.prepare("SELECT COUNT(*) as c FROM users").get().c;
  if (userCount > 0) return;

  const adminId = randomUUID();
  const passwordHash = bcrypt.hashSync("Admin123!", 10);
  db.prepare(
    "INSERT INTO users (id, email, password_hash, name, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(adminId, "admin@infojob.ma", passwordHash, "Administrateur", "admin", nowIso());

  const clients = [
    ["Mohammed Al-Hassan", "HLV DAR BOUAZZA", "+212 6 12 34 56 78", "m.hassan@hlv.ma", "Casablanca", "Dar Bouazza, Casablanca", 125000],
    ["Fatima Benali", "SOCIETE GENERALE", "+212 6 23 45 67 89", "f.benali@sg.ma", "Rabat", "Avenue des FAR, Rabat", 98500],
    ["Ahmed Idrissi", "ATTIJARIWAFA BANK", "+212 6 34 56 78 90", "a.idrissi@attijari.ma", "Casablanca", "Boulevard Mohammed V, Casablanca", 87300],
    ["Laila Alami", "OCP GROUP", "+212 6 45 67 89 01", "l.alami@ocp.ma", "Khouribga", "Zone Industrielle, Khouribga", 76200],
    ["Youssef Tazi", "MAROC TELECOM", "+212 6 56 78 90 12", "y.tazi@iam.ma", "Marrakech", "Quartier Guéliz, Marrakech", 64800],
  ];

  const clientIds = {};
  const insertClient = db.prepare(
    "INSERT INTO clients (id, name, company, phone, email, city, address, status, revenue, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
  );

  for (const [name, company, phone, email, city, address, revenue] of clients) {
    const id = randomUUID();
    clientIds[company] = id;
    const status = company === "MAROC TELECOM" ? "Inactif" : "Actif";
    insertClient.run(id, name, company, phone, email, city, address, status, revenue, nowIso());
  }

  const products = [
    ["Installation Climatisation", "Services HVAC", 1800, "Illimité"],
    ["Maintenance Annuelle Climatisation", "Services HVAC", 500, "Illimité"],
    ["Unité Climatisation 12000 BTU", "Équipement", 4500, "24"],
    ["Installation Électrique", "Services Électricité", 2200, "Illimité"],
    ["Panneau Solaire 300W", "Équipement", 1200, "15"],
    ["Audit Énergétique", "Consulting", 3500, "Illimité"],
  ];

  const insertProduct = db.prepare(
    "INSERT INTO products (id, name, category, price, stock, status, created_at) VALUES (?, ?, ?, ?, ?, 'Actif', ?)",
  );
  for (const [name, category, price, stock] of products) {
    insertProduct.run(randomUUID(), name, category, price, stock, nowIso());
  }

  const counters = { DEV: 235, BC: 90, BL: 113, FAC: 157 };
  const insertCounter = db.prepare("INSERT INTO counters (prefix, value) VALUES (?, ?)");
  for (const [prefix, value] of Object.entries(counters)) {
    insertCounter.run(prefix, value);
  }

  const insertQuote = db.prepare(
    "INSERT INTO quotes (id, client_id, client, date, amount, amount_ht, amount_ttc, status, service, ai_generated, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
  );
  insertQuote.run("DEV-2024-235", clientIds["HLV DAR BOUAZZA"], "HLV DAR BOUAZZA", "15 Juin 2026", "2 160 MAD", 1800, 2160, "Brouillon", "Installation climatisation", nowIso());
  insertQuote.run("DEV-2024-234", clientIds["SOCIETE GENERALE"], "SOCIETE GENERALE", "14 Juin 2026", "12 500 MAD", 10417, 12500, "Envoyé", "Maintenance annuelle", nowIso());
  insertQuote.run("DEV-2024-233", clientIds["ATTIJARIWAFA BANK"], "ATTIJARIWAFA BANK", "13 Juin 2026", "8 900 MAD", 7417, 8900, "Accepté", "Installation panneaux solaires", nowIso());
  insertQuote.run("DEV-2024-232", clientIds["OCP GROUP"], "OCP GROUP", "12 Juin 2026", "15 600 MAD", 13000, 15600, "Envoyé", "Audit énergétique", nowIso());
  insertQuote.run("DEV-2024-231", clientIds["MAROC TELECOM"], "MAROC TELECOM", "11 Juin 2026", "6 400 MAD", 5333, 6400, "Rejeté", "Consultation", nowIso());

  const insertOrder = db.prepare(
    "INSERT INTO orders (id, client_id, client, date, amount, amount_ttc, status, delivery_status, service, ai_generated, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
  );
  insertOrder.run("BC-2024-090", clientIds["HLV DAR BOUAZZA"], "HLV DAR BOUAZZA", "15 Juin 2026", "2 160 MAD", 2160, "Confirmé", "En préparation", "Installation climatisation", nowIso());
  insertOrder.run("BC-2024-089", clientIds["OCP GROUP"], "OCP GROUP", "14 Juin 2026", "8 900 MAD", 8900, "Confirmé", "Expédié", "Audit énergétique", nowIso());
  insertOrder.run("BC-2024-088", clientIds["SOCIETE GENERALE"], "SOCIETE GENERALE", "13 Juin 2026", "12 500 MAD", 12500, "En attente", "Non expédié", "Maintenance annuelle", nowIso());
  insertOrder.run("BC-2024-087", clientIds["ATTIJARIWAFA BANK"], "ATTIJARIWAFA BANK", "12 Juin 2026", "5 600 MAD", 5600, "Confirmé", "Livré", "Installation panneaux solaires", nowIso());
  insertOrder.run("BC-2024-086", clientIds["MAROC TELECOM"], "MAROC TELECOM", "11 Juin 2026", "15 800 MAD", 15800, "Confirmé", "En transit", "Consultation", nowIso());

  const insertDelivery = db.prepare(
    "INSERT INTO delivery_notes (id, client_id, client, date, driver, address, status, service, ai_generated, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
  );
  insertDelivery.run("BL-2024-113", clientIds["HLV DAR BOUAZZA"], "HLV DAR BOUAZZA", "15 Juin 2026", "Hassan Benali", "Dar Bouazza, Casablanca", "En transit", "Installation climatisation", nowIso());
  insertDelivery.run("BL-2024-112", clientIds["ATTIJARIWAFA BANK"], "ATTIJARIWAFA BANK", "13 Juin 2026", "Mohammed Idrissi", "Boulevard Mohammed V, Casablanca", "Livré", "Installation panneaux solaires", nowIso());
  insertDelivery.run("BL-2024-111", clientIds["OCP GROUP"], "OCP GROUP", "12 Juin 2026", "Ahmed Tazi", "Zone Industrielle, Khouribga", "Livré", "Audit énergétique", nowIso());
  insertDelivery.run("BL-2024-110", clientIds["SOCIETE GENERALE"], "SOCIETE GENERALE", "11 Juin 2026", "Youssef Alami", "Avenue des FAR, Rabat", "En préparation", "Maintenance annuelle", nowIso());
  insertDelivery.run("BL-2024-109", clientIds["MAROC TELECOM"], "MAROC TELECOM", "10 Juin 2026", "Karim Bennani", "Quartier Guéliz, Marrakech", "Livré", "Consultation", nowIso());

  const insertInvoice = db.prepare(
    "INSERT INTO invoices (id, client_id, client, date, due_date, amount, status, paid, total, service, ai_generated, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
  );
  insertInvoice.run("FAC-2024-157", clientIds["HLV DAR BOUAZZA"], "HLV DAR BOUAZZA", "15 Juin 2026", "15 Juil 2026", "2 160 MAD", "Payée", 2160, 2160, "Installation climatisation", nowIso());
  insertInvoice.run("FAC-2024-156", clientIds["SOCIETE GENERALE"], "SOCIETE GENERALE", "14 Juin 2026", "14 Juil 2026", "12 500 MAD", "En attente", 0, 12500, "Maintenance annuelle", nowIso());
  insertInvoice.run("FAC-2024-155", clientIds["ATTIJARIWAFA BANK"], "ATTIJARIWAFA BANK", "13 Juin 2026", "13 Juil 2026", "5 600 MAD", "Payée", 5600, 5600, "Installation panneaux solaires", nowIso());
  insertInvoice.run("FAC-2024-154", clientIds["OCP GROUP"], "OCP GROUP", "10 Juin 2026", "10 Juil 2026", "8 900 MAD", "En retard", 0, 8900, "Audit énergétique", nowIso());
  insertInvoice.run("FAC-2024-153", clientIds["MAROC TELECOM"], "MAROC TELECOM", "09 Juin 2026", "09 Juil 2026", "15 800 MAD", "Partiellement payée", 8000, 15800, "Consultation", nowIso());

  const defaultSettings = {
    companyName: "INFO JOB SERVICE",
    companyAddress: "123 Boulevard Mohammed V, Casablanca, Maroc",
    companyPhone: "+212 5 22 00 00 00",
    companyEmail: "contact@infojob.ma",
    companyIce: "001234567000012",
    aiAutoValidation: "true",
    aiConfidenceThreshold: "85",
    aiEmailProcessing: "true",
    aiVoiceProcessing: "false",
    notificationsEmail: "true",
    notificationsDocuments: "true",
    notificationsPayments: "true",
    billingPlan: "Enterprise",
    billingAmount: "2990",
    billingCardLast4: "4242",
  };

  const insertSetting = db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)");
  for (const [key, value] of Object.entries(defaultSettings)) {
    insertSetting.run(key, value);
  }

  const notifStmt = db.prepare(
    "INSERT INTO notifications (id, user_id, title, message, read, created_at) VALUES (?, ?, ?, ?, 0, ?)",
  );
  notifStmt.run(randomUUID(), adminId, "Bienvenue", "Plateforme ERP initialisée avec succès.", nowIso());
  notifStmt.run(randomUUID(), adminId, "Devis en attente", "DEV-2024-235 attend validation.", nowIso());
  notifStmt.run(randomUUID(), adminId, "Facture impayée", "FAC-2024-154 est en retard.", nowIso());
  notifStmt.run(randomUUID(), adminId, "Commande confirmée", "BC-2024-090 est en préparation.", nowIso());

  console.log("Database seeded. Default admin: admin@infojob.ma / Admin123!");
}

createSchema();
seedIfEmpty();

const ensureSettings = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
for (const [key, value] of Object.entries({
  billingPlan: "Enterprise",
  billingAmount: "2990",
  billingCardLast4: "4242",
})) {
  ensureSettings.run(key, value);
}

export function nextDocumentNumber(prefix) {
  const year = new Date().getFullYear();
  const row = db.prepare("SELECT value FROM counters WHERE prefix = ?").get(prefix);
  const counter = (row?.value ?? 0) + 1;
  db.prepare("INSERT INTO counters (prefix, value) VALUES (?, ?) ON CONFLICT(prefix) DO UPDATE SET value = ?").run(
    prefix, counter, counter,
  );
  return `${prefix}-${year}-${String(counter).padStart(3, "0")}`;
}

export function findClientByCompany(company) {
  return db.prepare("SELECT * FROM clients WHERE company = ? COLLATE NOCASE").get(company);
}

export function mapQuote(row) {
  if (!row) return null;
  return {
    id: row.id,
    clientId: row.client_id,
    client: row.client,
    date: row.date,
    amount: row.amount,
    status: row.status,
    service: row.service,
    amountHT: row.amount_ht,
    amountTTC: row.amount_ttc,
    lineItems: row.line_items ? JSON.parse(row.line_items) : undefined,
    aiGenerated: Boolean(row.ai_generated),
  };
}

export function mapOrder(row) {
  if (!row) return null;
  return {
    id: row.id,
    clientId: row.client_id,
    quoteId: row.quote_id,
    client: row.client,
    date: row.date,
    amount: row.amount,
    status: row.status,
    deliveryStatus: row.delivery_status,
    service: row.service,
    aiGenerated: Boolean(row.ai_generated),
  };
}

export function mapDeliveryNote(row) {
  if (!row) return null;
  return {
    id: row.id,
    clientId: row.client_id,
    orderId: row.order_id,
    client: row.client,
    date: row.date,
    driver: row.driver,
    address: row.address,
    status: row.status,
    service: row.service,
    aiGenerated: Boolean(row.ai_generated),
  };
}

export function mapInvoice(row) {
  if (!row) return null;
  return {
    id: row.id,
    clientId: row.client_id,
    client: row.client,
    date: row.date,
    dueDate: row.due_date,
    amount: row.amount,
    status: row.status,
    paid: row.paid,
    total: row.total,
    service: row.service,
    lineItems: row.line_items ? JSON.parse(row.line_items) : undefined,
    aiGenerated: Boolean(row.ai_generated),
  };
}

export function mapClient(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    company: row.company,
    phone: row.phone,
    email: row.email,
    city: row.city,
    address: row.address,
    status: row.status,
    revenue: formatAmountMad(row.revenue),
    revenueValue: row.revenue,
  };
}

export function mapProduct(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: formatAmountMad(row.price),
    priceValue: row.price,
    stock: row.stock,
    status: row.status,
  };
}
