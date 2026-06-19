import logoUrl from "@/assets/info-job-document-logo.png";
import {
  DOCUMENT_FOOTER_DEFAULT,
  DOCUMENT_ISSUER_DEFAULTS,
  EMPTY_COMPANY,
  type CompanyProfile,
} from "@/lib/documentTemplates/constants";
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
  shouldUseStoredLineItems,
  type DocumentLineItem,
  type StoredLineItem,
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
  dueDate?: string | null;
  service?: string | null;
  driver?: string | null;
  address?: string | null;
  amountHT?: number | null;
  amountTTC?: number | null;
  vatRate?: number | null;
  lineItems?: DocumentLineItem[] | StoredLineItem[] | null;
}

interface InfoJobDocumentSheetProps {
  data: InfoJobDocumentData;
  company?: CompanyProfile;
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

function displayValue(value?: string | null) {
  const trimmed = value?.trim();
  return trimmed || null;
}

function renderPriceCell(value?: number | null) {
  if (value != null && value > 0) return formatDocumentAmount(value);
  if (value === 0) return "0,00";
  return "";
}

export function InfoJobDocumentSheet({ data, company = EMPTY_COMPANY, className = "" }: InfoJobDocumentSheetProps) {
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
  const vatPercentLabel = Number.isInteger(vatRate * 100)
    ? String(vatRate * 100)
    : String(Math.round(vatRate * 1000) / 10).replace(/\.0$/, "");

  const lineItems = buildTemplateLineItems(
    service,
    data.amountHT ?? 0,
    data.type,
    storedItems,
  );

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

  const showAmountInWords = !isDeliveryNote && totalTTC > 0;
  const documentRef = getDocumentReference(data.type, data.id);
  const documentDate = isDeliveryNote
    ? formatDocumentDatePartial(data.date)
    : formatDocumentDate(data.date);

  const issuerCity = DOCUMENT_ISSUER_DEFAULTS.city;
  const issuerContact = DOCUMENT_ISSUER_DEFAULTS.contact;
  const issuerPhone = formatContactPhone(DOCUMENT_ISSUER_DEFAULTS.phone);
  const clientIce = displayValue(data.clientIce) || displayValue(company.defaultClientIce);
  const footerText = company.footer?.trim() || DOCUMENT_FOOTER_DEFAULT;

  const closingLabel =
    data.type === "invoice"
      ? "Arrêter la présente facture à la somme de :"
      : data.type === "quote"
        ? "Arrêter le présent devis à la somme de :"
        : null;

  return (
    <article
      className={`info-job-document${isDeliveryNote ? " info-job-document--delivery" : ""} ${className}`.trim()}
    >
      {isDeliveryNote ? (
        <div className="info-job-document__delivery-top">
          <header className="info-job-document__logo-wrap info-job-document__logo-wrap--left">
            <img src={logoUrl} alt="INFO JOB SERVICE" className="info-job-document__logo" />
          </header>
          <div className="info-job-document__ref-box">
            <p className="info-job-document__ref-title">{documentRef}</p>
            <p>
              {issuerCity}. LE: {documentDate}
            </p>
            <p>
              <span className="info-job-document__issuer-name">{issuerContact}</span>
            </p>
            <p>
              <span className="info-job-document__label">CONTACT.</span>{" "}
              <span className="info-job-document__issuer-phone">{issuerPhone}</span>
            </p>
          </div>
        </div>
      ) : (
        <header className="info-job-document__logo-wrap">
          <img src={logoUrl} alt="INFO JOB SERVICE" className="info-job-document__logo" />
        </header>
      )}

      <section className="info-job-document__meta">
        <div className="info-job-document__client">
          <p>
            <span className="info-job-document__label">CLIENT:</span>{" "}
            <span className="info-job-document__underline">{data.client}</span>
          </p>
          {clientIce ? (
            <p>
              <span className="info-job-document__label">ICE:</span>{" "}
              <span className="info-job-document__underline">{clientIce}</span>
            </p>
          ) : null}
        </div>

        {!isDeliveryNote ? (
          <div className="info-job-document__ref-box">
            <p className="info-job-document__ref-title">{documentRef}</p>
            <p>
              {issuerCity}. LE: {documentDate}
            </p>
            {data.type === "invoice" && data.dueDate ? (
              <p>
                <span className="info-job-document__label">ÉCHÉANCE:</span>{" "}
                {formatDocumentDate(data.dueDate)}
              </p>
            ) : null}
            <p>
              <span className="info-job-document__issuer-name">{issuerContact}</span>
            </p>
            <p>
              <span className="info-job-document__label">CONTACT.</span>{" "}
              <span className="info-job-document__issuer-phone">{issuerPhone}</span>
            </p>
          </div>
        ) : null}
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
              <td className="info-job-document__num">{renderPriceCell(item.unitPrice)}</td>
              <td className="info-job-document__num">{renderPriceCell(item.total)}</td>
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
            <td className="info-job-document__total-label">TVA {vatPercentLabel}%</td>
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

      <footer className="info-job-document__footer">{footerText}</footer>
    </article>
  );
}
