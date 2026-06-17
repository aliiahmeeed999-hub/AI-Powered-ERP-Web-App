import logoUrl from "@/assets/info-job-document-logo.png";
import { INFO_JOB_COMPANY } from "@/lib/documentTemplates/constants";
import {
  formatContactPhone,
  formatDocumentAmount,
  formatDocumentDate,
  formatDocumentDatePartial,
  getDocumentReference,
} from "@/lib/documentTemplates/formatters";
import {
  buildTemplateLineItems,
  computeLineTotals,
  type DocumentLineItem,
} from "@/lib/documentTemplates/lineItems";
import { amountToFrenchWords } from "@/lib/documentTemplates/numberToFrench";
import "./info-job-document-sheet.css";

export type InfoJobDocumentType = "quote" | "invoice" | "delivery_note";

export interface InfoJobDocumentData {
  type: InfoJobDocumentType;
  id: string;
  client: string;
  clientIce?: string | null;
  contactName?: string | null;
  contactPhone?: string | null;
  date?: string | null;
  service?: string | null;
  amountHT?: number | null;
  amountTTC?: number | null;
  lineItems?: DocumentLineItem[] | null;
}

interface InfoJobDocumentSheetProps {
  data: InfoJobDocumentData;
  className?: string;
}

function renderLabel(label: string) {
  return label.split("\n").map((line, index) => (
    <span key={`${line}-${index}`}>
      {index > 0 && <br />}
      {line.split("\t").map((part, partIndex) => (
        <span key={`${part}-${partIndex}`}>
          {partIndex > 0 && <>&nbsp;&nbsp;</>}
          {part}
        </span>
      ))}
    </span>
  ));
}

export function InfoJobDocumentSheet({ data, className = "" }: InfoJobDocumentSheetProps) {
  const amountHT = data.amountHT ?? 0;
  const lineItems = buildTemplateLineItems(
    data.service ?? "PRESTATION",
    amountHT,
    data.type,
    data.lineItems,
  );
  const totals = computeLineTotals(lineItems);
  const totalHT = amountHT > 0 ? amountHT : totals.totalHT;
  const vat = Math.round(totalHT * 0.2 * 100) / 100;
  const totalTTC = data.amountTTC ?? Math.round((totalHT + vat) * 100) / 100;
  const showAmountInWords = data.type !== "delivery_note" && totalTTC > 0;
  const documentRef = getDocumentReference(data.type, data.id);
  const documentDate =
    data.type === "delivery_note"
      ? formatDocumentDatePartial(data.date)
      : formatDocumentDate(data.date);
  const closingLabel =
    data.type === "invoice"
      ? "Arrêter le présent devis a la somme de :"
      : data.type === "quote"
        ? "Arrêter le présent devis a la somme de :"
        : null;

  return (
    <article className={`info-job-document ${className}`.trim()}>
      <header className="info-job-document__logo-wrap">
        <img src={logoUrl} alt={INFO_JOB_COMPANY.name} className="info-job-document__logo" />
      </header>

      <section className="info-job-document__meta">
        <div className="info-job-document__client">
          <p>
            <span className="info-job-document__label">CLIENT:</span>{" "}
            <span className="info-job-document__underline">{data.client}</span>
          </p>
          <p>
            <span className="info-job-document__label">ICE:</span>{" "}
            <span className="info-job-document__underline">
              {data.clientIce || INFO_JOB_COMPANY.defaultClientIce}
            </span>
          </p>
        </div>

        <div className="info-job-document__ref-box">
          <p className="info-job-document__ref-title">{documentRef}</p>
          <p>
            {INFO_JOB_COMPANY.city}. LE: {documentDate}
          </p>
          <p>
            <span className="info-job-document__underline">
              {data.contactName || INFO_JOB_COMPANY.defaultContact}
            </span>{" "}
            |
          </p>
          <p>
            CANTACT. {formatContactPhone(data.contactPhone)}
          </p>
        </div>
      </section>

      <table className="info-job-document__table">
        <thead>
          <tr>
            <th>CODE</th>
            <th>LIBELLE</th>
            <th>QTE</th>
            <th>
              Prix
              <br />
              unit ht
            </th>
            <th>
              Total
              <br />
              ht
            </th>
          </tr>
        </thead>
        <tbody>
          {lineItems.map((item, index) => (
            <tr key={`${item.label}-${index}`} className={item.isSection ? "info-job-document__section-row" : ""}>
              <td>{item.code ?? ""}</td>
              <td className="info-job-document__label-cell">{renderLabel(item.label)}</td>
              <td className="info-job-document__num">
                {item.quantity != null ? item.quantity : ""}
              </td>
              <td className="info-job-document__num">
                {item.unitPrice != null && item.unitPrice > 0
                  ? formatDocumentAmount(item.unitPrice)
                  : item.unitPrice === 0
                    ? "0,00"
                    : ""}
              </td>
              <td className="info-job-document__num">
                {item.total != null && item.total > 0
                  ? formatDocumentAmount(item.total)
                  : item.total === 0
                    ? "0,00"
                    : ""}
              </td>
            </tr>
          ))}
          <tr className="info-job-document__spacer-row">
            <td colSpan={5} />
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3} />
            <td className="info-job-document__total-label">TOTAL HT</td>
            <td className="info-job-document__num info-job-document__total-value">
              {formatDocumentAmount(totalHT)}
            </td>
          </tr>
          <tr>
            <td colSpan={3} />
            <td className="info-job-document__total-label">TVA 20%</td>
            <td className="info-job-document__num info-job-document__total-value">
              {formatDocumentAmount(vat)}
            </td>
          </tr>
          <tr>
            <td colSpan={3} />
            <td className="info-job-document__total-label info-job-document__total-ttc">TOTAL TTC</td>
            <td className="info-job-document__num info-job-document__total-value info-job-document__total-ttc">
              {formatDocumentAmount(totalTTC)}
            </td>
          </tr>
        </tfoot>
      </table>

      {showAmountInWords && closingLabel && (
        <section className="info-job-document__words">
          <p className="info-job-document__words-title">{closingLabel}</p>
          <p>{amountToFrenchWords(totalTTC)}</p>
        </section>
      )}

      <footer className="info-job-document__footer">{INFO_JOB_COMPANY.footer}</footer>
    </article>
  );
}
