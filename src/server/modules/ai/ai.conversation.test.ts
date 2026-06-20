import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildConfirmationSummary,
  formatMissingQuestionsMessage,
  validateDraft,
} from "../../lib/ai/validation.ts";
import type { BusinessExtraction } from "../../lib/openai.ts";

/**
 * Simulates the server-side multi-turn loop without DB/AI calls.
 */
function simulateTurn(draft: BusinessExtraction) {
  const validation = validateDraft(draft);
  if (!validation.valid) {
    return {
      step: "ask_missing_fields" as const,
      assistantMessage: formatMissingQuestionsMessage(validation.missingQuestions),
      readyToConfirm: false,
    };
  }
  return {
    step: "confirm_summary" as const,
    assistantMessage: buildConfirmationSummary(validation.normalizedDraft),
    readyToConfirm: true,
    draft: validation.normalizedDraft,
  };
}

describe("AI conversation confirm flow (integration-style)", () => {
  it("missing price → ask → confirm after amount provided", () => {
    const turn1 = simulateTurn({
      jobs: [{ client: "Société X", service: "Consulting", amountHT: null }],
      documentsToCreate: ["invoice"],
      confidence: 70,
    });
    assert.equal(turn1.step, "ask_missing_fields");
    assert.equal(turn1.readyToConfirm, false);
    assert.match(turn1.assistantMessage, /montant HT/i);

    const turn2 = simulateTurn({
      jobs: [{ client: "Société X", service: "Consulting", amountHT: 2500 }],
      documentsToCreate: ["invoice"],
      confidence: 85,
    });
    assert.equal(turn2.step, "confirm_summary");
    assert.equal(turn2.readyToConfirm, true);
    assert.match(turn2.assistantMessage, /Confirmez-vous/);
    assert.equal(turn2.draft?.jobs[0]?.amountHT, 2500);
  });

  it("requires documents before confirmation", () => {
    const turn = simulateTurn({
      jobs: [{ client: "Client A", service: "Service B", amountHT: 1000 }],
      documentsToCreate: [],
      confidence: 80,
    });
    assert.equal(turn.step, "ask_missing_fields");
    assert.match(turn.assistantMessage, /documents/i);
  });

  it("mixed-language extraction normalizes before confirm", () => {
    const turn = simulateTurn({
      jobs: [
        {
          client: "  ali lamididi  ",
          service: "بيع سيارة",
          amountHT: 500000,
        },
      ],
      documentsToCreate: ["invoice"],
      vatRate: 0.12,
      confidence: 90,
    });
    assert.equal(turn.readyToConfirm, true);
    assert.equal(turn.draft?.jobs[0]?.client, "ali lamididi");
    assert.equal(turn.draft?.vatRate, 0.12);
  });
});
