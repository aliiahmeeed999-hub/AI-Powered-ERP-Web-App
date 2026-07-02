import type { BusinessExtraction, BusinessJob } from "../openai.js";
import { computeJobAmountHT } from "./validation.js";
import type {
  DocumentCreationPayload,
  DocumentFlowType,
  LineItem,
  PatchField,
} from "../../types/aiDocumentFlow.js";

const DOC_TYPE_MAP: Record<string, DocumentFlowType> = {
  quote: "devis",
  delivery_note: "bl",
  invoice: "facture",
};

const REVERSE_DOC_TYPE: Record<DocumentFlowType, string> = {
  devis: "quote",
  bl: "delivery_note",
  facture: "invoice",
};

export function toFlowDocumentType(internalType: string): DocumentFlowType {
  return DOC_TYPE_MAP[internalType] ?? "devis";
}

export function toInternalDocumentType(flowType: DocumentFlowType): string {
  return REVERSE_DOC_TYPE[flowType];
}

export function recalculatePendingDocument(
  doc: DocumentCreationPayload,
): DocumentCreationPayload {
  const totalHT = doc.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0,
  );
  const roundedHT = Math.round(totalHT * 100) / 100;
  const tva = doc.tva ?? 20;
  const totalTTC = Math.round(roundedHT * (1 + tva / 100) * 100) / 100;
  return {
    ...doc,
    totalHT: roundedHT,
    totalTTC,
  };
}

function jobToLineItems(job: BusinessJob): LineItem[] {
  if (job.lineItems?.length) {
    return job.lineItems.map((item) => ({
      description: item.description?.trim() || item.product?.trim() || job.service || "",
      quantity: Number(item.quantity) || 1,
      unitPrice: Number(item.unitPrice) || 0,
    }));
  }
  if (job.service || job.amountHT != null) {
    return [
      {
        description: job.service?.trim() || "Prestation",
        quantity: 1,
        unitPrice: job.amountHT ?? 0,
      },
    ];
  }
  return [{ description: "", quantity: 1, unitPrice: 0 }];
}

export function draftToPendingDocument(
  draft: BusinessExtraction,
  options?: {
    clientId?: string | null;
    clientName?: string;
    date?: string;
    notes?: string;
  },
): DocumentCreationPayload {
  const job = draft.jobs[0];
  const primaryType = draft.documentsToCreate[0] ?? "quote";
  const vatPercent = Math.round((draft.vatRate ?? 0.2) * 100);
  const items = job ? jobToLineItems(job) : [{ description: "", quantity: 1, unitPrice: 0 }];

  const doc: DocumentCreationPayload = {
    type: toFlowDocumentType(primaryType),
    clientName: options?.clientName ?? job?.client?.trim() ?? "",
    clientId: options?.clientId ?? null,
    items,
    tva: primaryType === "delivery_note" ? 0 : vatPercent,
    totalHT: 0,
    totalTTC: 0,
    date: options?.date ?? new Date().toISOString().slice(0, 10),
    notes: options?.notes ?? "",
    documentsToCreate: [...draft.documentsToCreate],
  };

  return recalculatePendingDocument(doc);
}

export function buildPendingDocumentForConversation(
  draft: BusinessExtraction,
  selectedClientId?: string | null,
): DocumentCreationPayload {
  return draftToPendingDocument(draft, {
    clientId: selectedClientId ?? null,
    clientName: draft.jobs[0]?.client ?? "",
  });
}

export function pendingDocumentToDraft(
  pending: DocumentCreationPayload,
  existing?: BusinessExtraction | null,
): BusinessExtraction {
  const internalTypes =
    pending.documentsToCreate?.length
      ? pending.documentsToCreate
      : [toInternalDocumentType(pending.type)];

  const lineItems = pending.items.map((item) => ({
    product: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    description: item.description,
  }));

  const job: BusinessJob = {
    client: pending.clientName,
    service:
      pending.items.length === 1
        ? pending.items[0].description
        : pending.items.map((i) => i.description).join(", "),
    amountHT: pending.totalHT,
    lineItems,
    address: existing?.jobs[0]?.address ?? null,
    category: existing?.jobs[0]?.category ?? "Service",
    description: existing?.jobs[0]?.description ?? null,
  };

  return {
    jobs: [job],
    vatRate: (pending.tva ?? 20) / 100,
    documentsToCreate: internalTypes,
    confidence: existing?.confidence ?? 80,
  };
}

export function applyPendingDocumentPatch(
  doc: DocumentCreationPayload,
  field: PatchField,
  value?: string | number,
  index?: number,
): DocumentCreationPayload {
  if (field === "reset") {
    throw new Error("RESET_PATCH");
  }

  const next = { ...doc, items: doc.items.map((item) => ({ ...item })) };

  switch (field) {
    case "client":
      next.clientName = String(value ?? "").trim();
      next.clientId = null;
      next.clientNotFound = false;
      break;
    case "item.description": {
      const i = index ?? 0;
      if (next.items[i]) next.items[i].description = String(value ?? "");
      break;
    }
    case "item.quantity": {
      const i = index ?? 0;
      if (next.items[i]) next.items[i].quantity = Math.max(1, Number(value) || 1);
      break;
    }
    case "item.unitPrice": {
      const i = index ?? 0;
      if (next.items[i]) next.items[i].unitPrice = Math.max(0, Number(value) || 0);
      break;
    }
    case "item.add":
      next.items.push({ description: "", quantity: 1, unitPrice: 0 });
      break;
    case "item.remove": {
      const i = index ?? 0;
      if (next.items.length > 1) next.items.splice(i, 1);
      break;
    }
    case "tva":
      next.tva = Math.max(0, Number(value) || 0);
      break;
    case "date":
      next.date = String(value ?? next.date);
      break;
    case "notes":
      next.notes = String(value ?? "");
      break;
    default:
      break;
  }

  return recalculatePendingDocument(next);
}
