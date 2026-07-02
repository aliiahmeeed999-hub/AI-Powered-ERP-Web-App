import fs from "fs";
import path from "path";
import { generateDocumentPdf } from "../src/server/lib/documents/pdfGenerator";

async function ensureDir(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

async function run() {
  const outDir = path.resolve(process.cwd(), "outputs", "samples");
  await ensureDir(outDir);

  const samples = [
    {
      type: "Invoice",
      id: "INV-0001",
      client: "CARREFOUR MARKET GAUTHIER",
      date: new Date().toISOString().slice(0, 10),
      companyName: "INFO JOB SERVICE",
      lineItems: [
        { description: "VENTE CLIMATISATION — 5000 MAD HT", quantity: 1, unitPrice: 5000, total: 5000 },
      ],
      amountHT: 5000,
      amountTTC: 6000,
      vatRate: 0.2,
      clientIce: "002559179000020",
    },
    {
      type: "Quote",
      id: "DEV-0001",
      client: "CLIENT EXEMPLE",
      date: new Date().toISOString().slice(0, 10),
      companyName: "INFO JOB SERVICE",
      lineItems: [
        { description: "PRESTATION A", quantity: 2, unitPrice: 1500, total: 3000 },
        { description: "PRESTATION B", quantity: 1, unitPrice: 2700, total: 2700 },
      ],
      amountHT: 5700,
      amountTTC: 6840,
      vatRate: 0.2,
      clientIce: "",
    },
    {
      type: "BL",
      id: "BL-0001",
      client: "CLIENT LIVRAISON",
      date: new Date().toISOString().slice(0, 10),
      companyName: "INFO JOB SERVICE",
      lineItems: [
        { description: "MARCHANDISE 1", quantity: 4, unitPrice: 290, total: 1160 },
        { description: "MARCHANDISE 2", quantity: 1, unitPrice: 1000, total: 1000 },
      ],
      amountHT: 2160,
      amountTTC: 0,
      vatRate: 0,
      clientIce: "",
      isDeliveryNote: true,
    },
    // Same devis as the reference sample (INFO JOB SERVICE - DEVIS 0224-26 CARREFOUR MARKET GAUTHIER).
    {
      type: "DEVIS",
      id: "0224-26",
      client: "CARREFOUR MARKET GAUTHIER",
      date: "2026-05-04",
      companyName: "INFO JOB SERVICE",
      clientIce: "00007852300008",
      lineItems: [
        { description: "DEMONTAGE DU CADRE EN FER AVEC LE GRILLAGE, DEMONTAGE DU L'ALUCOBOND DEMONTAGE DE L'ENSEIGNE SUSPENDU POUR DRESSAGE ET REMEISE EN ETAT", quantity: 1, unitPrice: 4000, total: 4000 },
        { description: "MAIN D'OEVRE ET MANUTENTION", quantity: 1, unitPrice: 1500, total: 1500 },
        { description: "HABILLAGE DES TUYAU D'EGOUT", quantity: 1, unitPrice: 3000, total: 3000 },
        { description: "CHANGEMENT DU ROBINET ET FIXATION", quantity: 1, unitPrice: 300, total: 300 },
        { description: "CHANGEMENT DU SECHE MAINS", quantity: 1, unitPrice: 3800, total: 3800 },
        { description: "CHANGEMENT DU LAVEMAIN A PEDAL", quantity: 1, unitPrice: 2700, total: 2700 },
        { description: "CHANGEMENT RIDEAU LANIER NOIR 3/2,5m", quantity: 1, unitPrice: 4800, total: 4800 },
        { description: "CHANGEMENT DU POSITION PRISE ELECTRIQUEELECTRI", quantity: 1, unitPrice: 400, total: 400 },
        { description: "BANDE CAOUTCHOUC POUR LES CAISSE CONTR L'HUMIDITE", quantity: 4, unitPrice: 290, total: 1160 },
        { description: "PREVENTIF DES CAISSE", quantity: 4, unitPrice: 500, total: 2000 },
        { description: "PORTE AVEC SERRUERE POUR CACHE LA PARTIE INFORMATIQUE ET ELECTRIQUE", quantity: 4, unitPrice: 1600, total: 6400 },
        { description: "CACHE REGULATEUR CHAMBRE FROID EN ALUMINIUM AVEC PLEXIGLASS ET SERRURE", quantity: 5, unitPrice: 1000, total: 5000 },
        { description: "TABLE GRANITE", quantity: 4, unitPrice: 600, total: 2400 },
      ],
      amountHT: 37460,
      amountTTC: 44952,
      vatRate: 0.2,
    },
    // Long devis (30 lines) to exercise multi-page pagination and the repeating footer/table header.
    {
      type: "DEVIS",
      id: "0225-26",
      client: "CLIENT MULTI-PAGE TEST",
      date: "2026-07-02",
      companyName: "INFO JOB SERVICE",
      clientIce: "00112233440000",
      lineItems: Array.from({ length: 30 }, (_, index) => ({
        description: `PRESTATION LIGNE ${index + 1} — DESCRIPTION DE TEST POUR VERIFIER LA PAGINATION SUR PLUSIEURS PAGES`,
        quantity: index + 1,
        unitPrice: 350,
        total: (index + 1) * 350,
      })),
      amountHT: Array.from({ length: 30 }, (_, index) => (index + 1) * 350).reduce((a, b) => a + b, 0),
      amountTTC: 0,
      vatRate: 0.2,
    },
  ];

  samples[samples.length - 1].amountTTC = Math.round(samples[samples.length - 1].amountHT * 1.2 * 100) / 100;

  for (const sample of samples) {
    try {
      const buffer = await generateDocumentPdf(sample as any);
      const filename = path.join(outDir, `${sample.type}-${sample.id}.pdf`.replace(/\s+/g, "_"));
      fs.writeFileSync(filename, buffer);
      console.log("Wrote:", filename);
    } catch (err) {
      console.error("Failed to generate:", sample, err);
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
