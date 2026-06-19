import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { inferCategoryFromService, resolveProductFields } from "../products/inferCategory.ts";

describe("inferCategoryFromService", () => {
  it("classifies vehicle sales as Véhicule", () => {
    assert.equal(inferCategoryFromService("Vente voiture"), "Véhicule");
  });

  it("classifies maintenance as Maintenance", () => {
    assert.equal(inferCategoryFromService("Maintenance climatisation"), "Maintenance");
  });

  it("defaults to Service", () => {
    assert.equal(inferCategoryFromService("Prestation INFO JOB"), "Service");
  });
});

describe("resolveProductFields", () => {
  it("uses API category and description when provided", () => {
    const fields = resolveProductFields({
      service: "Audit sécurité",
      amountHT: 2500,
      category: "Consultation",
      description: "Audit complet du réseau informatique",
    });

    assert.equal(fields.name, "Audit sécurité");
    assert.equal(fields.category, "Consultation");
    assert.equal(fields.description, "Audit complet du réseau informatique");
    assert.equal(fields.price, 2500);
  });
});
