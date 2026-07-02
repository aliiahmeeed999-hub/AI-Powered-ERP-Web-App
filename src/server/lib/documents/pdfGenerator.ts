import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";
import {
  amountToFrenchWords,
  buildDocumentFooter,
  DOCUMENT_ISSUER_DEFAULTS,
  formatContactPhone,
  formatDocumentAmount,
  formatDocumentDate,
  getDocumentReference,
  type DocumentCompanyOverrides,
} from "./documentFormatting.js";

const FOOTER_BLUE = "#4A86E8";

/** Mirrors DOCUMENT_TABLE_COLUMNS in src/lib/documentTemplates/documentTableLayout.ts. */
const COLUMN_PERCENT = {
  code: 12,
  libelle: 48,
  qte: 8,
  unit: 16,
  total: 16,
} as const;

export interface PdfLineItem {
  code?: string;
  description: string;
  quantity?: number | null;
  unitPrice?: number | null;
  total?: number | null;
  isSection?: boolean;
}

export interface PdfDocumentData {
  type: string;
  id: string;
  client: string;
  date: string;
  dueDate?: string;
  companyName: string;
  lineItems: PdfLineItem[];
  amountHT: number;
  amountTTC: number;
  vatRate?: number;
  service?: string;
  clientIce?: string;
  isDeliveryNote?: boolean;
  company?: DocumentCompanyOverrides;
}

type DocRefKind = "quote" | "invoice" | "delivery_note" | "generic";

function isDeliveryNoteDocument(data: PdfDocumentData): boolean {
  if (data.isDeliveryNote) return true;
  return data.type.toUpperCase().includes("LIVRAISON") || data.type === "BL";
}

function resolveDocRefKind(data: PdfDocumentData): DocRefKind {
  if (isDeliveryNoteDocument(data)) return "delivery_note";
  const upper = data.type.toUpperCase();
  if (upper.includes("FACTURE") || upper.includes("INVOICE")) return "invoice";
  if (upper.includes("DEVIS") || upper.includes("QUOTE")) return "quote";
  return "generic";
}

function resolveDocumentLogoPath(): string | null {
  const candidates = [
    path.join(process.cwd(), "src/server/assets/info-job-document-logo.png"),
    path.join(process.cwd(), "src/assets/info-job-document-logo.png"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }

  return null;
}

/** Reads width/height straight from the PNG IHDR chunk — pdfkit's image APIs aren't typed. */
function getPngAspectRatio(logoPath: string): number | null {
  try {
    const buffer = fs.readFileSync(logoPath);
    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    if (width > 0 && height > 0) return width / height;
  } catch {
    // fall through
  }
  return null;
}

export function generateDocumentPdf(data: PdfDocumentData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 36, size: "A4" });
    const chunks: Buffer[] = [];
    const deliveryNote = isDeliveryNoteDocument(data);
    const refKind = resolveDocRefKind(data);
    const logoPath = resolveDocumentLogoPath();
    const logoAspectRatio = logoPath ? getPngAspectRatio(logoPath) : null;

    const pageMargin = 36;
    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const contentWidth = pageWidth - pageMargin * 2;
    const contentLeft = pageMargin;
    const contentRight = pageWidth - pageMargin;
    const columnWidths = {
      code: Math.floor((contentWidth * COLUMN_PERCENT.code) / 100),
      libelle: Math.floor((contentWidth * COLUMN_PERCENT.libelle) / 100),
      qte: Math.floor((contentWidth * COLUMN_PERCENT.qte) / 100),
      unit: Math.floor((contentWidth * COLUMN_PERCENT.unit) / 100),
      total: 0,
    };
    columnWidths.total = contentWidth - columnWidths.code - columnWidths.libelle - columnWidths.qte - columnWidths.unit;
    const columnPositions = {
      code: contentLeft,
      libelle: contentLeft + columnWidths.code,
      qte: contentLeft + columnWidths.code + columnWidths.libelle,
      unit: contentLeft + columnWidths.code + columnWidths.libelle + columnWidths.qte,
      total: contentLeft + columnWidths.code + columnWidths.libelle + columnWidths.qte + columnWidths.unit,
    };
    const rowPadding = 6;
    const headerFontSize = 9.5;
    const bodyFontSize = 9.5;
    const totalsFontSize = 9.5;
    const footerHeight = 46;
    const spacerHeight = 40;
    const footerGap = 28; // breathing room reserved above the footer band (~10mm)
    const refBoxWidth = 190;
    const logoWidth = 150;
    // Mirrors --ijs-line / --ijs-line-strong in info-job-document-sheet.css so the emailed
    // PDF and the browser preview/download PDF use the same dark, bold grid weight.
    const gridLineWidth = 2;
    const strongLineWidth = 3;

    const documentRef = refKind === "generic" ? `${data.type.toUpperCase()} ${data.id}` : getDocumentReference(refKind, data.id);
    const formattedDate = formatDocumentDate(data.date) || data.date;
    const formattedDueDate = data.dueDate ? formatDocumentDate(data.dueDate) : "";
    const issuerContact = DOCUMENT_ISSUER_DEFAULTS.contact;
    const issuerPhone = formatContactPhone(DOCUMENT_ISSUER_DEFAULTS.phone);
    const footerText = buildDocumentFooter(data.company);
    const clientIce = data.clientIce?.trim();

    const closingLabel =
      refKind === "invoice"
        ? "Arrêter la présente facture à la somme de :"
        : refKind === "quote"
          ? "Arrêter le présent devis a la somme de :"
          : null;

    const amountHT = deliveryNote ? 0 : data.amountHT ?? 0;
    const amountTTC = deliveryNote ? 0 : data.amountTTC ?? 0;
    const vatRate = data.vatRate ?? (amountHT > 0 ? (amountTTC - amountHT) / amountHT : 0.2);
    const vatAmount = Math.round((amountTTC - amountHT) * 100) / 100;
    const vatLabel = Number.isInteger(vatRate * 100) ? `${vatRate * 100}` : `${Math.round(vatRate * 1000) / 10}`;

    function drawClientBlock(x: number, y: number, width: number): number {
      doc.font("Helvetica-Bold").fontSize(11).fillColor("#000000");
      const clientLine = `CLIENT: ${data.client}`;
      doc.text(clientLine, x, y, { width, underline: true });
      let nextY = y + doc.heightOfString(clientLine, { width }) + 3;
      if (clientIce) {
        const iceLine = `ICE: ${clientIce}`;
        doc.text(iceLine, x, nextY, { width, underline: true });
        nextY += doc.heightOfString(iceLine, { width }) + 3;
      }
      return nextY;
    }

    /** Draws "label ......... value" on one line, label regular weight (left), value bold (right). */
    function drawLabelValueLine(
      label: string,
      value: string,
      boxX: number,
      boxWidth: number,
      paddingX: number,
      rowY: number,
      valueUnderline: boolean,
    ) {
      doc.font("Helvetica").fontSize(10.5).fillColor("#000000");
      doc.text(label, boxX + paddingX, rowY, { lineBreak: false });

      doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#000000");
      const valueWidth = doc.widthOfString(value);
      const rightEdge = boxX + boxWidth - paddingX;
      doc.text(value, rightEdge - valueWidth, rowY, {
        width: valueWidth,
        underline: valueUnderline,
        lineBreak: false,
      });
    }

    function drawRefBox(x: number, y: number, width: number): number {
      const paddingX = 10;
      const paddingY = 8;
      const lineHeight = 15;

      const rows: Array<{ height: number; draw: (rowY: number) => void }> = [
        {
          height: lineHeight + 6,
          draw: (rowY) => {
            doc.font("Helvetica-Bold").fontSize(12).fillColor("#000000");
            const titleWidth = doc.widthOfString(documentRef);
            doc.text(documentRef, x + paddingX, rowY, { width: titleWidth, underline: true, lineBreak: false });
          },
        },
        {
          height: lineHeight,
          draw: (rowY) => {
            drawLabelValueLine(`${DOCUMENT_ISSUER_DEFAULTS.city}.`, `LE: ${formattedDate}`, x, width, paddingX, rowY, false);
          },
        },
      ];

      if (refKind === "invoice" && formattedDueDate) {
        rows.push({
          height: lineHeight,
          draw: (rowY) => {
            drawLabelValueLine("ÉCHÉANCE", formattedDueDate, x, width, paddingX, rowY, false);
          },
        });
      }

      rows.push(
        {
          height: lineHeight,
          draw: (rowY) => {
            doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#000000");
            doc.text(issuerContact, x + paddingX, rowY, { width: width - paddingX * 2, align: "right" });
          },
        },
        {
          height: lineHeight,
          draw: (rowY) => {
            drawLabelValueLine("CONTACT.", issuerPhone, x, width, paddingX, rowY, true);
          },
        },
      );

      const boxHeight = paddingY * 2 + rows.reduce((sum, row) => sum + row.height, 0);
      doc.lineWidth(gridLineWidth).strokeColor("#000000").rect(x, y, width, boxHeight).stroke();

      let rowY = y + paddingY;
      for (const row of rows) {
        row.draw(rowY);
        rowY += row.height;
      }

      return y + boxHeight;
    }

    function drawPageOneHeader(): number {
      let logoBottom = pageMargin;
      if (logoPath && logoAspectRatio) {
        const logoHeight = logoWidth / logoAspectRatio;
        doc.image(logoPath, contentLeft, pageMargin, { width: logoWidth });
        logoBottom = pageMargin + logoHeight;
      } else {
        doc.font("Helvetica-Bold").fontSize(16).fillColor("#000000");
        const name = data.companyName || "INFO JOB SERVICE";
        doc.text(name, contentLeft, pageMargin, { width: contentWidth - refBoxWidth - 16 });
        logoBottom = pageMargin + doc.heightOfString(name, { width: contentWidth - refBoxWidth - 16 }) + 6;
      }

      const clientBottom = drawClientBlock(contentLeft, logoBottom + 10, contentWidth - refBoxWidth - 16);
      const refBoxBottom = drawRefBox(contentRight - refBoxWidth, pageMargin, refBoxWidth);

      return Math.max(clientBottom, refBoxBottom) + 12;
    }

    function drawTableHeaderRow(y: number): number {
      doc.font("Helvetica-Bold").fontSize(headerFontSize).fillColor("#000000");
      const cells = [
        { text: "CODE", x: columnPositions.code, width: columnWidths.code },
        { text: "LIBELLE", x: columnPositions.libelle, width: columnWidths.libelle },
        { text: "QTE", x: columnPositions.qte, width: columnWidths.qte },
        { text: "Prix unit ht", x: columnPositions.unit, width: columnWidths.unit },
        { text: "Total ht", x: columnPositions.total, width: columnWidths.total },
      ];
      const rowHeight =
        Math.max(...cells.map((cell) => doc.heightOfString(cell.text, { width: cell.width - 4, align: "center" }))) +
        rowPadding * 2;
      const headerTop = y;
      const headerBottom = y + rowHeight;

      doc.lineWidth(gridLineWidth).strokeColor("#000000");
      doc.rect(contentLeft, headerTop, contentWidth, rowHeight).fillAndStroke("#FFFFFF", "#000000");
      doc.lineWidth(strongLineWidth).strokeColor("#000000").moveTo(contentLeft, headerBottom).lineTo(contentRight, headerBottom).stroke();
      doc.lineWidth(gridLineWidth);
      for (const x of [columnPositions.libelle, columnPositions.qte, columnPositions.unit, columnPositions.total]) {
        doc.moveTo(x, headerTop).lineTo(x, headerBottom).stroke();
      }

      doc.fillColor("#000000");
      for (const cell of cells) {
        doc.text(cell.text, cell.x + 2, headerTop + rowPadding, { width: cell.width - 4, align: "center" });
      }

      return headerBottom;
    }

    function measureRowHeight(row: PdfLineItem): number {
      const descriptionHeight = doc.heightOfString(row.description || "", {
        width: columnWidths.libelle - 4,
        align: "left",
      });
      return Math.max(descriptionHeight, bodyFontSize + 2) + rowPadding * 2;
    }

    function drawRow(row: PdfLineItem, y: number): number {
      const rowHeight = measureRowHeight(row);
      doc.font(row.isSection ? "Helvetica-Bold" : "Helvetica").fontSize(bodyFontSize).fillColor("#000000");
      doc.text(row.code ?? "", columnPositions.code + 2, y + rowPadding, { width: columnWidths.code - 4, align: "center" });
      doc.text(row.description || "", columnPositions.libelle + 2, y + rowPadding, {
        width: columnWidths.libelle - 4,
        align: "left",
      });
      if (!row.isSection) {
        doc.text(row.quantity != null ? String(row.quantity) : "", columnPositions.qte + 2, y + rowPadding, {
          width: columnWidths.qte - 4,
          align: "center",
        });
        doc.text(formatDocumentAmount(row.unitPrice), columnPositions.unit + 2, y + rowPadding, {
          width: columnWidths.unit - 4,
          align: "right",
        });
        doc.text(formatDocumentAmount(row.total), columnPositions.total + 2, y + rowPadding, {
          width: columnWidths.total - 4,
          align: "right",
        });
      }
      return rowHeight;
    }

    function drawVerticalLines(xs: number[], top: number, bottom: number) {
      if (bottom <= top) return;
      doc.lineWidth(gridLineWidth).strokeColor("#000000");
      for (const x of xs) {
        doc.moveTo(x, top).lineTo(x, bottom).stroke();
      }
    }

    function drawColumnGrid(top: number, bottom: number) {
      drawVerticalLines(
        [contentLeft, columnPositions.libelle, columnPositions.qte, columnPositions.unit, columnPositions.total, contentRight],
        top,
        bottom,
      );
    }

    function measureTotalsBoxHeight(): number {
      doc.font("Helvetica-Bold").fontSize(totalsFontSize);
      const rowHeight =
        Math.max(
          doc.heightOfString("TOTAL HT", { width: columnWidths.unit - 4, align: "center" }),
          doc.heightOfString(formatDocumentAmount(amountTTC), { width: columnWidths.total - 4, align: "right" }),
        ) +
        rowPadding * 2;
      return rowHeight * 3;
    }

    function drawTotalsBox(y: number): number {
      const totalsX = columnPositions.unit;
      const totalsWidth = columnWidths.unit + columnWidths.total;
      const rowHeight = measureTotalsBoxHeight() / 3;
      const boxHeight = rowHeight * 3;

      doc.lineWidth(gridLineWidth).strokeColor("#000000");
      doc.rect(totalsX, y, totalsWidth, boxHeight).stroke();
      doc.moveTo(totalsX + columnWidths.unit, y).lineTo(totalsX + columnWidths.unit, y + boxHeight).stroke();
      doc.moveTo(totalsX, y + rowHeight).lineTo(totalsX + totalsWidth, y + rowHeight).stroke();
      doc.moveTo(totalsX, y + rowHeight * 2).lineTo(totalsX + totalsWidth, y + rowHeight * 2).stroke();

      const rows: Array<[string, string]> = [
        ["TOTAL HT", formatDocumentAmount(amountHT)],
        [`TVA ${vatLabel}%`, formatDocumentAmount(vatAmount)],
        ["TOTAL TTC", formatDocumentAmount(amountTTC)],
      ];

      for (let index = 0; index < 3; index += 1) {
        const rowTop = y + index * rowHeight;
        doc.font("Helvetica-Bold").fontSize(totalsFontSize).fillColor("#000000");
        doc.text(rows[index][0], totalsX + 2, rowTop + rowPadding, { width: columnWidths.unit - 4, align: "center" });
        doc.text(rows[index][1], totalsX + columnWidths.unit + 2, rowTop + rowPadding, {
          width: columnWidths.total - 4,
          align: "right",
        });
      }

      return y + boxHeight;
    }

    function measureWordsHeight(): number {
      if (!closingLabel) return 0;
      doc.font("Helvetica-Bold").fontSize(10.5);
      const titleHeight = doc.heightOfString(closingLabel, { width: contentWidth });
      doc.font("Helvetica").fontSize(10.5);
      const bodyHeight = doc.heightOfString(amountToFrenchWords(amountTTC), { width: contentWidth });
      return titleHeight + bodyHeight + 6;
    }

    function drawWords(y: number): number {
      if (!closingLabel) return y;
      doc.font("Helvetica-Bold").fontSize(10.5).fillColor("#000000");
      doc.text(closingLabel, contentLeft, y, { width: contentWidth, underline: true });
      const afterTitle = y + doc.heightOfString(closingLabel, { width: contentWidth }) + 3;
      doc.font("Helvetica").fontSize(10.5).fillColor("#000000");
      const words = amountToFrenchWords(amountTTC);
      doc.text(words, contentLeft, afterTitle, { width: contentWidth });
      return afterTitle + doc.heightOfString(words, { width: contentWidth });
    }

    function addFooter() {
      const footerTop = pageHeight - pageMargin - footerHeight;
      doc.rect(pageMargin, footerTop, contentWidth, footerHeight).fill(FOOTER_BLUE);
      doc.fillColor("#FFFFFF").font("Helvetica").fontSize(7.5).text(footerText, pageMargin + 6, footerTop + 10, {
        width: contentWidth - 12,
        align: "center",
        lineGap: 1,
      });
    }

    function startContinuationPage(): number {
      doc.addPage();
      return pageMargin;
    }

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    let pageTop = drawPageOneHeader();
    let currentY = drawTableHeaderRow(pageTop);

    // The table header is only ever drawn once, on page 1 — continuation pages resume
    // directly with the next rows (no repeated header row).
    for (const item of data.lineItems) {
      const rowHeight = measureRowHeight(item);
      if (currentY + rowHeight > pageHeight - pageMargin - footerHeight) {
        drawColumnGrid(pageTop, currentY);
        addFooter();
        pageTop = startContinuationPage();
        currentY = pageTop;
      }

      drawRow(item, currentY);
      currentY += rowHeight;
    }

    if (deliveryNote) {
      drawColumnGrid(pageTop, currentY);
      addFooter();
      doc.end();
      return;
    }

    const totalsBoxHeight = measureTotalsBoxHeight();
    const wordsHeight = measureWordsHeight();
    const tailHeight = spacerHeight + totalsBoxHeight + (wordsHeight > 0 ? wordsHeight + 10 : 0) + footerGap;

    if (currentY + tailHeight > pageHeight - pageMargin - footerHeight) {
      drawColumnGrid(pageTop, currentY);
      addFooter();
      pageTop = startContinuationPage();
      currentY = pageTop;
    }

    drawColumnGrid(pageTop, currentY);
    const totalsTop = currentY + spacerHeight;
    drawVerticalLines([columnPositions.unit, columnPositions.total, contentRight], currentY, totalsTop + totalsBoxHeight);
    doc.lineWidth(gridLineWidth).strokeColor("#000000").moveTo(contentLeft, totalsTop).lineTo(columnPositions.unit, totalsTop).stroke();

    const totalsBottom = drawTotalsBox(totalsTop);
    drawWords(totalsBottom + 10);

    addFooter();
    doc.end();
  });
}
