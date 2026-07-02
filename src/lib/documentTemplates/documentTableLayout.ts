/** Shared column proportions for document products / totals tables. */
export const DOCUMENT_TABLE_COLUMNS = {
  code: 12,
  libelle: 48,
  qte: 8,
  unit: 16,
  total: 16,
} as const;

export const DOCUMENT_TABLE_COLS_CSS = `${DOCUMENT_TABLE_COLUMNS.code}% ${DOCUMENT_TABLE_COLUMNS.libelle}% ${DOCUMENT_TABLE_COLUMNS.qte}% ${DOCUMENT_TABLE_COLUMNS.unit}% ${DOCUMENT_TABLE_COLUMNS.total}%`;

/** Excel column widths aligned with the same proportions (total ≈ 100). */
export const DOCUMENT_TABLE_EXCEL_WIDTHS = [
  DOCUMENT_TABLE_COLUMNS.code,
  DOCUMENT_TABLE_COLUMNS.libelle,
  DOCUMENT_TABLE_COLUMNS.qte,
  DOCUMENT_TABLE_COLUMNS.unit,
  DOCUMENT_TABLE_COLUMNS.total,
] as const;

/** Width of cols 4 + 5 (attached summary block). */
export const DOCUMENT_SUMMARY_WIDTH_PERCENT =
  DOCUMENT_TABLE_COLUMNS.unit + DOCUMENT_TABLE_COLUMNS.total;
