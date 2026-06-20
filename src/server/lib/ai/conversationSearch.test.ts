import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { similarityScore } from "./conversationSearch.ts";

describe("conversation search scoring", () => {
  it("scores exact client names highest", () => {
    assert.equal(similarityScore("InfoJob", "InfoJob"), 100);
  });

  it("scores partial company matches", () => {
    const score = similarityScore("InfoJob", "InfoJob SARL Casablanca");
    assert.ok(score >= 85);
  });

  it("returns zero for unrelated strings", () => {
    assert.equal(similarityScore("ABC", "XYZ Corp"), 0);
  });
});
