import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEV_SEQUENCE_START,
  parseQuoteSequenceFromId,
  resolveNextDevisSequence,
} from "./counters.ts";

describe("parseQuoteSequenceFromId", () => {
  it("parses modern DEVIS ids", () => {
    assert.equal(parseQuoteSequenceFromId("DEVIS 0224-26"), 224);
    assert.equal(parseQuoteSequenceFromId("DEVIS 0225-26"), 225);
  });

  it("parses legacy DEV ids", () => {
    assert.equal(parseQuoteSequenceFromId("DEV-2026-225"), 225);
  });
});

describe("resolveNextDevisSequence", () => {
  it("starts at 225 when counter and existing quotes are empty", () => {
    assert.equal(resolveNextDevisSequence(null, 0), DEV_SEQUENCE_START);
    assert.equal(resolveNextDevisSequence(0, 0), DEV_SEQUENCE_START);
  });

  it("increments after 225", () => {
    assert.equal(resolveNextDevisSequence(225, 225), 226);
    assert.equal(resolveNextDevisSequence(226, 226), 227);
  });

  it("syncs from existing quote numbers in the database", () => {
    assert.equal(resolveNextDevisSequence(0, 224), 225);
    assert.equal(resolveNextDevisSequence(50, 224), 225);
    assert.equal(resolveNextDevisSequence(0, 300), 301);
  });
});
