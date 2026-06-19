import fs from "fs";
import path from "path";
import PDFDocument from "pdfkit";

export interface PdfLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface PdfDocumentData {
  type: string;
  id: string;
  client: string;
  date: string;
  companyName: string;
  lineItems: PdfLineItem[];
  amountHT: number;
  amountTTC: number;
  vatRate?: number;
  service?: string;
  clientIce?: string;
  isDeliveryNote?: boolean;
}

function isDeliveryNoteDocument(data: PdfDocumentData): boolean {
  if (data.isDeliveryNote) return true;
  return data.type.toUpperCase().includes("LIVRAISON") || data.type === "BL";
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

export function generateDocumentPdf(data: PdfDocumentData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const chunks: Buffer[] = [];
    const deliveryNote = isDeliveryNoteDocument(data);
    const logoPath = resolveDocumentLogoPath();

    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    if (logoPath) {
      const pageWidth = doc.page.width;
      const logoWidth = 220;
      const logoX = (pageWidth - logoWidth) / 2;
      doc.image(logoPath, logoX, doc.y, { width: logoWidth });
      doc.moveDown(3);
    } else {
      doc.fontSize(18).text(data.companyName || "INFO JOB SERVICE", { align: "center" });
      doc.moveDown();
    }

    const title = deliveryNote ? "BL" : `${data.type} — ${data.id}`;
    doc.fontSize(14).text(title, { align: "center" });
    doc.moveDown();

    doc.fontSize(11);
    doc.text(`Client: ${data.client}`);
    if (data.clientIce?.trim()) doc.text(`ICE: ${data.clientIce.trim()}`);
    doc.text(`Date: ${data.date}`);
    if (!deliveryNote && data.service) doc.text(`Service: ${data.service}`);
    doc.moveDown();

    doc.fontSize(10).text("Description", 50, doc.y, { continued: true, width: 250 });
    doc.text("Qté", 310, doc.y - doc.currentLineHeight(), { continued: true, width: 50 });
    doc.text("P.U. HT", 370, doc.y - doc.currentLineHeight(), { continued: true, width: 70 });
    doc.text("Total HT", 450, doc.y - doc.currentLineHeight(), { width: 80 });
    doc.moveDown(0.5);

    for (const item of data.lineItems) {
      const y = doc.y;
      doc.text(item.description, 50, y, { width: 250 });
      doc.text(String(item.quantity), 310, y, { width: 50 });
      doc.text(item.unitPrice.toFixed(2), 370, y, { width: 70 });
      doc.text(item.total.toFixed(2), 450, y, { width: 80 });
      doc.moveDown();
    }

    doc.moveDown();
    const amountHT = deliveryNote ? 0 : data.amountHT;
    const amountTTC = deliveryNote ? 0 : data.amountTTC;
    const vatRate =
      data.vatRate ?? (amountHT > 0 ? (amountTTC - amountHT) / amountHT : 0.2);
    const vatPct = Number.isInteger(vatRate * 100) ? vatRate * 100 : Math.round(vatRate * 1000) / 10;
    doc.fontSize(11).text(`TOTAL HT: ${amountHT.toFixed(2)} MAD`, { align: "right" });
    doc.text(`TVA ${vatPct}%: ${(amountTTC - amountHT).toFixed(2)} MAD`, { align: "right" });
    doc.fontSize(12).text(`TOTAL TTC: ${amountTTC.toFixed(2)} MAD`, { align: "right" });

    doc.end();
  });
}
