import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatAmountMad } from "./formatters.js";
import { filterChartSlices } from "../../lib/chartUtils.js";

describe("formatAmountMad", () => {
  it("formats MAD amounts with thousands separator", () => {
    assert.equal(formatAmountMad(1800), "1 800,00 MAD");
    assert.equal(formatAmountMad(125000), "125 000,00 MAD");
  });
});

describe("filterChartSlices", () => {
  it("removes zero-value slices to prevent overlapping labels", () => {
    const filtered = filterChartSlices([
      { name: "Succès", value: 2, color: "#10B981" },
      { name: "Échec", value: 0, color: "#EF4444" },
    ]);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]?.name, "Succès");
  });
});
