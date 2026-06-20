import ExcelJS from "exceljs";
import logoUrl from "@/assets/info-job-document-logo.png";
import type { InfoJobDocumentData } from "@/app/components/documents/InfoJobDocumentSheet";
import {
  DOCUMENT_FOOTER_DEFAULT,
  DOCUMENT_ISSUER_DEFAULTS,
  type CompanyProfile,
} from "./constants";
import {
  formatContactPhone,
  formatDocumentDate,
  formatDocumentDatePartial,
  getDocumentReference,
} from "./formatters";
import {
  buildTemplateLineItems,
  computeLineTotals,
  shouldUseStoredLineItems,
  type DocumentLineItem,
  type StoredLineItem,
} from "./lineItems";
import { amountToFrenchWords } from "./numberToFrench";

const FONT = "Arial";
const BORDER_COLOR: ExcelJS.Color = { argb: "FF111111" };
const IJS_BLUE: ExcelJS.Color = { argb: "FF4A86E8" };
const SECTION_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF8FAFC" },
};

/** French-style amounts: 4 999,90 */
const AMOUNT_FORMAT = "#\\ ##0,00";
const QTY_FORMAT = "#\\ ##0,00";

const COL = {
  CODE: 1,
  LIBELLE: 2,
  QTE: 3,
  UNIT: 4,
  TOTAL: 5,
} as const;

const LOGO_END_ROW = 4;
const META_START_ROW = 6;

// A4 portrait printable height is limited; we approximate pagination by points.
// Excel row height is in points (default ~15). We break before rows overflow.
const PAGE_CONTENT_HEIGHT_PT = 760;

let logoBufferPromise: Promise<ArrayBuffer> | null = null;

type RefLine = {
  text: string;
  bold?: boolean;
  underline?: boolean | "single";
  size?: number;
};

function rowHeightForFont(size: number, underline = false, lines = 1): number {
  const lineHeight = size * 1.45 + (underline ? 4 : 0);
  return Math.max(18, Math.ceil(lineHeight * lines + 6));
}

function applyRowHeights(sheet: ExcelJS.Worksheet, startRow: number, endRow: number, totalHeight: number) {
  const rowCount = endRow - startRow + 1;
  const height = Math.max(18, totalHeight / rowCount);
  for (let row = startRow; row <= endRow; row += 1) {
    sheet.getRow(row).height = height;
  }
}

function sanitizeFilename(value: string): string {
  return value.replace(/[<>:"/\\|?*]/g, "-").replace(/\s+/g, " ").trim();
}

export function buildDocumentExcelFilename(data: InfoJobDocumentData): string {
  const reference = getDocumentReference(data.type, data.id);
  return sanitizeFilename(`${reference} - ${data.client}.xlsx`);
}

async function loadLogoBuffer(): Promise<ArrayBuffer> {
  if (!logoBufferPromise) {
    logoBufferPromise = fetch(logoUrl).then((response) => response.arrayBuffer());
  }
  return logoBufferPromise;
}

function mediumBorder(): Partial<ExcelJS.Borders> {
  return {
    top: { style: "medium", color: BORDER_COLOR },
    left: { style: "medium", color: BORDER_COLOR },
    bottom: { style: "medium", color: BORDER_COLOR },
    right: { style: "medium", color: BORDER_COLOR },
  };
}

function thinBorder(): Partial<ExcelJS.Borders> {
  return {
    top: { style: "thin", color: BORDER_COLOR },
    left: { style: "thin", color: BORDER_COLOR },
    bottom: { style: "thin", color: BORDER_COLOR },
    right: { style: "thin", color: BORDER_COLOR },
  };
}

function sideBorder(): Partial<ExcelJS.Borders> {
  return {
    left: { style: "medium", color: BORDER_COLOR },
    right: { style: "medium", color: BORDER_COLOR },
  };
}

function setBorder(cell: ExcelJS.Cell, borders: Partial<ExcelJS.Borders>) {
  cell.border = borders;
}

function tableCellBorder(params: {
  row: number;
  col: number;
  topRow: number;
  bottomRow: number;
  headerRow: number;
}): Partial<ExcelJS.Borders> {
  const { row, col, topRow, bottomRow, headerRow } = params;
  const isTop = row === topRow;
  const isBottom = row === bottomRow;
  const isLeft = col === COL.CODE;
  const isRight = col === COL.TOTAL;

  const border: Partial<ExcelJS.Borders> = {
    top: { style: "thin", color: BORDER_COLOR },
    left: { style: "thin", color: BORDER_COLOR },
    bottom: { style: "thin", color: BORDER_COLOR },
    right: { style: "thin", color: BORDER_COLOR },
  };

  // Outer frame: medium
  if (isTop) border.top = { style: "medium", color: BORDER_COLOR };
  if (isBottom) border.bottom = { style: "medium", color: BORDER_COLOR };
  if (isLeft) border.left = { style: "medium", color: BORDER_COLOR };
  if (isRight) border.right = { style: "medium", color: BORDER_COLOR };

  // Header row separator: medium bottom
  if (row === headerRow) border.bottom = { style: "medium", color: BORDER_COLOR };

  return border;
}

function setFont(cell: ExcelJS.Cell, options: Partial<ExcelJS.Font> & { size?: number }) {
  cell.font = { name: FONT, size: 11, color: { argb: "FF111111" }, ...options };
}

function mergeAndStyle(
  sheet: ExcelJS.Worksheet,
  top: number,
  left: number,
  bottom: number,
  right: number,
  apply: (cell: ExcelJS.Cell) => void,
) {
  if (top !== bottom || left !== right) {
    sheet.mergeCells(top, left, bottom, right);
  }
  const cell = sheet.getCell(top, left);
  apply(cell);
  return cell;
}

function computeDocumentTotals(data: InfoJobDocumentData) {
  const isDeliveryNote = data.type === "delivery_note";
  const service = data.service?.trim() || "PRESTATION";
  const storedItems = data.lineItems as StoredLineItem[] | null | undefined;
  const usesStoredItems = shouldUseStoredLineItems(storedItems, service, data.type);

  const vatRate = isDeliveryNote
    ? 0.2
    : data.vatRate ??
      (data.amountHT && data.amountTTC && data.amountHT > 0
        ? Math.round(((data.amountTTC - data.amountHT) / data.amountHT) * 10000) / 10000
        : 0.2);

  const lineItems = buildTemplateLineItems(service, data.amountHT ?? 0, data.type, storedItems);
  const totals = computeLineTotals(lineItems, vatRate);

  let totalHT = isDeliveryNote ? 0 : usesStoredItems ? totals.totalHT : (data.amountHT ?? totals.totalHT);
  let vat = isDeliveryNote ? 0 : usesStoredItems ? totals.vat : Math.round(totalHT * vatRate * 100) / 100;
  let totalTTC = isDeliveryNote
    ? 0
    : usesStoredItems
      ? totals.totalTTC
      : (data.amountTTC ?? Math.round((totalHT + vat) * 100) / 100);

  if (!isDeliveryNote && data.amountHT != null && data.amountTTC != null && data.amountHT > 0) {
    totalHT = data.amountHT;
    totalTTC = data.amountTTC;
    vat = Math.round((totalTTC - totalHT) * 100) / 100;
  }

  return { lineItems, totalHT, vat, totalTTC, vatRate, isDeliveryNote };
}

function formatLabelForExcel(label: string): string {
  return label.replace(/\t/g, "  ").toUpperCase();
}

function writeAmountCell(cell: ExcelJS.Cell, value: number | null | undefined, emphasize = false) {
  if (value == null || Number.isNaN(value)) {
    cell.value = "";
  } else if (value === 0) {
    cell.value = 0;
    cell.numFmt = AMOUNT_FORMAT;
  } else {
    cell.value = value;
    cell.numFmt = AMOUNT_FORMAT;
  }
  cell.alignment = { horizontal: "right", vertical: "top", wrapText: true };
  setFont(cell, { bold: emphasize, size: emphasize ? 11.5 : 11 });
}

function configureSheetLayout(sheet: ExcelJS.Worksheet) {
  sheet.columns = [
    { width: 10.5 },
    { width: 44 },
    { width: 7.5 },
    // Wider right block to avoid clipping long city/date strings.
    { width: 18.5 },
    { width: 18.5 },
  ];
}

function addCenteredLogo(
  workbook: ExcelJS.Workbook,
  sheet: ExcelJS.Worksheet,
  logoBuffer: ArrayBuffer,
) {
  mergeAndStyle(sheet, 1, COL.CODE, LOGO_END_ROW, COL.TOTAL, () => {});

  const imageId = workbook.addImage({ buffer: logoBuffer, extension: "png" });
  sheet.addImage(imageId, {
    tl: { col: 1.05, row: 0.15 },
    ext: { width: 272, height: 100 },
  });

  for (let row = 1; row <= LOGO_END_ROW; row += 1) {
    sheet.getRow(row).height = row <= 3 ? 26 : 14;
  }
}

function addLeftLogo(
  workbook: ExcelJS.Workbook,
  sheet: ExcelJS.Worksheet,
  logoBuffer: ArrayBuffer,
) {
  mergeAndStyle(sheet, 1, COL.CODE, 3, 3, () => {});

  const imageId = workbook.addImage({ buffer: logoBuffer, extension: "png" });
  sheet.addImage(imageId, {
    tl: { col: 0.15, row: 0.1 },
    ext: { width: 220, height: 86 },
  });

  sheet.getRow(1).height = 24;
  sheet.getRow(2).height = 24;
  sheet.getRow(3).height = 20;
}

function writeClientBlock(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  client: string,
  clientIce: string,
): number {
  let row = startRow;

  mergeAndStyle(sheet, row, COL.CODE, row, COL.LIBELLE, (cell) => {
    cell.value = {
      richText: [
        { font: { name: FONT, size: 11, bold: true }, text: "CLIENT: " },
        { font: { name: FONT, size: 11, underline: true }, text: client },
      ],
    };
    cell.alignment = { vertical: "top", wrapText: false };
  });
  sheet.getRow(row).height = rowHeightForFont(11, true);
  row += 1;

  if (clientIce) {
    mergeAndStyle(sheet, row, COL.CODE, row, COL.LIBELLE, (cell) => {
      cell.value = {
        richText: [
          { font: { name: FONT, size: 11, bold: true }, text: "ICE: " },
          { font: { name: FONT, size: 11, underline: true }, text: clientIce },
        ],
      };
      cell.alignment = { vertical: "top", wrapText: false };
    });
    sheet.getRow(row).height = rowHeightForFont(11, true);
    row += 1;
  }

  return row - 1;
}

function writeRefBox(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  lines: RefLine[],
): number {
  const contentHeight = lines.reduce(
    (sum, line) => sum + rowHeightForFont(line.size ?? 10.5, Boolean(line.underline)),
    0,
  );
  const rowSpan = Math.max(lines.length + 1, 5);
  const endRow = startRow + rowSpan - 1;

  mergeAndStyle(sheet, startRow, COL.UNIT, endRow, COL.TOTAL, (cell) => {
    cell.value = {
      richText: lines.map((line, index) => ({
        font: {
          name: FONT,
          size: line.size ?? 10.5,
          bold: line.bold ?? false,
          underline: line.underline ?? false,
          color: { argb: "FF111111" },
        },
        text: index < lines.length - 1 ? `${line.text}\n` : line.text,
      })),
    };
    // Important: allow wrapping/shrinking inside the ref box.
    // Otherwise Excel may visually clip long strings (e.g. "CASABLANCA. LE: 20/06/2026").
    cell.alignment = {
      horizontal: "center",
      vertical: "center",
      wrapText: true,
      shrinkToFit: true,
    };
    setBorder(cell, mediumBorder());
  });

  applyRowHeights(sheet, startRow, endRow, contentHeight + 8);
  return endRow;
}

function buildRefLines(
  data: InfoJobDocumentData,
  documentRef: string,
  documentDate: string,
  issuerCity: string,
  issuerContact: string,
  issuerPhone: string,
): RefLine[] {
  const lines: RefLine[] = [
    { text: documentRef, bold: true, underline: "single", size: 12 },
    { text: `${issuerCity}. LE: ${documentDate}`, size: 10.5 },
    ...(data.type === "invoice" && data.dueDate
      ? [{ text: `ÉCHÉANCE: ${formatDocumentDate(data.dueDate)}`, size: 10.5 }]
      : []),
    { text: issuerContact, bold: true, underline: "single", size: 10.5 },
    { text: `CONTACT. ${issuerPhone}`, bold: true, underline: "single", size: 10.5 },
  ];

  return lines;
}

function writeTableHeader(sheet: ExcelJS.Worksheet, row: number) {
  const headers = [
    { col: COL.CODE, text: "CODE" },
    { col: COL.LIBELLE, text: "LIBELLE" },
    { col: COL.QTE, text: "QTE" },
    { col: COL.UNIT, text: "Prix\nunit ht" },
    { col: COL.TOTAL, text: "Total\nht" },
  ];

  headers.forEach(({ col, text }) => {
    const cell = sheet.getCell(row, col);
    cell.value = text;
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    setFont(cell, { bold: true, size: 10 });
    // Borders are applied later once we know table bottom row
  });

  sheet.getRow(row).height = 34;
}

function writeLineItemRow(sheet: ExcelJS.Worksheet, row: number, item: DocumentLineItem) {
  const codeCell = sheet.getCell(row, COL.CODE);
  codeCell.value = item.code ?? "";
  codeCell.alignment = { horizontal: "center", vertical: "top", wrapText: true };

  const labelCell = sheet.getCell(row, COL.LIBELLE);
  labelCell.value = formatLabelForExcel(item.label);
  labelCell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
  setFont(labelCell, { size: 10, bold: item.isSection });
  if (item.isSection) labelCell.fill = SECTION_FILL;

  const qtyCell = sheet.getCell(row, COL.QTE);
  if (item.quantity != null) {
    qtyCell.value = item.quantity;
    qtyCell.numFmt = QTY_FORMAT;
  } else {
    qtyCell.value = "";
  }
  qtyCell.alignment = { horizontal: "center", vertical: "top", wrapText: true };

  const unitCell = sheet.getCell(row, COL.UNIT);
  writeAmountCell(unitCell, item.unitPrice ?? null);

  const totalCell = sheet.getCell(row, COL.TOTAL);
  writeAmountCell(totalCell, item.total ?? null);
}

function writeSpacerRow(sheet: ExcelJS.Worksheet, row: number) {
  // Empty space inside the table should keep the outer frame
  for (let col = COL.CODE; col <= COL.TOTAL; col += 1) {
    const cell = sheet.getCell(row, col);
    cell.value = "";
    cell.alignment = { horizontal: "left", vertical: "top" };
    // Borders are applied later once we know table bottom row
  }
  sheet.getRow(row).height = 110;
}

function writeTotalRow(
  sheet: ExcelJS.Worksheet,
  row: number,
  label: string,
  amount: number,
  emphasize = false,
) {
  mergeAndStyle(sheet, row, COL.CODE, row, COL.QTE, (cell) => {
    cell.value = "";
    setBorder(cell, mediumBorder());
  });

  const labelCell = sheet.getCell(row, COL.UNIT);
  labelCell.value = label;
  labelCell.alignment = { horizontal: "left", vertical: "middle" };
  setFont(labelCell, { bold: true, size: emphasize ? 11.5 : 11 });
  setBorder(labelCell, mediumBorder());

  const valueCell = sheet.getCell(row, COL.TOTAL);
  writeAmountCell(valueCell, amount, emphasize);
  setBorder(valueCell, mediumBorder());
  sheet.getRow(row).height = rowHeightForFont(emphasize ? 11.5 : 11, emphasize);
}

export async function buildDocumentWorkbook(
  data: InfoJobDocumentData,
  company: CompanyProfile,
  logoBuffer: ArrayBuffer,
): Promise<ExcelJS.Workbook> {
  const { lineItems, totalHT, vat, totalTTC, vatRate, isDeliveryNote } = computeDocumentTotals(data);
  const documentRef = getDocumentReference(data.type, data.id);
  const documentDate = isDeliveryNote
    ? formatDocumentDatePartial(data.date)
    : formatDocumentDate(data.date);
  const clientIce = data.clientIce?.trim() || company.defaultClientIce?.trim() || "";
  const footerText = company.footer?.trim() || DOCUMENT_FOOTER_DEFAULT;
  const issuerCity = DOCUMENT_ISSUER_DEFAULTS.city;
  const issuerContact = DOCUMENT_ISSUER_DEFAULTS.contact;
  const issuerPhone = formatContactPhone(DOCUMENT_ISSUER_DEFAULTS.phone);
  const vatPercentLabel = Number.isInteger(vatRate * 100)
    ? String(vatRate * 100)
    : String(Math.round(vatRate * 1000) / 10).replace(/\.0$/, "");
  const refLines = buildRefLines(data, documentRef, documentDate, issuerCity, issuerContact, issuerPhone);

  const workbook = new ExcelJS.Workbook();
  workbook.creator = company.name?.trim() || "INFO JOB SERVICE";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Document", {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.45,
        right: 0.45,
        top: 0.45,
        bottom: 0.45,
        header: 0.2,
        footer: 0.2,
      },
    },
  });

  configureSheetLayout(sheet);

  let tableStartRow: number;

  if (isDeliveryNote) {
    addLeftLogo(workbook, sheet, logoBuffer);
    const refEnd = writeRefBox(sheet, 1, refLines);
    const clientEnd = writeClientBlock(sheet, META_START_ROW, data.client, clientIce);
    tableStartRow = Math.max(refEnd, clientEnd) + 2;
  } else {
    addCenteredLogo(workbook, sheet, logoBuffer);
    const clientEnd = writeClientBlock(sheet, META_START_ROW, data.client, clientIce);
    const refEnd = writeRefBox(sheet, META_START_ROW, refLines);
    tableStartRow = Math.max(clientEnd, refEnd) + 2;
  }

  let row = tableStartRow;
  const applyTableBordersForSegment = (segmentHeaderRow: number, segmentBottomRow: number) => {
    for (let r = segmentHeaderRow; r <= segmentBottomRow; r += 1) {
      for (let c = COL.CODE; c <= COL.TOTAL; c += 1) {
        const cell = sheet.getCell(r, c);
        cell.border = tableCellBorder({
          row: r,
          col: c,
          topRow: segmentHeaderRow,
          bottomRow: segmentBottomRow,
          headerRow: segmentHeaderRow,
        });
      }
    }
  };

  // Write a paginated table that continues on the next page without cutting.
  let segmentHeaderRow = row;
  writeTableHeader(sheet, segmentHeaderRow);
  row += 1;

  let pageUsedHeight = (sheet.getRow(segmentHeaderRow).height ?? 15) as number;
  let segmentBottomRow = segmentHeaderRow;

  for (const item of lineItems) {
    const lineCount = Math.max(1, item.label.split("\n").length);
    const nextHeight = rowHeightForFont(10, false, lineCount);

    // If the next row won't fit on this page, close the segment and start a new one.
    if (pageUsedHeight + nextHeight > PAGE_CONTENT_HEIGHT_PT) {
      applyTableBordersForSegment(segmentHeaderRow, segmentBottomRow);
      sheet.getRow(row).addPageBreak();

      // New page segment header
      segmentHeaderRow = row;
      writeTableHeader(sheet, segmentHeaderRow);
      row += 1;
      pageUsedHeight = (sheet.getRow(segmentHeaderRow).height ?? 15) as number;
      segmentBottomRow = segmentHeaderRow;
    }

    writeLineItemRow(sheet, row, item);
    sheet.getRow(row).height = nextHeight;
    pageUsedHeight += nextHeight;
    segmentBottomRow = row;
    row += 1;
  }

  // Spacer row should also not be cut; if it doesn't fit, move it to next page.
  const spacerHeight = 110;
  if (pageUsedHeight + spacerHeight > PAGE_CONTENT_HEIGHT_PT) {
    applyTableBordersForSegment(segmentHeaderRow, segmentBottomRow);
    sheet.getRow(row).addPageBreak();
    segmentHeaderRow = row;
    writeTableHeader(sheet, segmentHeaderRow);
    row += 1;
    pageUsedHeight = (sheet.getRow(segmentHeaderRow).height ?? 15) as number;
    segmentBottomRow = segmentHeaderRow;
  }

  const spacerRow = row;
  writeSpacerRow(sheet, spacerRow);
  sheet.getRow(spacerRow).height = spacerHeight;
  pageUsedHeight += spacerHeight;
  segmentBottomRow = spacerRow;
  row += 1;

  // Close final segment borders including spacer row
  applyTableBordersForSegment(segmentHeaderRow, segmentBottomRow);

  writeTotalRow(sheet, row, "TOTAL HT", totalHT);
  row += 1;
  writeTotalRow(sheet, row, `TVA ${vatPercentLabel}%`, vat);
  row += 1;
  writeTotalRow(sheet, row, "TOTAL TTC", totalTTC, true);
  row += 2;

  if (!isDeliveryNote && totalTTC > 0) {
    const closingLabel =
      data.type === "invoice"
        ? "Arrêter la présente facture à la somme de :"
        : "Arrêter le présent devis à la somme de :";

    mergeAndStyle(sheet, row, COL.CODE, row, COL.TOTAL, (cell) => {
      cell.value = closingLabel;
      cell.alignment = { horizontal: "left", vertical: "top", wrapText: false };
      setFont(cell, { bold: true, underline: true, size: 10.5 });
    });
    sheet.getRow(row).height = rowHeightForFont(10.5, true);
    row += 1;

    mergeAndStyle(sheet, row, COL.CODE, row, COL.TOTAL, (cell) => {
      cell.value = amountToFrenchWords(totalTTC);
      cell.alignment = { horizontal: "left", vertical: "top", wrapText: true };
      setFont(cell, { size: 10.5 });
    });
    sheet.getRow(row).height = rowHeightForFont(10.5, false, 2);
    row += 2;
  }

  mergeAndStyle(sheet, row, COL.CODE, row, COL.TOTAL, (cell) => {
    cell.value = footerText;
    cell.fill = { type: "pattern", pattern: "solid", fgColor: IJS_BLUE };
    cell.font = { name: FONT, size: 8.5, color: { argb: "FFFFFFFF" } };
    cell.alignment = { horizontal: "center", vertical: "center", wrapText: true };
  });
  sheet.getRow(row).height = Math.max(44, rowHeightForFont(8.5, false, 3));

  return workbook;
}

export async function downloadDocumentExcel(
  data: InfoJobDocumentData,
  company: CompanyProfile,
): Promise<void> {
  const logoBuffer = await loadLogoBuffer();
  const workbook = await buildDocumentWorkbook(data, company, logoBuffer);
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildDocumentExcelFilename(data);
  link.click();
  URL.revokeObjectURL(url);
}
