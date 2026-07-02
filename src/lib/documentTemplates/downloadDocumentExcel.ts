import ExcelJS from "exceljs";
import logoUrl from "@/assets/info-job-document-logo.png";
import type { InfoJobDocumentData } from "@/app/components/documents/InfoJobDocumentSheet";
import {
  buildDocumentFooter,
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
import { DOCUMENT_TABLE_EXCEL_WIDTHS } from "./documentTableLayout";

const FONT = "Arial";
const BORDER_COLOR: ExcelJS.Color = { argb: "FF111111" };
const IJS_BLUE: ExcelJS.Color = { argb: "FF4A86E8" };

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

const LOGO_END_ROW = 3;
const META_START_ROW = 5;

let logoBufferPromise: Promise<ArrayBuffer> | null = null;

type RefLinePart = {
  text: string;
  bold?: boolean;
  underline?: boolean | "single";
};

type RefLine = {
  text?: string;
  parts?: RefLinePart[];
  bold?: boolean;
  underline?: boolean | "single";
  size?: number;
  align?: "left" | "center" | "right";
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

function setBorder(cell: ExcelJS.Cell, borders: Partial<ExcelJS.Borders>) {
  cell.border = borders;
}

function tableCellBorder(params: { row: number; col: number; headerRow: number }): Partial<ExcelJS.Borders> {
  const { row, headerRow } = params;
  const isHeader = row === headerRow;

  if (!isHeader) {
    return {
      left: { style: "medium", color: BORDER_COLOR },
      right: { style: "medium", color: BORDER_COLOR },
    };
  }

  return {
    top: { style: "medium", color: BORDER_COLOR },
    left: { style: "medium", color: BORDER_COLOR },
    bottom: { style: "medium", color: BORDER_COLOR },
    right: { style: "medium", color: BORDER_COLOR },
  };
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

/** Characters-per-line estimate for the LIBELLE column (48 width units, 10pt Arial,
 * uppercased — uppercase glyphs run wider, so this deliberately underestimates capacity
 * rather than risk clipping wrapped text under a too-short row). */
const LIBELLE_CHARS_PER_LINE = 42;

/** Estimates how many display lines LIBELLE text will actually wrap onto in Excel, so the
 * row height we set matches what Excel will render instead of just counting literal "\n"
 * characters (which misses ordinary long text that wraps with no explicit line break). */
function estimateWrappedLineCount(text: string, charsPerLine = LIBELLE_CHARS_PER_LINE): number {
  const segments = text.split("\n");
  return segments.reduce((total, segment) => {
    const trimmed = segment.trim();
    return total + (trimmed ? Math.max(1, Math.ceil(trimmed.length / charsPerLine)) : 1);
  }, 0);
}

function writeAmountCell(
  cell: ExcelJS.Cell,
  value: number | null | undefined,
  options: { emphasize?: boolean; size?: number } = {},
) {
  const { emphasize = false, size = emphasize ? 11.5 : 11 } = options;
  if (value == null || Number.isNaN(value)) {
    cell.value = "";
  } else if (value === 0) {
    cell.value = 0;
    cell.numFmt = AMOUNT_FORMAT;
  } else {
    cell.value = value;
    cell.numFmt = AMOUNT_FORMAT;
  }
  // Numeric columns never wrap — only LIBELLE does.
  cell.alignment = { horizontal: "right", vertical: "middle", wrapText: false };
  setFont(cell, { bold: emphasize, size });
}

function configureSheetLayout(sheet: ExcelJS.Worksheet) {
  sheet.columns = DOCUMENT_TABLE_EXCEL_WIDTHS.map((width) => ({ width }));
}

function addLeftLogo(
  workbook: ExcelJS.Workbook,
  sheet: ExcelJS.Worksheet,
  logoBuffer: ArrayBuffer,
) {
  mergeAndStyle(sheet, 1, COL.CODE, LOGO_END_ROW, COL.LIBELLE, () => {});

  const imageId = workbook.addImage({ buffer: logoBuffer, extension: "png" });
  sheet.addImage(imageId, {
    tl: { col: 0.05, row: 0.1 },
    ext: { width: 210, height: 82 },
  });

  for (let row = 1; row <= LOGO_END_ROW; row += 1) {
    sheet.getRow(row).height = row === 1 ? 28 : row === 2 ? 28 : 22;
  }
}

function writeClientBlock(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  client: string,
  clientIce: string,
): number {
  let row = startRow;

  mergeAndStyle(sheet, row, COL.CODE, row, COL.LIBELLE, (cell) => {
    cell.value = `CLIENT: ${client}`;
    cell.alignment = { vertical: "top", wrapText: false };
    setFont(cell, { bold: true, underline: true, size: 11 });
  });
  sheet.getRow(row).height = rowHeightForFont(11, true);
  row += 1;

  if (clientIce) {
    mergeAndStyle(sheet, row, COL.CODE, row, COL.LIBELLE, (cell) => {
      cell.value = `ICE: ${clientIce}`;
      cell.alignment = { vertical: "top", wrapText: false };
      setFont(cell, { bold: true, underline: true, size: 11 });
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
  let row = startRow;
  const boxStart = row;

  for (const line of lines) {
    mergeAndStyle(sheet, row, COL.UNIT, row, COL.TOTAL, (cell) => {
      if (line.parts?.length) {
        cell.value = {
          richText: line.parts.map((part) => ({
            font: {
              name: FONT,
              size: line.size ?? 10.5,
              bold: part.bold ?? false,
              underline: part.underline ?? false,
              color: { argb: "FF111111" },
            },
            text: part.text,
          })),
        };
      } else {
        cell.value = line.text ?? "";
        setFont(cell, {
          bold: line.bold ?? false,
          size: line.size ?? 10.5,
          underline: line.underline ?? false,
        });
      }

      const horizontal = line.align ?? "center";
      cell.alignment = {
        horizontal,
        vertical: "middle",
        wrapText: false,
        shrinkToFit: horizontal !== "center",
      };
    });
    sheet.getRow(row).height = rowHeightForFont(
      line.size ?? 10.5,
      Boolean(line.underline || line.parts?.some((part) => part.underline)),
    );
    row += 1;
  }

  const boxEnd = row - 1;
  for (let r = boxStart; r <= boxEnd; r += 1) {
    for (let c = COL.UNIT; c <= COL.TOTAL; c += 1) {
      const cell = sheet.getCell(r, c);
      cell.border = {
        top: { style: r === boxStart ? "medium" : "none", color: BORDER_COLOR },
        bottom: { style: r === boxEnd ? "medium" : "none", color: BORDER_COLOR },
        left: { style: "medium", color: BORDER_COLOR },
        right: { style: "medium", color: BORDER_COLOR },
      };
    }
  }

  return boxEnd;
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
    { text: documentRef, bold: true, underline: "single", size: 12, align: "left" },
    {
      parts: [{ text: `${issuerCity}.  ` }, { text: `LE: ${documentDate}`, bold: true }],
      size: 10.5,
      align: "right",
    },
    ...(data.type === "invoice" && data.dueDate
      ? [
          {
            parts: [{ text: "ÉCHÉANCE  " }, { text: formatDocumentDate(data.dueDate), bold: true }],
            size: 10.5,
            align: "right" as const,
          },
        ]
      : []),
    { text: issuerContact, bold: true, size: 10.5, align: "right" },
    {
      parts: [
        { text: "CONTACT.  " },
        { text: issuerPhone, bold: true, underline: "single" },
      ],
      size: 10.5,
      align: "right",
    },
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

/** Every cell in a line-item row shares the same font size (10) and only differs in
 * horizontal alignment (per column) and bold (section rows) — kept in one place so no
 * column can accidentally drift to a different font/size than the others. */
function writeLineItemRow(sheet: ExcelJS.Worksheet, row: number, item: DocumentLineItem) {
  const codeCell = sheet.getCell(row, COL.CODE);
  codeCell.value = item.code ?? "";
  // Numeric/short columns never wrap — only LIBELLE does.
  codeCell.alignment = { horizontal: "center", vertical: "middle", wrapText: false };
  setFont(codeCell, { size: 10, bold: item.isSection });

  const labelCell = sheet.getCell(row, COL.LIBELLE);
  labelCell.value = formatLabelForExcel(item.label);
  labelCell.alignment = { horizontal: "left", vertical: "middle", wrapText: true };
  setFont(labelCell, { size: 10, bold: item.isSection });

  const qtyCell = sheet.getCell(row, COL.QTE);
  if (item.quantity != null) {
    qtyCell.value = item.quantity;
    qtyCell.numFmt = QTY_FORMAT;
  } else {
    qtyCell.value = "";
  }
  qtyCell.alignment = { horizontal: "center", vertical: "middle", wrapText: false };
  setFont(qtyCell, { size: 10, bold: item.isSection });

  const unitCell = sheet.getCell(row, COL.UNIT);
  writeAmountCell(unitCell, item.unitPrice ?? null, { size: 10 });

  const totalCell = sheet.getCell(row, COL.TOTAL);
  writeAmountCell(totalCell, item.total ?? null, { size: 10 });
}


function writeAttachedSummaryRow(
  sheet: ExcelJS.Worksheet,
  row: number,
  label: string,
  amount: number,
  emphasize = false,
) {
  sheet.mergeCells(row, COL.CODE, row, COL.QTE);
  const gapCell = sheet.getCell(row, COL.CODE);
  gapCell.value = "";
  gapCell.border = {};

  const labelCell = sheet.getCell(row, COL.UNIT);
  labelCell.value = label;
  labelCell.alignment = { horizontal: "left", vertical: "middle" };
  setFont(labelCell, { bold: true, size: emphasize ? 11.5 : 11 });
  labelCell.border = mediumBorder();

  const valueCell = sheet.getCell(row, COL.TOTAL);
  writeAmountCell(valueCell, amount, { emphasize });
  valueCell.border = mediumBorder();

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
  const footerText = buildDocumentFooter(company);
  const issuerCity = DOCUMENT_ISSUER_DEFAULTS.city;
  const issuerContact = company.defaultContact?.trim() || DOCUMENT_ISSUER_DEFAULTS.contact;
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

  addLeftLogo(workbook, sheet, logoBuffer);
  const clientEnd = writeClientBlock(sheet, META_START_ROW, data.client, clientIce);
  const refEnd = writeRefBox(sheet, META_START_ROW, refLines);
  tableStartRow = Math.max(clientEnd, refEnd) + 2;

  let row = tableStartRow;
  const applyTableBorders = (bottomRow: number) => {
    for (let r = tableStartRow; r <= bottomRow; r += 1) {
      for (let c = COL.CODE; c <= COL.TOTAL; c += 1) {
        const cell = sheet.getCell(r, c);
        cell.border = tableCellBorder({ row: r, col: c, headerRow: tableStartRow });
      }
    }
  };

  // One header row, written once, followed by every line item with no manual page
  // breaks or re-inserted header — Excel's own print engine (fitToWidth:1,
  // fitToHeight:0 in pageSetup above) paginates a tall table across pages on its own
  // when printed, without needing a duplicate header anywhere in the worksheet data.
  writeTableHeader(sheet, tableStartRow);
  row += 1;

  for (const item of lineItems) {
    // Estimated from actual wrapping, not just literal "\n" count, so ordinary long
    // descriptions that Excel wraps get a correctly taller row instead of being clipped
    // to a 1-line-tall row while short descriptions stay at the standard height.
    const lineCount = estimateWrappedLineCount(formatLabelForExcel(item.label));
    writeLineItemRow(sheet, row, item);
    sheet.getRow(row).height = rowHeightForFont(10, false, lineCount);
    row += 1;
  }

  // No reserved/fixed-height spacer row — the table ends exactly at the last item, and
  // totals (or, for delivery notes, the table's own bottom edge) follow immediately.
  const lastItemRow = row - 1;
  applyTableBorders(lastItemRow);
  for (let col = COL.CODE; col <= COL.TOTAL; col += 1) {
    const cell = sheet.getCell(lastItemRow, col);
    const existing = cell.border ?? {};
    cell.border = {
      ...existing,
      bottom: { style: "medium", color: BORDER_COLOR },
    };
  }

  if (!isDeliveryNote) {
    writeAttachedSummaryRow(sheet, row, "TOTAL HT", totalHT);
    row += 1;
    writeAttachedSummaryRow(sheet, row, `TVA ${vatPercentLabel}%`, vat);
    row += 1;
    writeAttachedSummaryRow(sheet, row, "TOTAL TTC", totalTTC, true);
    row += 1;
  }
  row += 2;

  if (!isDeliveryNote && totalTTC > 0) {
    const closingLabel =
      data.type === "invoice"
        ? "Arrêter la présente facture à la somme de :"
        : "Arrêter le présent devis a la somme de :";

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
  sheet.getRow(row).height = Math.max(52, rowHeightForFont(8.5, false, 4));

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
