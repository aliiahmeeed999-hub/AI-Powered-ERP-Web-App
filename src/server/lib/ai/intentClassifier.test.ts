import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  classifyIntentLocally,
  isDocumentIntent,
  resolveWorkflowStateFromValidation,
} from "./intentClassifier.ts";
import {
  isMalformedClientName,
  isPlaceholderClient,
  validateDraft,
  computeJobAmountHT,
} from "./validation.ts";
import { extractBusinessDataLocally } from "./localExtractor.ts";
import { mergeExtractionDraft } from "./draftMerge.ts";

describe("intentClassifier", () => {
  it('classifies "bonjour" as greeting in idle state', () => {
    const result = classifyIntentLocally("bonjour", "idle");
    assert.equal(result.intent, "greeting");
    assert.equal(isDocumentIntent(result.intent), false);
  });

  it('classifies "j\'ai besoin d\'aide" as help', () => {
    const result = classifyIntentLocally("j'ai besoin d'aide", "idle");
    assert.equal(result.intent, "help");
  });

  it('classifies typo "fai un devi pour ahmed" as quote with lower confidence', () => {
    const result = classifyIntentLocally("fai un devi pour ahmed", "idle");
    assert.equal(result.intent, "quote_creation");
    assert.ok(result.confidence < 0.92);
  });

  it('classifies typo "facutre pour mohamed" as invoice', () => {
    const result = classifyIntentLocally("facutre pour mohamed", "idle");
    assert.equal(result.intent, "invoice_creation");
  });

  it('treats "bonsoir je viens de terminer un chantier" as conversational not pure greeting', () => {
    const result = classifyIntentLocally("bonsoir je viens de terminer un chantier", "idle");
    assert.notEqual(result.intent, "greeting");
  });

  it('classifies "cherche le client Ahmed" as client_search', () => {
    const result = classifyIntentLocally("cherche le client Ahmed", "idle");
    assert.equal(result.intent, "client_search");
    assert.equal(result.entities.clientName?.toLowerCase(), "ahmed");
  });
});

describe("validation — data integrity", () => {
  it("rejects placeholder client Client Général", () => {
    assert.equal(isPlaceholderClient("Client Général"), true);
    const result = validateDraft({
      jobs: [{ client: "Client Général", service: "Audit", amountHT: 1000 }],
      documentsToCreate: ["invoice"],
      confidence: 70,
    });
    assert.equal(result.valid, false);
    assert.ok(result.missingQuestions.some((q) => q.field === "client"));
  });

  it("rejects malformed client with quantity words", () => {
    assert.equal(isMalformedClientName("Ahmed avec 3 climatiseurs"), true);
  });

  it("rejects VAT 150%", () => {
    const result = validateDraft({
      jobs: [{ client: "Ahmed", service: "clim", amountHT: 1000 }],
      documentsToCreate: ["invoice"],
      vatRate: 150,
      confidence: 80,
    });
    assert.equal(result.valid, false);
    assert.ok(result.validationErrors.some((e) => /TVA/i.test(e)));
  });

  it("rejects negative line item quantity", () => {
    const result = validateDraft({
      jobs: [
        {
          client: "Ahmed",
          service: "Clim",
          amountHT: null,
          lineItems: [{ product: "Clim LG", quantity: -2, unitPrice: 1000 }],
        },
      ],
      documentsToCreate: ["invoice"],
      confidence: 80,
    });
    assert.equal(result.valid, false);
    assert.ok(result.missingQuestions.some((q) => q.field === "lineItem.quantity"));
  });

  it("computes multi-line HT total", () => {
    const total = computeJobAmountHT({
      client: "Ahmed",
      service: "Produits",
      amountHT: null,
      lineItems: [
        { product: "Produit A", quantity: 1, unitPrice: 1000 },
        { product: "Produit B", quantity: 1, unitPrice: 1000 },
      ],
    });
    assert.equal(total, 2000);
  });

  it("fais une facture asks for client not placeholder", () => {
    const extracted = extractBusinessDataLocally("fais une facture");
    const result = validateDraft(extracted);
    assert.equal(isPlaceholderClient(extracted.jobs[0]?.client), true);
    assert.ok(result.missingQuestions.some((q) => q.field === "client"));
  });
});

describe("draft merge — slot filling", () => {
  it("preserves client when new extraction is empty", () => {
    const merged = mergeExtractionDraft(
      {
        jobs: [{ client: "Ahmed", service: "", amountHT: null }],
        documentsToCreate: ["quote"],
        confidence: 70,
      },
      {
        jobs: [{ client: "", service: "3 climatiseurs", amountHT: null, lineItems: [] }],
        documentsToCreate: ["quote"],
        confidence: 80,
      },
    );
    assert.equal(merged.jobs[0]?.client, "Ahmed");
    assert.match(merged.jobs[0]?.service ?? "", /climatiseur/i);
  });
});

describe("workflow state transitions", () => {
  it("moves to confirm_summary when draft is complete", () => {
    const validation = validateDraft({
      jobs: [{ client: "Ahmed", service: "3 climatiseurs", amountHT: 9000 }],
      documentsToCreate: ["quote"],
      confidence: 90,
    });
    assert.equal(validation.valid, true);
    assert.equal(resolveWorkflowStateFromValidation(validation, "collecting_products"), "confirm_summary");
  });
});
