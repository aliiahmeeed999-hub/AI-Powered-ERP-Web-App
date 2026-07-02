import fs from "fs";
import path from "path";
import { buildDocumentWorkbook } from "../src/lib/documentTemplates/downloadDocumentExcel";
import { EMPTY_COMPANY } from "../src/lib/documentTemplates/constants";
import type { InfoJobDocumentData } from "../src/app/components/documents/InfoJobDocumentSheet";

async function run() {
  const logoPath = path.resolve(process.cwd(), "src/assets/info-job-document-logo.png");
  const logoBuffer = fs.readFileSync(logoPath).buffer;

  const rowCounts = [1, 3, 10, 25, 75, 150];
  const outDir = path.resolve(process.cwd(), "outputs", "excel-samples");
  fs.mkdirSync(outDir, { recursive: true });

  for (const count of rowCounts) {
    const data: InfoJobDocumentData = {
      type: "quote",
      id: `DEV-2026-${String(count).padStart(4, "0")}`,
      client: `CLIENT TEST ${count} LIGNES`,
      clientIce: "001234567000012",
      date: "2026-07-02",
      amountHT: count * 350,
      amountTTC: Math.round(count * 350 * 1.2 * 100) / 100,
      vatRate: 0.2,
      lineItems: Array.from({ length: count }, (_, i) => ({
        code: "",
        description: `PRESTATION LIGNE ${i + 1}`,
        quantity: 1,
        unitPrice: 350,
        total: 350,
      })),
    };

    const workbook = await buildDocumentWorkbook(data, EMPTY_COMPANY, logoBuffer);
    const sheet = workbook.worksheets[0];

    let headerRow = -1;
    let lastItemRow = -1;
    let totalHtRow = -1;
    let noRowExceeds60pt = true;
    const heightsAboveThreshold: Array<{ row: number; height: number }> = [];

    sheet.eachRow((row, rowNumber) => {
      const codeVal = row.getCell(1).value;
      const libelleVal = row.getCell(2).value;
      if (codeVal === "CODE" && libelleVal === "LIBELLE") {
        headerRow = rowNumber;
      }
      if (typeof libelleVal === "string" && libelleVal.startsWith("PRESTATION LIGNE")) {
        lastItemRow = Math.max(lastItemRow, rowNumber);
      }
      if (row.getCell(4).value === "TOTAL HT") {
        totalHtRow = rowNumber;
      }
      const h = row.height ?? 0;
      // Any row taller than 60pt for a plain short-text row would indicate a leftover
      // fixed-height spacer.
      if (h > 60 && rowNumber > headerRow && rowNumber <= (lastItemRow > 0 ? lastItemRow + 1 : rowNumber)) {
        noRowExceeds60pt = false;
        heightsAboveThreshold.push({ row: rowNumber, height: h });
      }
    });

    const gapRows = totalHtRow - lastItemRow - 1;
    console.log(
      `[${count} items] header=${headerRow} lastItem=${lastItemRow} TOTAL_HT=${totalHtRow} gapRows=${gapRows} totalSheetRows=${sheet.rowCount}`,
    );

    let failed = false;
    if (gapRows !== 0) {
      console.error(`  FAIL: expected TOTAL HT immediately after last item (gap=0), found gap of ${gapRows} row(s)`);
      failed = true;
    }
    if (!noRowExceeds60pt) {
      console.error(`  FAIL: found oversized row(s) between items and totals: ${JSON.stringify(heightsAboveThreshold)}`);
      failed = true;
    }
    if (failed) process.exitCode = 1;

    const outFile = path.join(outDir, `quote-${count}-items.xlsx`);
    await workbook.xlsx.writeFile(outFile);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
