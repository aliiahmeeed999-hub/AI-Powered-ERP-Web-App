import { formatContactPhone } from "./formatters";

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
  email?: string;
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

/** Legal identifiers used on every document footer (devis, facture, bon de livraison). */
export const DOCUMENT_LEGAL_DEFAULTS = {
  name: "INFO JOB SERVICE",
  address: "26 AV MERS SULTAN ETG 1 APPT 3 CASABLANCA",
  phone: "0674 96 45 45",
  capital: "100.000",
  if: "45873538",
  tp: "34173905",
  rc: "465971 CASA",
  ice: "002559179000020",
  email: "infojobservice.s.a.r.l@gmail.com",
} as const;

/** Build the full legal footer with defaults for any missing company field. */
export function buildDocumentFooter(company?: Partial<CompanyProfile> | null): string {
  const name = company?.name?.trim() || DOCUMENT_LEGAL_DEFAULTS.name;
  const address = company?.address?.trim() || DOCUMENT_LEGAL_DEFAULTS.address;
  const phone = company?.phone?.trim()
    ? formatContactPhone(company.phone)
    : DOCUMENT_LEGAL_DEFAULTS.phone;
  const capital = company?.capital?.trim() || DOCUMENT_LEGAL_DEFAULTS.capital;
  const ifNum = company?.if?.trim() || DOCUMENT_LEGAL_DEFAULTS.if;
  const tp = company?.tp?.trim() || DOCUMENT_LEGAL_DEFAULTS.tp;
  const rc = company?.rc?.trim() || DOCUMENT_LEGAL_DEFAULTS.rc;
  const ice = company?.ice?.trim() || DOCUMENT_LEGAL_DEFAULTS.ice;
  const email = company?.email?.trim() || DOCUMENT_LEGAL_DEFAULTS.email;

  return [
    `${name} ,Adresse: ${address} //`,
    `TEL :${phone} CAPITAL: ${capital} IF: ${ifNum}`,
    `TP: ${tp} RC:${rc} / ICE : ${ice} EMAIL: ${email}`,
  ].join("\n");
}

/** @deprecated Use buildDocumentFooter() — kept for backwards compatibility. */
export const DOCUMENT_FOOTER_DEFAULT = buildDocumentFooter();

/** Fixed issuer block shown on every document header (right box). */
export const DOCUMENT_ISSUER_DEFAULTS = {
  city: "CASABLANCA",
  contact: "ZAKARIA MANSOUR",
  phone: "0674964545",
} as const;

/** Shared layout metrics (mm) for PDF preview + Excel export parity. */
export const DOCUMENT_HEADER_LAYOUT = {
  refBoxWidthMm: 68,
  logoWidthMm: 58,
  logoMaxHeightMm: 24,
  metaGapMm: 4,
} as const;

export function companyFromSettings(settings: Record<string, string | undefined>): CompanyProfile {
  const name = settings.companyName?.trim() || settings.companyLegalName?.trim() || "";
  const address = settings.companyAddress?.trim() || "";
  const phone = settings.companyPhone?.trim() || DOCUMENT_ISSUER_DEFAULTS.phone;
  const city = settings.companyCity?.trim() || "Casablanca";
  const ice = settings.companyIce?.trim() || "";
  const rc = settings.companyRc?.trim() || "";
  const ifNum = settings.companyIf?.trim() || "";
  const tp = settings.companyTp?.trim() || "";
  const capital = settings.companyCapital?.trim() || "";
  const email = settings.companyEmail?.trim() || "";
  const defaultContact = settings.companyContact?.trim() || DOCUMENT_ISSUER_DEFAULTS.contact;

  const logoUrl = settings.companyLogoUrl?.trim() || undefined;

  const profile: CompanyProfile = {
    name,
    address,
    phone,
    city,
    ice,
    rc,
    if: ifNum,
    tp,
    capital,
    email: email || undefined,
    defaultContact,
    defaultClientIce: "",
    footer: "",
    logoUrl,
  };

  return {
    ...profile,
    footer: buildDocumentFooter(profile),
  };
}

/** @deprecated Use companyFromSettings with DB settings */
export const INFO_JOB_COMPANY = EMPTY_COMPANY;
