import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, it } from "node:test";
import {
  DEV_SEQUENCE_START,
  nextDocumentNumber,
  parseQuoteSequenceFromId,
  resolveNextDevisSequence,
} from "./counters.ts";

const originalFixturePath = process.env.DOCUMENTS_FIXTURE_PATH;

afterEach(async () => {
  if (originalFixturePath === undefined) {
    delete process.env.DOCUMENTS_FIXTURE_PATH;
  } else {
    process.env.DOCUMENTS_FIXTURE_PATH = originalFixturePath;
  }
});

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

describe("nextDocumentNumber", () => {
  it("uses legacy fixture quotes when no database quotes exist", async () => {
    const tempDir = await mkdtemp(path.join(tmpdir(), "counters-"));
    const fixturePath = path.join(tempDir, "db.json");
    await writeFile(fixturePath, JSON.stringify({ quotes: [{ id: "DEV-2026-236" }] }));
    process.env.DOCUMENTS_FIXTURE_PATH = fixturePath;

    const db = {
      quote: {
        findMany: async () => [],
      },
      documentCounter: {
        findUnique: async () => null,
        upsert: async () => undefined,
      },
    };

    const yearShort = String(new Date().getFullYear()).slice(-2);
    const result = await nextDocumentNumber("org-1", "DEV", db as never);

    assert.equal(result, `DEVIS 0237-${yearShort}`);

    await rm(tempDir, { recursive: true, force: true });
  });
});
