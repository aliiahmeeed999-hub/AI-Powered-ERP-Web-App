import type { BusinessExtraction, BusinessJob, BusinessLineItem } from "../openai.js";
import { formatJobAmountTTC } from "../openai.js";

export interface ValidationQuestion {
  field: string;
  question: string;
  jobIndex?: number;
  lineIndex?: number;
}

export interface ValidationResult {
  valid: boolean;
  normalizedDraft: BusinessExtraction;
  missingQuestions: ValidationQuestion[];
  validationErrors: string[];
}

const DOC_LABELS: Record<string, string> = {
  quote: "Devis",
  delivery_note: "Bon de livraison",
  invoice: "Facture",
};

const PLACEHOLDER_CLIENTS = new Set([
  "client general",
  "client général",
  "client generale",
  "general client",
  "unknown client",
  "client inconnu",
]);

const MALFORMED_CLIENT_PATTERNS = [
  /\bavec\s+\d+/i,
  /\b\d+\s+(clim|climatiseur|produit|article|unité|unite)/i,
  /\bpour\s+(?:le\s+)?(?:client|facture|devis)/i,
  /^(?:facture|devis|bon|livraison)\b/i,
  /\b(?:installation|climatisation|maintenance)\s+(?:clim|climatisation)/i,
];

export function normalizeJobClient(value: string | null | undefined): string {
  return (value ?? "").trim();
}

export function isPlaceholderClient(client: string | null | undefined): boolean {
  const normalized = normalizeJobClient(client).toLowerCase();
  if (!normalized) return true;
  return PLACEHOLDER_CLIENTS.has(normalized);
}

export function isMalformedClientName(client: string): boolean {
  const trimmed = normalizeJobClient(client);
  if (!trimmed || trimmed.length < 2) return true;
  if (isPlaceholderClient(trimmed)) return true;
  return MALFORMED_CLIENT_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function computeJobAmountHT(job: BusinessJob): number | null {
  if (job.lineItems?.length) {
    const total = job.lineItems.reduce(
      (sum, item) => sum + item.quantity * item.unitPrice,
      0,
    );
    return Math.round(total * 100) / 100;
  }
  return job.amountHT;
}

function jobDedupeKey(job: BusinessJob): string {
  const client = normalizeJobClient(job.client).toLowerCase();
  const service = job.service.trim().toLowerCase();
  const amount = computeJobAmountHT(job) ?? 0;
  return `${client}|${service}|${amount}`;
}

export function dedupeJobs(jobs: BusinessJob[]): BusinessJob[] {
  const seen = new Map<string, BusinessJob>();
  for (const job of jobs) {
    const key = jobDedupeKey(job);
    if (!seen.has(key)) seen.set(key, job);
  }
  return [...seen.values()];
}

function normalizeLineItem(item: BusinessLineItem): BusinessLineItem {
  return {
    product: (item.product ?? "").trim(),
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice),
    description: item.description?.trim() || null,
  };
}

function normalizeJob(job: BusinessJob): BusinessJob {
  const lineItems = job.lineItems?.length
    ? job.lineItems.map(normalizeLineItem)
    : undefined;
  const service =
    (job.service ?? "").trim() ||
    (lineItems?.length === 1 ? lineItems[0].product : "") ||
    "";
  const amountHT = computeJobAmountHT({
    ...job,
    service,
    lineItems,
  });

  return {
    client: normalizeJobClient(job.client),
    service,
    amountHT,
    address: job.address?.trim() || null,
    category: job.category?.trim() || "Service",
    description: job.description?.trim() || service || null,
    lineItems,
  };
}

function normalizeDocuments(documents: string[]): string[] {
  const allowed = new Set(["quote", "delivery_note", "invoice"]);
  return documents.filter((d) => allowed.has(d));
}

export function normalizeDraft(draft: BusinessExtraction): BusinessExtraction {
  return {
    jobs: dedupeJobs((draft.jobs ?? []).map(normalizeJob)),
    vatRate: draft.vatRate ?? 0.2,
    documentsToCreate: normalizeDocuments(draft.documentsToCreate ?? []),
    confidence: Math.max(0, Math.min(100, draft.confidence ?? 70)),
  };
}

function validateVatRate(rawVatRate: number | undefined): {
  vatRate: number;
  errors: string[];
  questions: ValidationQuestion[];
} {
  if (rawVatRate == null || Number.isNaN(rawVatRate)) {
    return { vatRate: 0.2, errors: [], questions: [] };
  }

  let asDecimal = rawVatRate;
  if (rawVatRate > 1) {
    asDecimal = rawVatRate / 100;
  }

  if (asDecimal < 0 || asDecimal > 1) {
    return {
      vatRate: rawVatRate,
      errors: ["Le taux de TVA doit être entre 0 % et 100 %."],
      questions: [
        {
          field: "vatRate",
          question: "Le taux de TVA indiqué est invalide. Quel taux souhaitez-vous appliquer (ex. 20 %, 12 %) ?",
        },
      ],
    };
  }

  return { vatRate: asDecimal, errors: [], questions: [] };
}

export function validateDraft(draft: BusinessExtraction): ValidationResult {
  const missingQuestions: ValidationQuestion[] = [];
  const validationErrors: string[] = [];

  const vatCheck = validateVatRate(draft.vatRate);
  validationErrors.push(...vatCheck.errors);
  missingQuestions.push(...vatCheck.questions);

  const normalizedDraft = normalizeDraft({
    ...draft,
    vatRate: vatCheck.errors.length > 0 ? draft.vatRate : vatCheck.vatRate,
  });

  if (normalizedDraft.documentsToCreate.length === 0) {
    validationErrors.push("Aucun type de document sélectionné.");
    missingQuestions.push({
      field: "documentsToCreate",
      question:
        "Quels documents souhaitez-vous créer ? (devis, bon de livraison, facture)",
    });
  }

  if (normalizedDraft.jobs.length === 0) {
    validationErrors.push("Aucun client ou prestation identifié.");
    missingQuestions.push({
      field: "jobs",
      question:
        "Pour quel client et quelle prestation souhaitez-vous générer les documents ? Indiquez le montant HT si possible.",
    });
  }

  normalizedDraft.jobs.forEach((job, index) => {
    const prefix =
      normalizedDraft.jobs.length > 1 ? `Client ${index + 1} — ` : "";

    if (!job.client || isPlaceholderClient(job.client) || isMalformedClientName(job.client)) {
      missingQuestions.push({
        field: "client",
        jobIndex: index,
        question: `${prefix}Quel est le nom du client ou de l'entreprise ?`,
      });
      if (job.client && isMalformedClientName(job.client) && !isPlaceholderClient(job.client)) {
        validationErrors.push(`${prefix}Le nom client « ${job.client} » semble incorrect.`);
      }
    }

    if (job.lineItems?.length) {
      job.lineItems.forEach((item, lineIndex) => {
        if (!item.product) {
          missingQuestions.push({
            field: "lineItem.product",
            jobIndex: index,
            lineIndex,
            question: `${prefix}Quel est le libellé du produit ou service (ligne ${lineIndex + 1}) ?`,
          });
        }
        if (item.quantity == null || Number.isNaN(item.quantity) || item.quantity <= 0) {
          validationErrors.push(`${prefix}La quantité doit être supérieure à 0.`);
          missingQuestions.push({
            field: "lineItem.quantity",
            jobIndex: index,
            lineIndex,
            question: `${prefix}Quelle est la quantité pour « ${item.product || "cette ligne"} » ?`,
          });
        }
        if (item.unitPrice == null || Number.isNaN(item.unitPrice) || item.unitPrice < 0) {
          validationErrors.push(`${prefix}Le prix unitaire ne peut pas être négatif.`);
          missingQuestions.push({
            field: "lineItem.unitPrice",
            jobIndex: index,
            lineIndex,
            question: `${prefix}Quel est le prix unitaire HT pour « ${item.product || "cette ligne"} » ?`,
          });
        }
      });
    } else {
      if (!job.service) {
        missingQuestions.push({
          field: "service",
          jobIndex: index,
          question: `${prefix}Quelle est la prestation ou le produit concerné ?`,
        });
      }

      if (job.amountHT == null || Number.isNaN(job.amountHT)) {
        missingQuestions.push({
          field: "amountHT",
          jobIndex: index,
          question: `${prefix}Quel est le montant HT en MAD pour « ${job.service || "cette prestation"} » ?`,
        });
      } else if (job.amountHT < 0) {
        validationErrors.push(`${prefix}Le montant HT ne peut pas être négatif.`);
        missingQuestions.push({
          field: "amountHT",
          jobIndex: index,
          question: `${prefix}Le montant indiqué est invalide. Quel est le montant HT correct en MAD ?`,
        });
      }
    }
  });

  const valid =
    missingQuestions.length === 0 && validationErrors.length === 0;

  return {
    valid,
    normalizedDraft,
    missingQuestions,
    validationErrors,
  };
}

export function buildConfirmationSummary(draft: BusinessExtraction): string {
  const vatPercent = Math.round((draft.vatRate ?? 0.2) * 100);
  const docLabels = draft.documentsToCreate
    .map((d) => DOC_LABELS[d] ?? d)
    .join(", ");

  const jobLines = draft.jobs.map((job, i) => {
    const prefix = draft.jobs.length > 1 ? `${i + 1}. ` : "";
    if (job.lineItems?.length) {
      const lines = job.lineItems
        .map(
          (item) =>
            `  - ${item.quantity} × ${item.product} @ ${item.unitPrice.toLocaleString("fr-FR")} MAD HT`,
        )
        .join("\n");
      const total = computeJobAmountHT(job) ?? 0;
      return `${prefix}**${job.client}**\n${lines}\nTotal HT : ${total.toLocaleString("fr-FR")} MAD`;
    }
    const amount =
      job.amountHT != null
        ? `${job.amountHT.toLocaleString("fr-FR")} MAD HT (${formatJobAmountTTC(job.amountHT, draft.vatRate)} TTC)`
        : "montant non spécifié";
    return `${prefix}**${job.client}** — ${job.service} — ${amount}`;
  });

  return [
    "Voici le récapitulatif avant création :",
    "",
    `Documents : ${docLabels}`,
    `TVA : ${vatPercent} %`,
    "",
    "Clients & prestations :",
    ...jobLines,
    "",
    "Confirmez-vous la création de ces documents ?",
  ].join("\n");
}

export function formatMissingQuestionsMessage(
  questions: ValidationQuestion[],
): string {
  if (questions.length === 0) {
    return "J'ai besoin de quelques précisions pour continuer.";
  }
  if (questions.length === 1) {
    return questions[0].question;
  }
  const numbered = questions.map((q, i) => `${i + 1}. ${q.question}`);
  return ["Il me manque quelques informations :", "", ...numbered].join("\n");
}

export function getUnfilledFields(draft: BusinessExtraction): Set<string> {
  const validation = validateDraft(draft);
  return new Set(validation.missingQuestions.map((q) => q.field));
}
