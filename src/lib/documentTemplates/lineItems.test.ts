import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildTemplateLineItems,
  computeLineTotals,
  shouldUseStoredLineItems,
} from "./lineItems.ts";

describe("document line items", () => {
  it("uses stored single-line items with description", () => {
    const stored = [{ description: "Installation climatisation", quantity: 1, unitPrice: 1800, total: 1800 }];
    assert.equal(shouldUseStoredLineItems(stored, "Autre service", "quote"), true);
    const items = buildTemplateLineItems("Autre service", 0, "quote", stored);
    assert.equal(items.length, 1);
    assert.equal(items[0].label, "Installation climatisation");
    assert.equal(items[0].total, 1800);
  });

  it("preserves real qty/unitPrice on a single line even when its label matches the auto-derived service summary", () => {
    // Regression test: a manually-entered single line (qty 3 @ 199 MAD = 597 total) whose
    // description is the only line, so `service` (auto-derived by joining line
    // descriptions) is identical to this line's own description. This must NOT be
    // mistaken for a synthetic single-line summary and must not corrupt qty/unitPrice.
    const stored = [{ description: "Achat d'un cable 200m", quantity: 3, unitPrice: 199, total: 597 }];
    assert.equal(shouldUseStoredLineItems(stored, "Achat d'un cable 200m", "quote"), true);
    const items = buildTemplateLineItems("Achat d'un cable 200m", 597, "quote", stored);
    assert.equal(items.length, 1);
    assert.equal(items[0].quantity, 3);
    assert.equal(items[0].unitPrice, 199);
    assert.equal(items[0].total, 597);
  });

  it("preserves qty/unitPrice across multiple manually-entered lines with different values", () => {
    const stored = [
      { description: "Achat d'un cable 200m", quantity: 3, unitPrice: 199, total: 597 },
      { description: "Main d'oeuvre installation", quantity: 2, unitPrice: 350, total: 700 },
    ];
    const service = stored.map((item) => item.description).join(", ");
    assert.equal(shouldUseStoredLineItems(stored, service, "quote"), true);
    const items = buildTemplateLineItems(service, 1297, "quote", stored);
    assert.equal(items.length, 2);
    assert.equal(items[0].quantity, 3);
    assert.equal(items[0].unitPrice, 199);
    assert.equal(items[0].total, 597);
    assert.equal(items[1].quantity, 2);
    assert.equal(items[1].unitPrice, 350);
    assert.equal(items[1].total, 700);

    const totals = computeLineTotals(items, 0.2);
    assert.equal(totals.totalHT, 1297);
    assert.equal(totals.vat, 259.4);
    assert.equal(totals.totalTTC, 1556.4);
  });

  it("falls back to simple quote line when labor is not mentioned", () => {
    const stored = [{ description: "Climatisation", quantity: 1, unitPrice: 1800, total: 1800 }];
    assert.equal(shouldUseStoredLineItems(stored, "Climatisation", "quote"), false);
    const items = buildTemplateLineItems("Climatisation", 1800, "quote", stored);
    assert.equal(items.length, 1);
    assert.equal(items[0].label, "CLIMATISATION");
    assert.equal(items[0].total, 1800);
  });

  it("uses detailed quote template when labor is mentioned", () => {
    const items = buildTemplateLineItems(
      "Climatisation avec main d'oeuvre et déplacement",
      1800,
      "quote",
    );
    assert.match(items[0].label, /FOURNITURE ET POSE/);
    assert.match(items[0].label, /MAIN D'ŒUVRE/);
  });

  it("does not add labor line on invoice when labor is not mentioned", () => {
    const items = buildTemplateLineItems("Vente voiture", 500000, "invoice");
    assert.equal(items.length, 1);
    assert.equal(items[0].label, "VENTE VOITURE");
    assert.equal(items[0].total, 500000);
  });

  it("splits invoice lines when labor is mentioned", () => {
    const items = buildTemplateLineItems(
      "Installation avec main d'oeuvre et déplacement",
      1800,
      "invoice",
    );
    assert.equal(items.length, 3);
    assert.equal(items[2].label, "MAIN D'ŒUVRE ET DEPLAC");
  });

  it("uses stored delivery note lines with zero prices", () => {
    const stored = [
      { description: "Câble réseau", quantity: 2, unitPrice: 100, total: 200 },
      { description: "Fiche connecteur", quantity: 1, unitPrice: 50, total: 50 },
    ];
    assert.equal(shouldUseStoredLineItems(stored, "Livraison réseau", "delivery_note"), true);
    const items = buildTemplateLineItems("Livraison réseau", 0, "delivery_note", stored);
    assert.equal(items[0].unitPrice, 0);
    assert.equal(items[0].total, 0);
    assert.equal(items[0].quantity, 2);
  });

  it("builds a simple delivery note template without labor lines", () => {
    const items = buildTemplateLineItems("Maintenance clim", 0, "delivery_note");
    assert.equal(items.length, 1);
    assert.equal(items[0].label, "MAINTENANCE CLIM");
    assert.equal(items[0].unitPrice, 0);
    assert.equal(items[0].total, 0);
  });

  it("builds the full delivery note template when labor is mentioned", () => {
    const items = buildTemplateLineItems(
      "Maintenance clim avec main d'oeuvre et déplacement",
      0,
      "delivery_note",
    );
    assert.equal(items.length, 4);
    assert.equal(items[0].label, "FOURNITURE ET POSE");
    assert.equal(items[0].isSection, true);
    assert.equal(items[1].label, "MAINTENANCE CLIM AVEC MAIN D'OEUVRE ET DÉPLACEMENT");
    assert.equal(items[2].label, "MAIN D'OEUVRE DEPLACEMENT ET MANUTENTION");
    assert.equal(items[3].label, "FICHE CONNECTEUR");
  });

  it("falls back to simple delivery template for generic service line", () => {
    const stored = [{ description: "Maintenance clim", quantity: 1, unitPrice: 0, total: 0 }];
    assert.equal(shouldUseStoredLineItems(stored, "Maintenance clim", "delivery_note"), false);
    const items = buildTemplateLineItems("Maintenance clim", 0, "delivery_note", stored);
    assert.equal(items.length, 1);
    assert.equal(items[0].label, "MAINTENANCE CLIM");
  });

  it("computes VAT totals with two decimals", () => {
    const totals = computeLineTotals(
      [{ label: "Service", quantity: 1, unitPrice: 100.33, total: 100.33 }],
      0.2,
    );
    assert.equal(totals.totalHT, 100.33);
    assert.equal(totals.vat, 20.07);
    assert.equal(totals.totalTTC, 120.4);
  });

  it("computes VAT at 12% when specified", () => {
    const totals = computeLineTotals(
      [{ label: "Vente voiture", quantity: 1, unitPrice: 500000, total: 500000 }],
      0.12,
    );
    assert.equal(totals.totalHT, 500000);
    assert.equal(totals.vat, 60000);
    assert.equal(totals.totalTTC, 560000);
  });
});
