import { formatDocumentAmount } from "@/lib/documentTemplates/formatters";

export interface DocumentTotalsTableProps {
  totalHT: number;
  vat: number;
  totalTTC: number;
  vatPercentLabel: string;
}

/** Separate totals block (TOTAL HT / TVA / TOTAL TTC) — not part of the products table. */
export function DocumentTotalsTable({
  totalHT,
  vat,
  totalTTC,
  vatPercentLabel,
}: DocumentTotalsTableProps) {
  return (
    <table className="info-job-document__totals-table">
      <colgroup>
        <col className="info-job-document__col-unit" />
        <col className="info-job-document__col-total" />
      </colgroup>
      <tbody>
        <tr>
          <td className="info-job-document__total-label">TOTAL HT</td>
          <td className="info-job-document__num info-job-document__total-value">
            {formatDocumentAmount(totalHT)}
          </td>
        </tr>
        <tr>
          <td className="info-job-document__total-label">TVA {vatPercentLabel}%</td>
          <td className="info-job-document__num info-job-document__total-value">
            {formatDocumentAmount(vat)}
          </td>
        </tr>
        <tr>
          <td className="info-job-document__total-label info-job-document__total-ttc">TOTAL TTC</td>
          <td className="info-job-document__num info-job-document__total-value info-job-document__total-ttc">
            {formatDocumentAmount(totalTTC)}
          </td>
        </tr>
      </tbody>
    </table>
  );
}
