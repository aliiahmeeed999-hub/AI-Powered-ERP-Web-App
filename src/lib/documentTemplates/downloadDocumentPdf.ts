import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import type { InfoJobDocumentData } from "@/app/components/documents/InfoJobDocumentSheet";

import { getDocumentReference } from "./formatters";

function sanitizeFilename(value: string): string {
  return value.replace(/[<>:"/\\|?*]/g, "-").replace(/\s+/g, " ").trim();
}

export function buildDocumentFilename(data: InfoJobDocumentData): string {
  const reference = getDocumentReference(data.type, data.id);
  return sanitizeFilename(`${reference} - ${data.client}.pdf`);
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

  element.classList.add("info-job-document--export");
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });

  try {
    const captureHeight = element.scrollHeight;

    const canvas = await html2canvas(element, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      width: element.offsetWidth,
      height: captureHeight,
      windowWidth: element.scrollWidth,
      windowHeight: captureHeight,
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
    const pageOverflowTolerance = 2;

    if (imgHeight <= pageHeight + pageOverflowTolerance) {
      pdf.addImage(imgData, "JPEG", 0, 0, imgWidth, Math.min(imgHeight, pageHeight), undefined, "FAST");
    } else {
      let heightLeft = imgHeight;
      let position = 0;

      pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight, undefined, "FAST");
      heightLeft -= pageHeight;

      while (heightLeft > pageOverflowTolerance) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight, undefined, "FAST");
        heightLeft -= pageHeight;
      }
    }

    pdf.save(filename);
  } finally {
    element.classList.remove("info-job-document--export");
  }
}
