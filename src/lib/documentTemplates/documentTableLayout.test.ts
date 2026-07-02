import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DOCUMENT_SUMMARY_WIDTH_PERCENT,
  DOCUMENT_TABLE_COLUMNS,
  DOCUMENT_TABLE_EXCEL_WIDTHS,
} from "./documentTableLayout.ts";

describe("document table layout", () => {
  it("uses the shared grid column proportions", () => {
    assert.equal(DOCUMENT_TABLE_COLUMNS.code, 12);
    assert.equal(DOCUMENT_TABLE_COLUMNS.libelle, 48);
    assert.equal(DOCUMENT_TABLE_COLUMNS.qte, 8);
    assert.equal(DOCUMENT_TABLE_COLUMNS.unit, 16);
    assert.equal(DOCUMENT_TABLE_COLUMNS.total, 16);
  });

  it("keeps excel widths aligned with column proportions", () => {
    assert.deepEqual(DOCUMENT_TABLE_EXCEL_WIDTHS, [12, 48, 8, 16, 16]);
    const sum = DOCUMENT_TABLE_EXCEL_WIDTHS.reduce((acc, value) => acc + value, 0);
    assert.equal(sum, 100);
  });

  it("matches summary width to cols 4 and 5", () => {
    assert.equal(DOCUMENT_SUMMARY_WIDTH_PERCENT, 32);
  });
});
