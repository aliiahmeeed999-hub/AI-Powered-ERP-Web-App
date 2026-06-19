export interface CompanyProfile {
  name: string;
  address: string;
  phone: string;
  city: string;
  ice: string;
  rc: string;
  if: string;
  tp: string;
  capital: string;
  defaultContact: string;
  defaultClientIce: string;
  footer: string;
  logoUrl?: string;
}

export const EMPTY_COMPANY: CompanyProfile = {
  name: "",
  address: "",
  phone: "0674964545",
  city: "Casablanca",
  ice: "",
  rc: "",
  if: "",
  tp: "",
  capital: "",
  defaultContact: "ZAKARIA MANSOUR",
  defaultClientIce: "",
  footer: "",
};

/** Fixed footer shown on every document when settings are incomplete. */
export const DOCUMENT_FOOTER_DEFAULT =
  "INFO JOB SERVICE ,Adresse: 26 AV MERS SULTAN ETG 1 APPT 3 CASABLANCA // TEL :0674 96 45 45 CAPITAL: 100.000 IF: 45873538 TP: 34173905 RC:465971 CASA / ICE : 002559179000020";

/** Fixed issuer block shown on every document header (right box). */
export const DOCUMENT_ISSUER_DEFAULTS = {
  city: "CASABLANCA",
  contact: "ZAKARIA MANSOUR",
  phone: "0674964545",
} as const;

export function companyFromSettings(settings: Record<string, string | undefined>): CompanyProfile {
  const name = settings.companyName?.trim() || settings.companyLegalName?.trim() || "";
  const address = settings.companyAddress?.trim() || "";
  const phone = settings.companyPhone?.trim() || DOCUMENT_ISSUER_DEFAULTS.phone;
  const documentPhone = DOCUMENT_ISSUER_DEFAULTS.phone;
  const city = settings.companyCity?.trim() || "Casablanca";
  const ice = settings.companyIce?.trim() || "";
  const rc = settings.companyRc?.trim() || "";
  const ifNum = settings.companyIf?.trim() || "";
  const tp = settings.companyTp?.trim() || "";
  const capital = settings.companyCapital?.trim() || "";
  const defaultContact = settings.companyContact?.trim() || DOCUMENT_ISSUER_DEFAULTS.contact;

  const footerParts = [
    name,
    address ? `Adresse: ${address}` : "",
    phone ? `TEL: ${documentPhone}` : "",
    capital ? `CAPITAL: ${capital}` : "",
    ifNum ? `IF: ${ifNum}` : "",
    tp ? `TP: ${tp}` : "",
    rc ? `RC: ${rc}` : "",
    ice ? `ICE: ${ice}` : "",
  ].filter(Boolean);

  const logoUrl = settings.companyLogoUrl?.trim() || undefined;

  return {
    name,
    address,
    phone,
    city,
    ice,
    rc,
    if: ifNum,
    tp,
    capital,
    defaultContact,
    defaultClientIce: "",
    footer: footerParts.join(" // "),
    logoUrl,
  };
}

/** @deprecated Use companyFromSettings with DB settings */
export const INFO_JOB_COMPANY = EMPTY_COMPANY;
