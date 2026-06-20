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

function createPageBreakRow(heightPx: number): HTMLTableRowElement {
  const tr = document.createElement("tr");
  tr.setAttribute("data-pdf-page-break", "true");
  const td = document.createElement("td");
  td.colSpan = 5;
  td.style.height = `${Math.max(0, Math.floor(heightPx))}px`;
  td.style.border = "none";
  td.style.padding = "0";
  td.style.background = "#ffffff";
  tr.appendChild(td);
  return tr;
}

async function buildPaginatedCloneForPdf(element: HTMLElement, pageHeightPx: number): Promise<HTMLElement> {
  const clone = element.cloneNode(true) as HTMLElement;
  clone.classList.add("info-job-document--export");

  // Render offscreen so we can measure row positions.
  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "-10000px";
  wrapper.style.top = "0";
  wrapper.style.width = `${element.offsetWidth}px`;
  wrapper.style.background = "#ffffff";
  wrapper.style.zIndex = "-1";
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

  try {
    const tbody = clone.querySelector<HTMLTableSectionElement>(".info-job-document__table tbody");
    if (!tbody) return clone;

    // Iterate rows and insert break rows so that no content is cut mid-row.
    let boundary = pageHeightPx;
    const docTop = clone.getBoundingClientRect().top;

    const rows = Array.from(tbody.querySelectorAll<HTMLTableRowElement>("tr")).filter(
      (row) => !row.hasAttribute("data-pdf-page-break"),
    );

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      // Rows are in the live DOM; after inserting a break, the layout changes, so re-measure every loop.
      const rect = row.getBoundingClientRect();
      const rowTop = rect.top - docTop;
      const rowBottom = rect.bottom - docTop;

      // Move boundary forward if we're already past it (e.g. big header).
      while (rowTop >= boundary) boundary += pageHeightPx;

      // If this row crosses the boundary, insert a spacer row before it to push it to next page.
      if (rowBottom > boundary + 1) {
        const padding = boundary - rowTop;
        // Avoid tiny spacers that don't help.
        if (padding > 8) {
          tbody.insertBefore(createPageBreakRow(padding), row);
        }
        boundary += pageHeightPx;
      }
    }

    return clone;
  } finally {
    // wrapper is removed by the caller after html2canvas; keep it for capture.
  }
}

export async function downloadDocumentPdf(
  element: HTMLElement,
  filename: string,
): Promise<void> {
  await waitForImages(element);

  try {
    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const pageHeightPx = element.offsetWidth * (pageHeight / pageWidth);

    const clone = await buildPaginatedCloneForPdf(element, pageHeightPx);
    const wrapper = clone.parentElement;
    await waitForImages(clone);

    const captureHeight = clone.scrollHeight;

    const canvas = await html2canvas(clone, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      width: clone.offsetWidth,
      height: captureHeight,
      windowWidth: clone.scrollWidth,
      windowHeight: captureHeight,
    });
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
    if (wrapper && wrapper.parentElement) wrapper.parentElement.removeChild(wrapper);
  } finally {
    // no-op: we export from a clone
  }
}
