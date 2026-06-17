import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import type { BusinessExtraction } from "../../lib/openai.js";
import { resolveSessionStatus } from "../documents/document.service.js";

function formatTimestamp(date: Date): string {
  return date.toLocaleString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function mapSession(row: {
  id: string;
  prompt: string;
  extractedData: Prisma.JsonValue;
  confidence: number | null;
  documentsGenerated: Prisma.JsonValue;
  status: string;
  documents: Prisma.JsonValue;
  processingTimeMs: number | null;
  createdAt: Date;
}) {
  return {
    id: row.id,
    timestamp: formatTimestamp(row.createdAt),
    prompt: row.prompt,
    extractedData: row.extractedData,
    confidence: row.confidence ?? 0,
    documentsGenerated: row.documentsGenerated,
    status: row.status,
    documents: row.documents ?? undefined,
    processingTimeMs: row.processingTimeMs,
  };
}

interface SaveSessionInput {
  organizationId: string;
  prompt: string;
  extraction: BusinessExtraction;
  documents: Record<string, unknown>;
  documentsGenerated: string[];
  processingTimeMs: number;
  userId?: string;
  sourceType?: string;
  sourceFileName?: string;
}

export async function saveAISession(input: SaveSessionInput) {
  const amountDisplay =
    input.extraction.amountHT != null && input.extraction.amountHT > 0
      ? `${Math.round(input.extraction.amountHT * (1 + (input.extraction.vatRate ?? 0.2)))
          .toString()
          .replace(/\B(?=(\d{3})+(?!\d))/g, " ")} MAD`
      : "Non spécifié";

  const status = resolveSessionStatus(
    input.extraction.confidence,
    input.extraction.documentsToCreate,
    input.documentsGenerated,
  );

  const extractedData = {
    client: input.extraction.client,
    service: input.extraction.service,
    amount: amountDisplay,
    address: input.extraction.address ?? undefined,
    sourceType: input.sourceType ?? "text",
    sourceFileName: input.sourceFileName ?? undefined,
  };

  const row = await prisma.aISession.create({
    data: {
      organizationId: input.organizationId,
      userId: input.userId,
      prompt: input.prompt.trim(),
      extractedData,
      confidence: Math.round(input.extraction.confidence),
      documentsGenerated: input.documentsGenerated,
      status,
      documents: input.documents as Prisma.InputJsonValue,
      processingTimeMs: input.processingTimeMs,
      sourceType: input.sourceType ?? "text",
      sourceFileName: input.sourceFileName,
    },
  });

  return mapSession(row);
}

export async function getAIHistory(organizationId: string) {
  const rows = await prisma.aISession.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map(mapSession);
}

export async function getAIHistoryStats(organizationId: string) {
  const history = await getAIHistory(organizationId);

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
        { name: "Livraisons", value: 0, color: "#3B82F6" },
      ],
    };
  }

  const totalDocuments = history.reduce(
    (sum, s) => sum + (Array.isArray(s.documentsGenerated) ? s.documentsGenerated.length : 0),
    0,
  );
  const averageConfidence = Math.round(
    history.reduce((sum, s) => sum + s.confidence, 0) / history.length,
  );
  const averageProcessingTimeMs = Math.round(
    history.reduce((sum, s) => sum + (s.processingTimeMs ?? 0), 0) / history.length,
  );

  const statusCounts: Record<string, number> = {
    Succès: 0,
    Partiel: 0,
    "Révision requise": 0,
    Échec: 0,
  };
  for (const session of history) {
    statusCounts[session.status] = (statusCounts[session.status] ?? 0) + 1;
  }

  const successRate = Math.round(((statusCounts.Succès ?? 0) / history.length) * 1000) / 10;

  const docTypeCounts = { Devis: 0, Factures: 0, Livraisons: 0 };
  for (const session of history) {
    const docs = Array.isArray(session.documentsGenerated) ? session.documentsGenerated : [];
    for (const doc of docs) {
      if (doc === "Devis") docTypeCounts.Devis++;
      if (doc === "Facture") docTypeCounts.Factures++;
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
      {
        name: "Partiel",
        value: (statusCounts.Partiel ?? 0) + (statusCounts["Révision requise"] ?? 0),
        color: "#F59E0B",
      },
      { name: "Échec", value: statusCounts.Échec ?? 0, color: "#EF4444" },
    ],
    documentTypeBreakdown: [
      { name: "Devis", value: docTypeCounts.Devis, color: "#6D5DFC" },
      { name: "Factures", value: docTypeCounts.Factures, color: "#10B981" },
      { name: "Livraisons", value: docTypeCounts.Livraisons, color: "#3B82F6" },
    ],
  };
}
