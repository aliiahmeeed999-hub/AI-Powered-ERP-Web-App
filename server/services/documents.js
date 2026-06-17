import { randomUUID } from "crypto";
import {
  db,
  findClientByCompany,
  formatAmountMad,
  formatDateFr,
  mapDeliveryNote,
  mapInvoice,
  mapOrder,
  mapQuote,
  nextDocumentNumber,
  nowIso,
} from "../db/database.js";

const DOCUMENT_LABELS = {
  quote: "Devis",
  order: "Bon de Commande",
  delivery_note: "Bon de Livraison",
  invoice: "Facture",
};

const DRIVERS = [
  "Hassan Benali",
  "Mohammed Idrissi",
  "Ahmed Tazi",
  "Youssef Alami",
  "Karim Bennani",
];

function createNotification(userId, title, message) {
  if (!userId) return;
  db.prepare(
    "INSERT INTO notifications (id, user_id, title, message, read, created_at) VALUES (?, ?, ?, ?, 0, ?)",
  ).run(randomUUID(), userId, title, message, nowIso());
}

export function resolveSessionStatus(confidence, requested, created) {
  if (created.length === 0) return "Échec";
  if (confidence < 80) return "Révision requise";
  if (created.length < requested.length) return "Partiel";
  return "Succès";
}

export function createDocumentsFromExtraction(extraction, userId) {
  const date = formatDateFr();
  const dueDate = formatDateFr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
  const amountHT = extraction.amountHT ?? 0;
  const amountTTC = Math.round(amountHT * (1 + (extraction.vatRate ?? 0.2)));
  const amountFormatted = amountHT > 0 ? formatAmountMad(amountTTC) : "Non spécifié";
  const driver = DRIVERS[Math.floor(Math.random() * DRIVERS.length)];
  const address = extraction.address || "Casablanca, Maroc";

  let client = findClientByCompany(extraction.client);
  if (!client) {
    const clientId = randomUUID();
    db.prepare(
      "INSERT INTO clients (id, name, company, city, address, status, revenue, created_at) VALUES (?, ?, ?, ?, ?, 'Actif', 0, ?)",
    ).run(clientId, extraction.client, extraction.client, "Casablanca", address, nowIso());
    client = { id: clientId, company: extraction.client };
  }

  const documents = {};
  const documentsGenerated = [];
  const lineItems = JSON.stringify([
    {
      description: extraction.service,
      quantity: 1,
      unitPrice: amountHT,
      total: amountHT,
    },
  ]);

  const createTx = db.transaction(() => {
    for (const type of extraction.documentsToCreate) {
      if (type === "quote") {
        const id = nextDocumentNumber("DEV");
        db.prepare(
          `INSERT INTO quotes (id, client_id, client, date, amount, amount_ht, amount_ttc, status, service, line_items, ai_generated, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'Brouillon', ?, ?, 1, ?)`,
        ).run(id, client.id, extraction.client, date, amountFormatted, amountHT, amountTTC, extraction.service, lineItems, nowIso());
        documents.quote = mapQuote(db.prepare("SELECT * FROM quotes WHERE id = ?").get(id));
        documentsGenerated.push(DOCUMENT_LABELS.quote);
      }

      if (type === "order") {
        const id = nextDocumentNumber("BC");
        db.prepare(
          `INSERT INTO orders (id, client_id, client, date, amount, amount_ttc, status, delivery_status, service, ai_generated, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'Confirmé', 'En préparation', ?, 1, ?)`,
        ).run(id, client.id, extraction.client, date, amountFormatted, amountTTC, extraction.service, nowIso());
        documents.order = mapOrder(db.prepare("SELECT * FROM orders WHERE id = ?").get(id));
        documentsGenerated.push(DOCUMENT_LABELS.order);
      }

      if (type === "delivery_note") {
        const id = nextDocumentNumber("BL");
        db.prepare(
          `INSERT INTO delivery_notes (id, client_id, client, date, driver, address, status, service, ai_generated, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'En préparation', ?, 1, ?)`,
        ).run(id, client.id, extraction.client, date, driver, address, extraction.service, nowIso());
        documents.deliveryNote = mapDeliveryNote(db.prepare("SELECT * FROM delivery_notes WHERE id = ?").get(id));
        documentsGenerated.push(DOCUMENT_LABELS.delivery_note);
      }

      if (type === "invoice") {
        const id = nextDocumentNumber("FAC");
        db.prepare(
          `INSERT INTO invoices (id, client_id, client, date, due_date, amount, status, paid, total, service, line_items, ai_generated, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'En attente', 0, ?, ?, ?, 1, ?)`,
        ).run(id, client.id, extraction.client, date, dueDate, amountFormatted, amountTTC, extraction.service, lineItems, nowIso());
        documents.invoice = mapInvoice(db.prepare("SELECT * FROM invoices WHERE id = ?").get(id));
        documentsGenerated.push(DOCUMENT_LABELS.invoice);
      }
    }
  });

  createTx();

  if (userId && documentsGenerated.length > 0) {
    const firstId =
      documents.quote?.id ??
      documents.order?.id ??
      documents.deliveryNote?.id ??
      documents.invoice?.id;
    createNotification(
      userId,
      "Document généré",
      `${documentsGenerated.join(", ")} créé(s) pour ${extraction.client}${firstId ? ` — ${firstId}` : ""}`,
    );
  }

  return { documents, documentsGenerated };
}

export function createQuote({ clientId, service, amountHT }) {
  const client = db.prepare("SELECT * FROM clients WHERE id = ?").get(clientId);
  if (!client) throw Object.assign(new Error("Client introuvable"), { status: 404 });
  const amountTTC = Math.round(amountHT * 1.2);
  const id = nextDocumentNumber("DEV");
  const date = formatDateFr();
  db.prepare(
    `INSERT INTO quotes (id, client_id, client, date, amount, amount_ht, amount_ttc, status, service, ai_generated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Brouillon', ?, 0, ?)`,
  ).run(id, client.id, client.company, date, formatAmountMad(amountTTC), amountHT, amountTTC, service, nowIso());
  return getQuote(id);
}

export function createOrder({ clientId, service, amountHT }) {
  const client = db.prepare("SELECT * FROM clients WHERE id = ?").get(clientId);
  if (!client) throw Object.assign(new Error("Client introuvable"), { status: 404 });
  const amountTTC = Math.round(amountHT * 1.2);
  const id = nextDocumentNumber("BC");
  const date = formatDateFr();
  db.prepare(
    `INSERT INTO orders (id, client_id, client, date, amount, amount_ttc, status, delivery_status, service, ai_generated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'Confirmé', 'En préparation', ?, 0, ?)`,
  ).run(id, client.id, client.company, date, formatAmountMad(amountTTC), amountTTC, service, nowIso());
  return getOrder(id);
}

export function createDeliveryNote({ clientId, service }) {
  const client = db.prepare("SELECT * FROM clients WHERE id = ?").get(clientId);
  if (!client) throw Object.assign(new Error("Client introuvable"), { status: 404 });
  const driver = DRIVERS[Math.floor(Math.random() * DRIVERS.length)];
  const id = nextDocumentNumber("BL");
  const date = formatDateFr();
  db.prepare(
    `INSERT INTO delivery_notes (id, client_id, client, date, driver, address, status, service, ai_generated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'En préparation', ?, 0, ?)`,
  ).run(id, client.id, client.company, date, driver, client.address ?? client.city ?? "Casablanca, Maroc", service, nowIso());
  return getDeliveryNote(id);
}

export function createInvoice({ clientId, service, amountHT }) {
  const client = db.prepare("SELECT * FROM clients WHERE id = ?").get(clientId);
  if (!client) throw Object.assign(new Error("Client introuvable"), { status: 404 });
  const amountTTC = Math.round(amountHT * 1.2);
  const id = nextDocumentNumber("FAC");
  const date = formatDateFr();
  const dueDate = formatDateFr(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000));
  db.prepare(
    `INSERT INTO invoices (id, client_id, client, date, due_date, amount, status, paid, total, service, ai_generated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'En attente', 0, ?, ?, 0, ?)`,
  ).run(id, client.id, client.company, date, dueDate, formatAmountMad(amountTTC), amountTTC, service, nowIso());
  return getInvoice(id);
}

export function listQuotes(search) {
  let sql = "SELECT * FROM quotes";
  const params = [];
  if (search) {
    sql += " WHERE client LIKE ? OR id LIKE ?";
    params.push(`%${search}%`, `%${search}%`);
  }
  sql += " ORDER BY created_at DESC";
  return db.prepare(sql).all(...params).map(mapQuote);
}

export function getQuote(id) {
  return mapQuote(db.prepare("SELECT * FROM quotes WHERE id = ?").get(id));
}

export function updateQuoteStatus(id, status) {
  db.prepare("UPDATE quotes SET status = ? WHERE id = ?").run(status, id);
  return getQuote(id);
}

export function convertQuoteToOrder(id) {
  const quote = getQuote(id);
  if (!quote) throw Object.assign(new Error("Devis introuvable"), { status: 404 });
  if (quote.status !== "Accepté") {
    throw Object.assign(new Error("Seuls les devis acceptés peuvent être convertis"), { status: 400 });
  }

  const orderId = nextDocumentNumber("BC");
  db.prepare(
    `INSERT INTO orders (id, client_id, quote_id, client, date, amount, amount_ttc, status, delivery_status, service, ai_generated, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'Confirmé', 'En préparation', ?, ?, ?)`,
  ).run(orderId, quote.clientId, id, quote.client, quote.date, quote.amount, quote.amountTTC ?? 0, quote.service, quote.aiGenerated ? 1 : 0, nowIso());

  return mapOrder(db.prepare("SELECT * FROM orders WHERE id = ?").get(orderId));
}

export function listOrders(search) {
  let sql = "SELECT * FROM orders";
  const params = [];
  if (search) {
    sql += " WHERE client LIKE ? OR id LIKE ?";
    params.push(`%${search}%`, `%${search}%`);
  }
  sql += " ORDER BY created_at DESC";
  return db.prepare(sql).all(...params).map(mapOrder);
}

export function getOrder(id) {
  return mapOrder(db.prepare("SELECT * FROM orders WHERE id = ?").get(id));
}

export function shipOrder(id) {
  const order = getOrder(id);
  if (!order) throw Object.assign(new Error("Commande introuvable"), { status: 404 });
  db.prepare("UPDATE orders SET delivery_status = 'Expédié' WHERE id = ?").run(id);
  return getOrder(id);
}

export function listDeliveryNotes(search) {
  let sql = "SELECT * FROM delivery_notes";
  const params = [];
  if (search) {
    sql += " WHERE client LIKE ? OR id LIKE ? OR driver LIKE ?";
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  sql += " ORDER BY created_at DESC";
  return db.prepare(sql).all(...params).map(mapDeliveryNote);
}

export function getDeliveryNote(id) {
  return mapDeliveryNote(db.prepare("SELECT * FROM delivery_notes WHERE id = ?").get(id));
}

export function listInvoices(search) {
  let sql = "SELECT * FROM invoices";
  const params = [];
  if (search) {
    sql += " WHERE client LIKE ? OR id LIKE ?";
    params.push(`%${search}%`, `%${search}%`);
  }
  sql += " ORDER BY created_at DESC";
  return db.prepare(sql).all(...params).map(mapInvoice);
}

export function getInvoice(id) {
  return mapInvoice(db.prepare("SELECT * FROM invoices WHERE id = ?").get(id));
}

export function remindInvoice(id, userId) {
  const invoice = getInvoice(id);
  if (!invoice) throw Object.assign(new Error("Facture introuvable"), { status: 404 });
  db.prepare(
    "INSERT INTO notifications (id, user_id, title, message, read, created_at) VALUES (?, ?, ?, ?, 0, ?)",
  ).run(randomUUID(), userId, "Relance envoyée", `Relance envoyée pour ${id} — ${invoice.client}`, nowIso());
  return invoice;
}

export function getDocumentStats() {
  const quotes = db.prepare("SELECT COUNT(*) as c, SUM(amount_ttc) as total FROM quotes").get();
  const orders = db.prepare("SELECT COUNT(*) as c FROM orders").get();
  const deliveries = db.prepare("SELECT COUNT(*) as c FROM delivery_notes").get();
  const invoices = db.prepare("SELECT COUNT(*) as c, SUM(total) as total, SUM(paid) as paid FROM invoices").get();
  const quotesAccepted = db.prepare("SELECT COUNT(*) as c FROM quotes WHERE status = 'Accepté'").get();
  const quotesSent = db.prepare("SELECT COUNT(*) as c FROM quotes WHERE status IN ('Envoyé','Accepté')").get();
  const ordersInProgress = db.prepare("SELECT COUNT(*) as c FROM orders WHERE delivery_status NOT IN ('Livré')").get();
  const ordersDelivered = db.prepare("SELECT COUNT(*) as c FROM orders WHERE delivery_status = 'Livré'").get();
  const deliveriesInTransit = db.prepare("SELECT COUNT(*) as c FROM delivery_notes WHERE status = 'En transit'").get();
  const deliveriesDelivered = db.prepare("SELECT COUNT(*) as c FROM delivery_notes WHERE status = 'Livré'").get();
  const invoicesPending = db.prepare("SELECT COUNT(*) as c, SUM(total - paid) as amount FROM invoices WHERE status IN ('En attente','En retard','Partiellement payée')").get();

  return {
    quotes: {
      total: quotes.c,
      totalAmount: quotes.total ?? 0,
      acceptanceRate: quotes.c > 0 ? Math.round((quotesAccepted.c / quotes.c) * 100) : 0,
      pending: db.prepare("SELECT COUNT(*) as c FROM quotes WHERE status = 'Brouillon'").get().c,
    },
    orders: {
      total: orders.c,
      inProgress: ordersInProgress.c,
      delivered: ordersDelivered.c,
      totalValue: db.prepare("SELECT SUM(amount_ttc) as v FROM orders").get().v ?? 0,
    },
    deliveries: {
      total: deliveries.c,
      inTransit: deliveriesInTransit.c,
      delivered: deliveriesDelivered.c,
      successRate: deliveries.c > 0 ? Math.round((deliveriesDelivered.c / deliveries.c) * 1000) / 10 : 0,
    },
    invoices: {
      total: invoices.c,
      totalAmount: invoices.total ?? 0,
      paidAmount: invoices.paid ?? 0,
      pendingAmount: (invoices.total ?? 0) - (invoices.paid ?? 0),
      recoveryRate: invoices.total > 0 ? Math.round(((invoices.paid ?? 0) / invoices.total) * 1000) / 10 : 0,
      pending: invoicesPending.c,
    },
    documentsGenerated: {
      quotes: quotes.c,
      orders: orders.c,
      deliveries: deliveries.c,
      invoices: invoices.c,
    },
  };
}
