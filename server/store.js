import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, "data", "db.json");

const MONTHS_FR = [
  "Janvier", "Février", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre",
];

function readDb() {
  const raw = fs.readFileSync(DB_PATH, "utf-8");
  return JSON.parse(raw);
}

function writeDb(data) {
  fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf-8");
}

export function formatDateFr(date = new Date()) {
  const day = date.getDate();
  const month = MONTHS_FR[date.getMonth()];
  const year = date.getFullYear();
  return `${day} ${month} ${year}`;
}

export function formatAmountMad(amount) {
  const formatted = Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${formatted} MAD`;
}

function nextDocumentNumber(db, prefix) {
  const year = new Date().getFullYear();
  const counter = (db.counters[prefix] ?? 0) + 1;
  db.counters[prefix] = counter;
  return `${prefix}-${year}-${String(counter).padStart(3, "0")}`;
}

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

export function getQuotes() {
  return readDb().quotes;
}

export function getOrders() {
  return readDb().orders;
}

export function getDeliveryNotes() {
  return readDb().deliveryNotes;
}

export function getInvoices() {
  return readDb().invoices;
}

export function getAIHistory() {
  return readDb().aiHistory;
}

export function createDocumentsFromExtraction(extraction) {
  const db = readDb();
  const now = new Date();
  const date = formatDateFr(now);
  const dueDate = formatDateFr(new Date(now.getFullYear(), now.getMonth() + 1, now.getDate()));

  const amountHT = extraction.amountHT ?? 0;
  const amountTTC = Math.round(amountHT * (1 + (extraction.vatRate ?? 0.2)));
  const amountFormatted = amountHT > 0 ? formatAmountMad(amountTTC) : "Non spécifié";
  const driver = DRIVERS[Math.floor(Math.random() * DRIVERS.length)];
  const address = extraction.address || "Casablanca, Maroc";

  const documents = {};
  const documentsGenerated = [];

  const base = {
    client: extraction.client,
    date,
    service: extraction.service,
    aiGenerated: true,
  };

  for (const type of extraction.documentsToCreate) {
    if (type === "quote") {
      const quote = {
        ...base,
        id: nextDocumentNumber(db, "DEV"),
        amount: amountFormatted,
        status: "Brouillon",
        amountHT,
      };
      db.quotes.unshift(quote);
      documents.quote = quote;
      documentsGenerated.push(DOCUMENT_LABELS.quote);
    }

    if (type === "order") {
      const order = {
        ...base,
        id: nextDocumentNumber(db, "BC"),
        amount: amountFormatted,
        status: "Confirmé",
        deliveryStatus: "En préparation",
      };
      db.orders.unshift(order);
      documents.order = order;
      documentsGenerated.push(DOCUMENT_LABELS.order);
    }

    if (type === "delivery_note") {
      const deliveryNote = {
        ...base,
        id: nextDocumentNumber(db, "BL"),
        driver,
        address,
        status: "En préparation",
      };
      db.deliveryNotes.unshift(deliveryNote);
      documents.deliveryNote = deliveryNote;
      documentsGenerated.push(DOCUMENT_LABELS.delivery_note);
    }

    if (type === "invoice") {
      const invoice = {
        ...base,
        id: nextDocumentNumber(db, "FAC"),
        dueDate,
        amount: amountFormatted,
        status: "En attente",
        paid: 0,
        total: amountTTC,
      };
      db.invoices.unshift(invoice);
      documents.invoice = invoice;
      documentsGenerated.push(DOCUMENT_LABELS.invoice);
    }
  }

  writeDb(db);
  return { documents, documentsGenerated };
}

export function saveAISession(session) {
  const db = readDb();
  db.aiHistory.unshift(session);
  writeDb(db);
  return session;
}

export function getAIHistoryStats() {
  const history = getAIHistory();

  if (history.length === 0) {
    return {
      totalSessions: 0,
      totalDocuments: 0,
      averageConfidence: 0,
      averageProcessingTimeMs: 0,
      successRate: 0,
      statusBreakdown: [
        { name: "Succès", value: 0, color: "#10B981" },
        { name: "Partiel", value: 0, color: "#F59E0B" },
        { name: "Échec", value: 0, color: "#EF4444" },
      ],
      documentTypeBreakdown: [
        { name: "Devis", value: 0, color: "#6D5DFC" },
        { name: "Factures", value: 0, color: "#10B981" },
        { name: "Commandes", value: 0, color: "#F59E0B" },
        { name: "Livraisons", value: 0, color: "#3B82F6" },
      ],
    };
  }

  const totalDocuments = history.reduce((sum, s) => sum + s.documentsGenerated.length, 0);
  const averageConfidence = Math.round(
    history.reduce((sum, s) => sum + s.confidence, 0) / history.length,
  );
  const averageProcessingTimeMs = Math.round(
    history.reduce((sum, s) => sum + (s.processingTimeMs ?? 0), 0) / history.length,
  );

  const statusCounts = { Succès: 0, Partiel: 0, "Révision requise": 0, Échec: 0 };
  for (const session of history) {
    statusCounts[session.status] = (statusCounts[session.status] ?? 0) + 1;
  }

  const successCount = statusCounts.Succès ?? 0;
  const successRate = Math.round((successCount / history.length) * 1000) / 10;

  const docTypeCounts = { Devis: 0, Factures: 0, Commandes: 0, Livraisons: 0 };
  for (const session of history) {
    for (const doc of session.documentsGenerated) {
      if (doc === "Devis") docTypeCounts.Devis++;
      if (doc === "Facture") docTypeCounts.Factures++;
      if (doc === "Bon de Commande") docTypeCounts.Commandes++;
      if (doc === "Bon de Livraison") docTypeCounts.Livraisons++;
    }
  }

  return {
    totalSessions: history.length,
    totalDocuments,
    averageConfidence,
    averageProcessingTimeMs,
    successRate,
    statusBreakdown: [
      { name: "Succès", value: statusCounts.Succès, color: "#10B981" },
      { name: "Partiel", value: (statusCounts.Partiel ?? 0) + (statusCounts["Révision requise"] ?? 0), color: "#F59E0B" },
      { name: "Échec", value: statusCounts.Échec ?? 0, color: "#EF4444" },
    ],
    documentTypeBreakdown: [
      { name: "Devis", value: docTypeCounts.Devis, color: "#6D5DFC" },
      { name: "Factures", value: docTypeCounts.Factures, color: "#10B981" },
      { name: "Commandes", value: docTypeCounts.Commandes, color: "#F59E0B" },
      { name: "Livraisons", value: docTypeCounts.Livraisons, color: "#3B82F6" },
    ],
  };
}

export function resolveSessionStatus(confidence, documentsRequested, documentsCreated) {
  if (documentsCreated.length === 0) return "Échec";
  if (confidence < 80) return "Révision requise";
  if (documentsCreated.length < documentsRequested.length) return "Partiel";
  return "Succès";
}
