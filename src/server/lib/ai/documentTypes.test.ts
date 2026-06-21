import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inferDocumentsFromMessage,
  resolveDocumentsToCreate,
} from "./documentTypes.ts";
import { dedupeJobs } from "./validation.ts";

describe("documentTypes", () => {
  it('infers quote and invoice from "devis et facture"', () => {
    const types = inferDocumentsFromMessage(
      "Salut, je veux générer un devis et une facture pour monsieur Mohamed Amin",
    );
    assert.deepEqual(types.sort(), ["invoice", "quote"]);
  });

  it("does not add delivery note when only devis + facture requested", () => {
    const types = inferDocumentsFromMessage("devis et facture pour Ahmed");
    assert.equal(types.includes("delivery_note"), false);
    assert.equal(types.length, 2);
  });

  it("resolveDocumentsToCreate keeps both types despite quote_creation intent", () => {
    const resolved = resolveDocumentsToCreate({
      intent: "quote_creation",
      entityDocTypes: ["quote", "invoice"],
      extractionDocTypes: ["quote", "invoice"],
      conversationText: "devis et facture pour Mohamed Amin, Iphone 14 à 4000 MAD HT",
    });
    assert.deepEqual(resolved.sort(), ["invoice", "quote"]);
  });

  it("picks up correction message asking for both documents", () => {
    const resolved = resolveDocumentsToCreate({
      intent: "unknown",
      extractionDocTypes: ["quote"],
      conversationText:
        "devis pour Mohamed\nJ'ai demandé les deux documents, le devis et la facture.",
    });
    assert.deepEqual(resolved.sort(), ["invoice", "quote"]);
  });
});

describe("dedupeJobs", () => {
  it("merges duplicate client rows from multi-document extraction", () => {
    const jobs = dedupeJobs([
      { client: "Mohamed Amin", service: "Iphone 14", amountHT: 4000 },
      { client: "Mohamed Amin", service: "Iphone 14", amountHT: 4000 },
    ]);
    assert.equal(jobs.length, 1);
    assert.equal(jobs[0].client, "Mohamed Amin");
  });
});
