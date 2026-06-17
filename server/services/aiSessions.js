import { randomUUID } from "crypto";
import { db, nowIso } from "../db/database.js";
import { resolveSessionStatus } from "./documents.js";

export function saveAISession({ prompt, extraction, documents, documentsGenerated, processingTimeMs, userId, sourceType, sourceFileName }) {
  const amountDisplay =
    extraction.amountHT != null && extraction.amountHT > 0
      ? `${Math.round(extraction.amountHT * (1 + (extraction.vatRate ?? 0.2))).toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ")} MAD`
      : "Non spécifié";

  const status = resolveSessionStatus(
    extraction.confidence,
    extraction.documentsToCreate,
    documentsGenerated,
  );

  const session = {
    id: randomUUID(),
    timestamp: new Date().toLocaleString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    prompt: prompt.trim(),
    extractedData: {
      client: extraction.client,
      service: extraction.service,
      amount: amountDisplay,
      address: extraction.address ?? undefined,
      sourceType: sourceType ?? "text",
      sourceFileName: sourceFileName ?? undefined,
    },
    confidence: Math.round(extraction.confidence),
    documentsGenerated,
    status,
    documents,
    processingTimeMs,
  };

  db.prepare(
    `INSERT INTO ai_sessions (id, user_id, prompt, extracted_data, confidence, documents_generated, status, documents, processing_time_ms, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    session.id,
    userId ?? null,
    session.prompt,
    JSON.stringify(session.extractedData),
    session.confidence,
    JSON.stringify(session.documentsGenerated),
    session.status,
    JSON.stringify(session.documents),
    session.processingTimeMs,
    nowIso(),
  );

  return session;
}

export function getAIHistory() {
  return db.prepare("SELECT * FROM ai_sessions ORDER BY created_at DESC").all().map((row) => ({
    id: row.id,
    timestamp: new Date(row.created_at).toLocaleString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }),
    prompt: row.prompt,
    extractedData: JSON.parse(row.extracted_data),
    confidence: row.confidence,
    documentsGenerated: JSON.parse(row.documents_generated),
    status: row.status,
    documents: row.documents ? JSON.parse(row.documents) : undefined,
    processingTimeMs: row.processing_time_ms,
  }));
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
  const averageConfidence = Math.round(history.reduce((sum, s) => sum + s.confidence, 0) / history.length);
  const averageProcessingTimeMs = Math.round(
    history.reduce((sum, s) => sum + (s.processingTimeMs ?? 0), 0) / history.length,
  );

  const statusCounts = { Succès: 0, Partiel: 0, "Révision requise": 0, Échec: 0 };
  for (const session of history) {
    statusCounts[session.status] = (statusCounts[session.status] ?? 0) + 1;
  }

  const successRate = Math.round(((statusCounts.Succès ?? 0) / history.length) * 1000) / 10;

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
