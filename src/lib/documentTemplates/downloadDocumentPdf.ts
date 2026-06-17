import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import type { InfoJobDocumentData } from "@/app/components/documents/InfoJobDocumentSheet";

function sanitizeFilename(value: string): string {
  return value.replace(/[<>:"/\\|?*]/g, "-").replace(/\s+/g, " ").trim();
}

export function buildDocumentFilename(data: InfoJobDocumentData): string {
  const prefix =
    data.type === "quote" ? "DEVIS" : data.type === "invoice" ? "FA" : "BL";
  const reference = data.id.startsWith("DEVIS ") || data.id.startsWith("FA ")
    ? data.id
    : `${prefix} ${data.id}`;
  return sanitizeFilename(`INFO JOB SERVICE - ${reference} ${data.client}.pdf`);
}

async function waitForImages(element: HTMLElement): Promise<void> {
  const images = Array.from(element.querySelectorAll("img"));
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          img.onload = () => resolve();
          img.onerror = () => resolve();
        }),
    ),
  );
}

export async function downloadDocumentPdf(
  element: HTMLElement,
  filename: string,
): Promise<void> {
  await waitForImages(element);

  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
    width: element.offsetWidth,
    height: element.offsetHeight,
    windowWidth: element.scrollWidth,
    windowHeight: element.scrollHeight,
  });

  const pdf = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const imgWidth = pageWidth;
  const imgHeight = (canvas.height * pageWidth) / canvas.width;
  const imgData = canvas.toDataURL("image/jpeg", 0.98);

  let heightLeft = imgHeight;
  let position = 0;

  pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight, undefined, "FAST");
  heightLeft -= pageHeight;

  while (heightLeft > 0) {
    position = heightLeft - imgHeight;
    pdf.addPage();
    pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight, undefined, "FAST");
    heightLeft -= pageHeight;
  }

  pdf.save(filename);
}
