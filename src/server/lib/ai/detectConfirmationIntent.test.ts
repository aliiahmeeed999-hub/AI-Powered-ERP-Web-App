import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { detectConfirmationIntent, detectFullCancellation } from "./detectConfirmationIntent.ts";

describe("detectConfirmationIntent", () => {
  it("detects yes tokens", () => {
    assert.equal(detectConfirmationIntent("Oui"), "yes");
    assert.equal(detectConfirmationIntent("confirme"), "yes");
    assert.equal(detectConfirmationIntent("نعم"), "yes");
  });

  it("detects no tokens", () => {
    assert.equal(detectConfirmationIntent("Non"), "no");
    assert.equal(detectConfirmationIntent("modifier"), "no");
    assert.equal(detectConfirmationIntent("pas comme ça"), "no");
  });

  it("returns ambiguous for unclear replies", () => {
    assert.equal(detectConfirmationIntent("peut-être demain"), "ambiguous");
  });

  it("detects full cancellation phrases", () => {
    assert.equal(detectFullCancellation("annuler complètement"), true);
    assert.equal(detectConfirmationIntent("annuler complètement"), "ambiguous");
  });
});
