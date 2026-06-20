import { classifyIntentLocally } from "../src/server/lib/ai/intentClassifier.ts";
import { validateDraft } from "../src/server/lib/ai/validation.ts";
import { extractBusinessDataLocally } from "../src/server/lib/ai/localExtractor.ts";
import type { WorkflowState } from "../src/server/lib/ai/intentClassifier.ts";

const cases: Array<[string, WorkflowState, string]> = [
  ["bonjour", "idle", "greeting"],
  ["salam", "idle", "greeting"],
  ["hello", "idle", "greeting"],
  ["merci", "idle", "general_conversation"],
  ["comment ça marche ?", "idle", "help"],
  ["j'ai besoin d'aide", "idle", "help"],
  ["fais un devis", "idle", "quote_creation"],
  ["crée une facture", "idle", "invoice_creation"],
  ["cherche le client Ahmed", "idle", "client_search"],
  ["fais une facture", "idle", "invoice_creation"],
  ["facture pour Ahmed", "idle", "invoice_creation"],
  ["bonsoir je viens de terminer un chantier", "idle", "general_conversation|unknown"],
  ["fai un devi pour ahmed", "idle", "quote_creation|unknown"],
  ["facutre pour mohamed", "idle", "invoice_creation|unknown"],
  ["....", "idle", "unknown"],
  ["Ahmed", "collecting_client", "unknown"],
  ["4200", "collecting_details", "unknown"],
];

console.log("=== INTENT AUDIT ===");
for (const [msg, state, expected] of cases) {
  const r = classifyIntentLocally(msg, state);
  const ok = expected.split("|").includes(r.intent);
  console.log(`${ok ? "PASS" : "FAIL"} | "${msg}" | got=${r.intent} expected=${expected}`);
}

console.log("\n=== EXTRACTION: fais une facture ===");
const ext1 = extractBusinessDataLocally("fais une facture");
console.log(JSON.stringify(ext1, null, 2));

console.log("\n=== EXTRACTION: Ahmed 3 clim samsung 4200 facture ===");
const ext2 = extractBusinessDataLocally("Ahmed 3 clim samsung 4200 facture");
console.log(JSON.stringify(ext2, null, 2));

console.log("\n=== VALIDATION: VAT 150% ===");
const v1 = validateDraft({
  jobs: [{ client: "Ahmed", service: "clim", amountHT: 1000 }],
  documentsToCreate: ["invoice"],
  vatRate: 150,
  confidence: 80,
});
console.log("valid:", v1.valid, "errors:", v1.validationErrors);

console.log("\n=== VALIDATION: negative amount ===");
const v2 = validateDraft({
  jobs: [{ client: "Ahmed", service: "clim", amountHT: -5000 }],
  documentsToCreate: ["invoice"],
  confidence: 80,
});
console.log("valid:", v2.valid, "errors:", v2.validationErrors);

console.log("\n=== EXTRACTION SCENARIOS ===");
for (const p of [
  "facture pour Ahmed",
  "facture pour Ahmed avec 3 climatiseurs",
  "j'ai installé des clims chez Ahmed aujourd'hui fais les papiers",
  "devis pour installation climatisation",
  "stp fais moi un devis",
]) {
  const d = extractBusinessDataLocally(p);
  const v = validateDraft(d);
  console.log("---", p);
  console.log("client:", d.jobs[0]?.client, "| service:", d.jobs[0]?.service?.slice(0, 40), "| amount:", d.jobs[0]?.amountHT);
  console.log("missing:", v.missingQuestions.map((q) => q.field));
}

console.log("\n=== CLIENT GENERIQUE CHECK ===");
const generic = validateDraft(extractBusinessDataLocally("fais une facture"));
console.log("asks client?", generic.missingQuestions.some((q) => q.field === "client"));
console.log("client value:", generic.normalizedDraft.jobs[0]?.client);
