import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import logoUrl from "@/assets/info-job-document-logo.png";
import type { InfoJobDocumentData } from "@/app/components/documents/InfoJobDocumentSheet";

import {
  blockCrossesPageEnd,
  computeCanvasSliceBoundaries,
  findCrossedPageBoundary,
  getPageEndForPosition,
  resolvePageBreakPadding,
} from "./documentPdfPagination";
import { getDocumentReference } from "./formatters";

const FOOTER_SELECTOR = ".info-job-document__footer";

function sanitizeFilename(value: string): string {
  return value.replace(/[<>:"/\\|?*]/g, "-").replace(/\s+/g, " ").trim();
}

export function buildDocumentFilename(data: InfoJobDocumentData): string {
  const reference = getDocumentReference(data.type, data.id);
  return sanitizeFilename(`${reference} - ${data.client}.pdf`);
}

async function waitForLayout(): Promise<void> {
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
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

function imageToDataUrl(img: HTMLImageElement): string | null {
  if (!img.complete || img.naturalWidth <= 0) {
    return null;
  }

  try {
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) {
      return null;
    }
    context.drawImage(img, 0, 0);
    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}

/** Embed images as data URIs so html2canvas always captures them in the PDF clone. */
async function inlineImagesAsDataUrls(root: HTMLElement, sourceRoot?: HTMLElement): Promise<void> {
  const images = Array.from(root.querySelectorAll("img"));
  const sourceImages = sourceRoot ? Array.from(sourceRoot.querySelectorAll("img")) : [];

  await Promise.all(
    images.map(async (img, index) => {
      if (img.src.startsWith("data:")) {
        return;
      }

      const sourceImg = sourceImages[index];
      const fromLoaded = sourceImg ? imageToDataUrl(sourceImg) : null;
      if (fromLoaded) {
        img.src = fromLoaded;
        return;
      }

      try {
        const fetchUrl = img.classList.contains("info-job-document__logo") ? logoUrl : img.src;
        const response = await fetch(fetchUrl, { cache: "force-cache" });
        if (!response.ok) {
          return;
        }
        const blob = await response.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Failed to read image blob"));
          reader.readAsDataURL(blob);
        });
        img.src = dataUrl;
      } catch {
        const fallback = imageToDataUrl(img);
        if (fallback) {
          img.src = fallback;
        }
      }
    }),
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
  td.style.margin = "0";
  td.style.background = "#ffffff";
  tr.appendChild(td);
  return tr;
}

/** Clone of the legal footer used to stamp it at the bottom of every intermediate page. */
function cloneFooterStamp(footer: HTMLElement): HTMLElement {
  const clone = footer.cloneNode(true) as HTMLElement;
  clone.style.marginTop = "0";
  clone.setAttribute("data-pdf-footer-clone", "true");
  return clone;
}

function createFooterStampRow(footerClone: HTMLElement): HTMLTableRowElement {
  const tr = document.createElement("tr");
  tr.setAttribute("data-pdf-footer-stamp", "true");
  const td = document.createElement("td");
  td.colSpan = 5;
  td.style.border = "none";
  td.style.padding = "0";
  td.style.margin = "0";
  td.appendChild(footerClone);
  tr.appendChild(td);
  return tr;
}

function measureOffset(
  element: HTMLElement,
  docTop: number,
): { top: number; bottom: number; height: number } {
  const rect = element.getBoundingClientRect();
  const top = rect.top - docTop;
  const bottom = rect.bottom - docTop;
  return { top, bottom, height: bottom - top };
}

function findClosingBlockStart(clone: HTMLElement): HTMLElement | null {
  return (
    clone.querySelector<HTMLElement>(".info-job-document__spacer-row") ??
    clone.querySelector<HTMLElement>(".info-job-document__words") ??
    clone.querySelector<HTMLElement>(FOOTER_SELECTOR)
  );
}

function getPaginatedProductRows(tbody: HTMLTableSectionElement): HTMLTableRowElement[] {
  return Array.from(tbody.querySelectorAll<HTMLTableRowElement>("tr")).filter(
    (row) =>
      !row.classList.contains("info-job-document__spacer-row") &&
      !row.hasAttribute("data-pdf-page-break") &&
      !row.hasAttribute("data-pdf-footer-stamp"),
  );
}

/** Continuation pages resume directly with the next rows — the table header is only ever
 * drawn once, on page 1 (by design; see downloadDocumentPdf's caller for the rationale). */
function insertPageBreakBeforeRow(
  tbody: HTMLTableSectionElement,
  row: HTMLTableRowElement,
  paddingPx: number,
  footer: HTMLElement,
): void {
  if (paddingPx <= 0) {
    return;
  }

  tbody.insertBefore(createPageBreakRow(paddingPx), row);
  tbody.insertBefore(createFooterStampRow(cloneFooterStamp(footer)), row);
}

function createDocumentPagePad(heightPx: number): HTMLDivElement {
  const pad = document.createElement("div");
  pad.setAttribute("data-pdf-page-break", "true");
  pad.className = "info-job-document__pdf-page-pad";
  pad.style.height = `${Math.max(0, Math.floor(heightPx))}px`;
  pad.style.width = "100%";
  pad.style.background = "#ffffff";
  return pad;
}

function insertPageBreakBeforeElement(element: HTMLElement, paddingPx: number): void {
  if (paddingPx <= 0) {
    return;
  }
  element.parentElement?.insertBefore(createDocumentPagePad(paddingPx), element);
}

/** Used when a block (e.g. totals + amount-in-words) has to jump to the next page — the
 * page being left still needs its footer stamped at the bottom. */
function insertClosingBlockPageBreak(element: HTMLElement, paddingPx: number, footer: HTMLElement): void {
  if (paddingPx <= 0) {
    return;
  }
  insertPageBreakBeforeElement(element, paddingPx);
  element.parentElement?.insertBefore(cloneFooterStamp(footer), element);
}

async function ensureBlockFitsOnPage(
  insertBreak: (paddingPx: number) => void,
  measureTop: () => number,
  pageHeightPx: number,
  blockHeight: number,
  reservedEndPx = 0,
): Promise<void> {
  let safety = 0;
  let top = measureTop();

  while (blockCrossesPageEnd(top, blockHeight, pageHeightPx, reservedEndPx)) {
    insertBreak(resolvePageBreakPadding(top, pageHeightPx, reservedEndPx));
    await waitForLayout();
    top = measureTop();
    safety += 1;
    if (safety > 20) {
      break;
    }
  }
}

async function fixAllRowBoundaryCrossings(
  tbody: HTMLTableSectionElement,
  clone: HTMLElement,
  docTop: number,
  pageHeightPx: number,
  footer: HTMLElement,
  footerHeightPx: number,
): Promise<void> {
  let safety = 0;

  while (safety < 30) {
    let fixed = false;

    for (const row of getPaginatedProductRows(tbody)) {
      const { top, bottom } = measureOffset(row, docTop);
      const boundary = findCrossedPageBoundary(top, bottom, pageHeightPx, clone.scrollHeight, 4);
      if (boundary == null) {
        continue;
      }

      insertPageBreakBeforeRow(
        tbody,
        row,
        resolvePageBreakPadding(top, pageHeightPx, footerHeightPx),
        footer,
      );
      fixed = true;
      await waitForLayout();
      break;
    }

    if (!fixed) {
      return;
    }
    safety += 1;
  }
}

async function paginateTableBody(
  tbody: HTMLTableSectionElement,
  clone: HTMLElement,
  docTop: number,
  pageHeightPx: number,
  footer: HTMLElement,
  footerHeightPx: number,
): Promise<void> {
  const rows = getPaginatedProductRows(tbody);

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const isLastRow = i === rows.length - 1;
    let { top, bottom, height } = measureOffset(row, docTop);

    if (isLastRow) {
      const tailHeight = Math.max(0, measureOffset(footer, docTop).top - bottom);
      await ensureBlockFitsOnPage(
        (paddingPx) => insertPageBreakBeforeRow(tbody, row, paddingPx, footer),
        () => measureOffset(row, docTop).top,
        pageHeightPx,
        height + tailHeight,
        footerHeightPx,
      );
      continue;
    }

    let safety = 0;
    let pageEnd = getPageEndForPosition(top, pageHeightPx, footerHeightPx);

    while (findCrossedPageBoundary(top, bottom, pageHeightPx, clone.scrollHeight, 4) != null || bottom > pageEnd + 1) {
      insertPageBreakBeforeRow(
        tbody,
        row,
        resolvePageBreakPadding(top, pageHeightPx, footerHeightPx),
        footer,
      );
      await waitForLayout();
      ({ top, bottom, height } = measureOffset(row, docTop));
      pageEnd = getPageEndForPosition(top, pageHeightPx, footerHeightPx);
      safety += 1;
      if (safety > 20) {
        break;
      }
    }
  }

  await fixAllRowBoundaryCrossings(tbody, clone, docTop, pageHeightPx, footer, footerHeightPx);
}

async function ensureClosingBlockNotSplit(
  clone: HTMLElement,
  docTop: number,
  pageHeightPx: number,
  footer: HTMLElement,
  footerHeightPx: number,
  footerGapPx: number,
): Promise<void> {
  const closingStart = findClosingBlockStart(clone);
  if (!closingStart) {
    return;
  }

  const measureClosingTop = () => measureOffset(closingStart, docTop).top;
  // Height up to (but excluding) the footer — the footer's own space is reserved
  // separately via footerHeightPx and pinned to the page bottom afterwards.
  const closingHeight = Math.max(0, measureOffset(footer, docTop).top - measureClosingTop());

  // Reserve footerHeightPx (the footer band) plus footerGapPx (breathing room above it) so
  // the totals/words block never ends up flush against the footer.
  await ensureBlockFitsOnPage(
    (paddingPx) => insertClosingBlockPageBreak(closingStart, paddingPx, footer),
    measureClosingTop,
    pageHeightPx,
    closingHeight,
    footerHeightPx + footerGapPx,
  );
}

/** Pins the real (single) footer flush to the bottom margin of whichever page it lands
 * on, so it always sits in the same place — matching how it repeats on every other page. */
async function pinFooterToPageBottom(
  footer: HTMLElement,
  docTop: number,
  pageHeightPx: number,
  footerHeightPx: number,
): Promise<void> {
  const { top } = measureOffset(footer, docTop);
  const padding = resolvePageBreakPadding(top, pageHeightPx, footerHeightPx);
  insertPageBreakBeforeElement(footer, padding);
}

function collectTableRowRanges(
  clone: HTMLElement,
  docTop: number,
): Array<{ top: number; bottom: number }> {
  const rows = clone.querySelectorAll<HTMLElement>(
    ".info-job-document__table tbody tr:not(.info-job-document__spacer-row):not([data-pdf-page-break])",
  );

  return Array.from(rows).map((row) => {
    const { top, bottom } = measureOffset(row, docTop);
    return { top, bottom };
  });
}

function addCanvasPagesToPdf(
  pdf: jsPDF,
  canvas: HTMLCanvasElement,
  pageWidthMm: number,
  pageHeightMm: number,
  elementWidthPx: number,
  sliceBoundariesCssPx: number[],
): void {
  const scale = canvas.width / elementWidthPx;

  for (let pageIndex = 0; pageIndex < sliceBoundariesCssPx.length - 1; pageIndex += 1) {
    const sourceYCss = sliceBoundariesCssPx[pageIndex];
    const sliceHeightCss = sliceBoundariesCssPx[pageIndex + 1] - sourceYCss;
    if (sliceHeightCss <= 0) {
      continue;
    }

    const sourceY = Math.round(sourceYCss * scale);
    const sliceHeight = Math.min(Math.round(sliceHeightCss * scale), canvas.height - sourceY);
    if (sliceHeight <= 0) {
      continue;
    }

    const pageCanvas = document.createElement("canvas");
    pageCanvas.width = canvas.width;
    pageCanvas.height = sliceHeight;

    const context = pageCanvas.getContext("2d");
    if (!context) {
      throw new Error("Unable to prepare PDF page canvas");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    context.drawImage(
      canvas,
      0,
      sourceY,
      canvas.width,
      sliceHeight,
      0,
      0,
      canvas.width,
      sliceHeight,
    );

    if (pageIndex > 0) {
      pdf.addPage();
    }

    const renderedHeightMm = (sliceHeight * pageWidthMm) / pageCanvas.width;
    // PNG (lossless) instead of JPEG — a page of thin black grid lines on white is exactly
    // what JPEG's block-based DCT compression mangles: some line segments come out crisp,
    // others blurred/darker, depending on how they land on 8x8 blocks. That reads as
    // "inconsistent border thickness" even though the source DOM/canvas was uniform.
    pdf.addImage(
      pageCanvas.toDataURL("image/png"),
      "PNG",
      0,
      0,
      pageWidthMm,
      Math.min(renderedHeightMm, pageHeightMm),
      undefined,
      "SLOW",
    );
  }
}

async function buildPaginatedCloneForPdf(
  element: HTMLElement,
  pageHeightPx: number,
): Promise<HTMLElement> {
  const clone = element.cloneNode(true) as HTMLElement;
  clone.classList.add("info-job-document--export");

  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "-10000px";
  wrapper.style.top = "0";
  wrapper.style.width = `${element.offsetWidth}px`;
  wrapper.style.background = "#ffffff";
  wrapper.style.zIndex = "-1";
  wrapper.appendChild(clone);
  document.body.appendChild(wrapper);

  await waitForLayout();
  await inlineImagesAsDataUrls(clone, element);
  await waitForImages(clone);
  await waitForLayout();

  const docTop = clone.getBoundingClientRect().top;
  const productsTable = clone.querySelector<HTMLTableElement>(".info-job-document__table");
  const tbody = productsTable?.querySelector<HTMLTableSectionElement>("tbody");
  const footer = clone.querySelector<HTMLElement>(FOOTER_SELECTOR);

  if (footer) {
    // Page breaks control the footer's spacing explicitly — drop the CSS margin so it
    // doesn't add unaccounted space on top of the padding we insert.
    footer.style.marginTop = "0";
  }

  if (tbody && footer) {
    const footerHeightPx = footer.getBoundingClientRect().height;
    // Document is 210mm wide (see .info-job-document) — derive px-per-mm from the
    // rendered width to reserve a real 10mm of breathing room above the footer.
    const footerGapPx = (element.offsetWidth / 210) * 10;

    // The table header is only ever drawn once, on page 1 — continuation pages resume
    // directly with the next rows (no repeated header row is inserted).
    await paginateTableBody(tbody, clone, docTop, pageHeightPx, footer, footerHeightPx);
    await waitForLayout();
    await ensureClosingBlockNotSplit(clone, docTop, pageHeightPx, footer, footerHeightPx, footerGapPx);
    await waitForLayout();
    await fixAllRowBoundaryCrossings(tbody, clone, docTop, pageHeightPx, footer, footerHeightPx);
    await waitForLayout();
    await pinFooterToPageBottom(footer, docTop, pageHeightPx, footerHeightPx);
    await waitForLayout();
  }

  return clone;
}

export async function downloadDocumentPdf(
  element: HTMLElement,
  filename: string,
): Promise<void> {
  await waitForImages(element);

  let wrapper: HTMLElement | null = null;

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
    wrapper = clone.parentElement;

    await inlineImagesAsDataUrls(clone, element);
    await waitForImages(clone);
    await waitForLayout();

    const docTop = clone.getBoundingClientRect().top;
    const captureHeight = clone.scrollHeight;
    const rowRanges = collectTableRowRanges(clone, docTop);
    const sliceBoundaries = computeCanvasSliceBoundaries(captureHeight, pageHeightPx, rowRanges);

    const canvas = await html2canvas(clone, {
      scale: 2,
      useCORS: true,
      allowTaint: false,
      backgroundColor: "#ffffff",
      logging: false,
      width: clone.offsetWidth,
      height: captureHeight,
      windowWidth: clone.scrollWidth,
      windowHeight: captureHeight,
      onclone: (clonedDoc) => {
        const clonedSheet = clonedDoc.querySelector(".info-job-document");
        if (clonedSheet instanceof HTMLElement) {
          clonedSheet.style.printColorAdjust = "exact";
          clonedSheet.style.setProperty("-webkit-print-color-adjust", "exact");
        }
      },
    });

    addCanvasPagesToPdf(
      pdf,
      canvas,
      pageWidth,
      pageHeight,
      clone.offsetWidth,
      sliceBoundaries,
    );

    pdf.save(filename);
  } finally {
    if (wrapper?.parentElement) {
      wrapper.parentElement.removeChild(wrapper);
    }
  }
}
