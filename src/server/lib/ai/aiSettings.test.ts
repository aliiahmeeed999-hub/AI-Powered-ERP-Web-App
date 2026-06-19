import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseAISettings } from "./aiSettings.ts";

describe("parseAISettings", () => {
  it("parses defaults when keys are missing", () => {
    const settings = parseAISettings({});
    assert.equal(settings.enabled, true);
    assert.equal(settings.autoValidation, true);
    assert.equal(settings.confidenceThreshold, 85);
    assert.equal(settings.voiceProcessing, true);
    assert.equal(settings.machineLearning, false);
  });

  it("respects explicit false and threshold bounds", () => {
    const settings = parseAISettings({
      aiEnabled: "false",
      aiAutoValidation: "false",
      aiConfidenceThreshold: "95",
      aiVoiceProcessing: "false",
      aiMachineLearning: "true",
    });
    assert.equal(settings.enabled, false);
    assert.equal(settings.autoValidation, false);
    assert.equal(settings.confidenceThreshold, 95);
    assert.equal(settings.voiceProcessing, false);
    assert.equal(settings.machineLearning, true);
  });

  it("clamps confidence threshold between 70 and 100", () => {
    assert.equal(parseAISettings({ aiConfidenceThreshold: "50" }).confidenceThreshold, 70);
    assert.equal(parseAISettings({ aiConfidenceThreshold: "120" }).confidenceThreshold, 100);
  });
});
