import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatContactPhone, getDocumentReference } from "./formatters.ts";

describe("document formatters", () => {
  it("formats delivery note references", () => {
    assert.equal(getDocumentReference("delivery_note", "BL-2025-0001"), "BL 0001-25");
    assert.equal(getDocumentReference("delivery_note", "BL 0001-25"), "BL 0001-25");
  });

  it("keeps quote and invoice references unchanged", () => {
    assert.equal(getDocumentReference("quote", "DEV-2025-0001"), "DEVIS 0001-25");
    assert.equal(getDocumentReference("invoice", "FAC-2025-0001"), "FA 0001-25");
  });

  it("formats Moroccan mobile numbers with country code", () => {
    assert.equal(formatContactPhone("+212674964545"), "0674 96 45 45");
    assert.equal(formatContactPhone("0674964545"), "0674 96 45 45");
  });
});
