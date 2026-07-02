import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDocumentFooter,
  companyFromSettings,
} from "./constants.ts";

describe("buildDocumentFooter", () => {
  it("includes all legal fields when company settings are empty", () => {
    const footer = buildDocumentFooter(companyFromSettings({}));
    assert.match(footer, /INFO JOB SERVICE/);
    assert.match(footer, /26 AV MERS SULTAN/);
    assert.match(footer, /0674 96 45 45/);
    assert.match(footer, /CAPITAL: 100\.000/);
    assert.match(footer, /IF: 45873538/);
    assert.match(footer, /TP: 34173905/);
    assert.match(footer, /RC:465971 CASA/);
    assert.match(footer, /ICE : 002559179000020/);
    assert.match(footer, /EMAIL: infojobservice/);
    assert.match(footer, /CASABLANCA \/\//);
  });

  it("fills missing fields from defaults when only phone is configured", () => {
    const footer = buildDocumentFooter({ name: "", phone: "0674964545" });
    assert.match(footer, /26 AV MERS SULTAN/);
    assert.match(footer, /ICE : 002559179000020/);
  });
});
