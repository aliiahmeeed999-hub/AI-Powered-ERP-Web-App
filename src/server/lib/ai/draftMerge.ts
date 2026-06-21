import type { BusinessExtraction, BusinessJob, BusinessLineItem } from "../openai.js";
import { computeJobAmountHT, dedupeJobs, isPlaceholderClient, normalizeJobClient } from "./validation.js";

function mergeLineItems(
  existing: BusinessLineItem[] | undefined,
  incoming: BusinessLineItem[] | undefined,
): BusinessLineItem[] | undefined {
  if (incoming?.length) return incoming;
  return existing?.length ? existing : undefined;
}

function mergeJob(existing: BusinessJob | undefined, incoming: BusinessJob): BusinessJob {
  const existingClient = existing?.client ? normalizeJobClient(existing.client) : null;
  const incomingClient = incoming.client ? normalizeJobClient(incoming.client) : null;

  let client = incomingClient;
  if (existingClient && !isPlaceholderClient(existingClient)) {
    if (!incomingClient || isPlaceholderClient(incomingClient)) {
      client = existingClient;
    } else if (incomingClient.length < existingClient.length) {
      client = existingClient;
    }
  }

  const lineItems = mergeLineItems(existing?.lineItems, incoming.lineItems);
  const service = incoming.service?.trim() || existing?.service || "";
  const amountHT =
    incoming.amountHT != null && incoming.amountHT > 0
      ? incoming.amountHT
      : lineItems?.length
        ? computeJobAmountHT({ ...incoming, lineItems, service, client: client ?? "" })
        : (existing?.amountHT ?? incoming.amountHT);

  return {
    client: client ?? "",
    service,
    amountHT,
    address: incoming.address?.trim() || existing?.address || null,
    category: incoming.category?.trim() || existing?.category || "Service",
    description: incoming.description?.trim() || existing?.description || service || null,
    lineItems,
  };
}

export function mergeExtractionDraft(
  existing: BusinessExtraction | null | undefined,
  incoming: BusinessExtraction,
): BusinessExtraction {
  if (!existing?.jobs?.length) {
    return { ...incoming, jobs: dedupeJobs(incoming.jobs) };
  }

  const incomingJobs = dedupeJobs(incoming.jobs);

  const jobs: BusinessJob[] = [];
  const maxLen = Math.max(existing.jobs.length, incomingJobs.length);

  for (let i = 0; i < maxLen; i++) {
    jobs.push(mergeJob(existing.jobs[i], incomingJobs[i] ?? incomingJobs[0]));
  }

  return {
    jobs: dedupeJobs(jobs),
    vatRate: incoming.vatRate ?? existing.vatRate,
    documentsToCreate:
      incoming.documentsToCreate.length > 0
        ? incoming.documentsToCreate
        : existing.documentsToCreate,
    confidence: Math.max(existing.confidence ?? 0, incoming.confidence ?? 0),
  };
}
