import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractBusinessDataLocally } from "./localExtractor.ts";

describe("localExtractor VAT", () => {
  it("parses 12% TVA from invoice prompt", () => {
    const result = extractBusinessDataLocally(
      "create an invoice for selling a car at 500000DH HT tva is 12% the client name is ali lamididi",
    );

    assert.equal(result.vatRate, 0.12);
    assert.equal(result.documentsToCreate.includes("invoice"), true);
    assert.equal(result.jobs[0]?.amountHT, 500000);
    assert.match(result.jobs[0]?.client.toLowerCase(), /ali lamididi/);
    assert.equal(result.jobs[0]?.category, "Véhicule");
    assert.ok(result.jobs[0]?.description && result.jobs[0].description.length > 0);
  });
});
