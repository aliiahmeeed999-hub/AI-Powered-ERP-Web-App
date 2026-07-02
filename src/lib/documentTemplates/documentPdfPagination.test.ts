import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  blockCrossesPageEnd,
  computeCanvasSliceBoundaries,
  computePageBreakPadding,
  findCrossedPageBoundary,
  getPageEndForPosition,
  resolvePageBreakPadding,
  rowCrossesBoundary,
} from "./documentPdfPagination";

describe("document PDF pagination helpers", () => {
  const pageHeight = 1000;

  it("detects blocks and padding", () => {
    assert.equal(blockCrossesPageEnd(780, 250, pageHeight), true);
    assert.equal(computePageBreakPadding(780, pageHeight), 220);
    assert.equal(resolvePageBreakPadding(1000, pageHeight), 1000);
  });

  it("detects row straddling", () => {
    assert.equal(rowCrossesBoundary(980, 1020, 1000), true);
    assert.equal(findCrossedPageBoundary(980, 1020, pageHeight, 2500), 1000);
  });

  it("builds slice boundaries that avoid cutting rows", () => {
    const rows = [
      { top: 900, bottom: 980 },
      { top: 980, bottom: 1020 },
      { top: 1040, bottom: 1100 },
    ];
    assert.deepEqual(computeCanvasSliceBoundaries(2200, pageHeight, rows), [0, 980, 1980, 2200]);
  });

  it("reserves a footer band at the end of every page", () => {
    const reserved = 60;
    // Content boundary sits 60px before the true page end.
    assert.equal(getPageEndForPosition(500, pageHeight, reserved), 940);
    // A position already inside the reserved band pushes to the next page's boundary.
    assert.equal(getPageEndForPosition(950, pageHeight, reserved), 1940);
    // Exactly on the content boundary still advances (must be strictly greater than y).
    assert.equal(getPageEndForPosition(940, pageHeight, reserved), 1940);
  });

  it("pads content to stop before the reserved footer band", () => {
    const reserved = 60;
    assert.equal(resolvePageBreakPadding(500, pageHeight, reserved), 440);
    assert.equal(blockCrossesPageEnd(900, 50, pageHeight, reserved), true);
    assert.equal(blockCrossesPageEnd(800, 50, pageHeight, reserved), false);
  });
});
