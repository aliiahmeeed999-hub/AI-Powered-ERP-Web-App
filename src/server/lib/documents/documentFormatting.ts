/**
 * Mirrors the pure formatting helpers in src/lib/documentTemplates/{constants,formatters,numberToFrench}.ts.
 * Duplicated here (instead of imported) because tsconfig.server.json pins rootDir to src/server,
 * so the server build can't reach outside it. Keep these in sync if either side changes.
 */

const MONTHS_FR: Record<string, number> = {
  janvier: 0,
  février: 1,
  fevrier: 1,
  mars: 2,
  avril: 3,
  mai: 4,
  juin: 5,
  juillet: 6,
  août: 7,
  aout: 7,
  septembre: 8,
  octobre: 9,
  novembre: 10,
  décembre: 11,
  decembre: 11,
};

export function formatDocumentAmount(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return "";
  // No thousands separator — matches the reference devis template exactly (e.g. "37460,00").
  return value.toFixed(2).replace(".", ",");
}

function parseDocumentDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;

  const slashMatch = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slashMatch) {
    return new Date(Number(slashMatch[3]), Number(slashMatch[2]) - 1, Number(slashMatch[1]));
  }

  const frMatch = value.match(/^(\d{1,2})\s+([A-Za-zÀ-ÿ]+)\s+(\d{4})$/);
  if (frMatch) {
    const month = MONTHS_FR[frMatch[2].toLowerCase()];
    if (month != null) {
      return new Date(Number(frMatch[3]), month, Number(frMatch[1]));
    }
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDocumentDate(value?: string | Date | null): string {
  const date = parseDocumentDate(value);
  if (!date) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export function formatContactPhone(phone?: string | null): string {
  if (!phone) return "";
  let digits = phone.replace(/\D/g, "");

  if (digits.startsWith("212") && digits.length >= 11) {
    digits = `0${digits.slice(3)}`;
  }

  if (digits.length === 10) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 6)} ${digits.slice(6, 8)} ${digits.slice(8, 10)}`;
  }

  if (digits.length > 10) {
    const local = digits.slice(-10);
    return `${local.slice(0, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)} ${local.slice(8, 10)}`;
  }

  return phone;
}

function normalizeLegacyId(type: "quote" | "invoice" | "delivery_note", id: string): string {
  const devMatch = id.match(/^DEV-(\d{4})-(\d+)$/i);
  if (devMatch) {
    const yearShort = devMatch[1].slice(-2);
    const num = devMatch[2].padStart(4, "0");
    return `DEVIS ${num}-${yearShort}`;
  }

  const facMatch = id.match(/^FAC-(\d{4})-(\d+)$/i);
  if (facMatch) {
    const yearShort = facMatch[1].slice(-2);
    const num = facMatch[2].padStart(4, "0");
    return `FA ${num}-${yearShort}`;
  }

  const blMatch = id.match(/^BL-(\d{4})-(\d+)$/i);
  if (blMatch) {
    const yearShort = blMatch[1].slice(-2);
    const num = blMatch[2].padStart(4, "0");
    return `BL ${num}-${yearShort}`;
  }

  if (type === "quote" && id.startsWith("DEV-")) return id.replace(/^DEV-/, "DEVIS ");
  if (type === "invoice" && id.startsWith("FAC-")) return id.replace(/^FAC-/, "FA ");
  if (type === "delivery_note" && id.startsWith("BL-")) return id.replace(/^BL-/, "BL ");

  return id;
}

export function getDocumentReference(type: "quote" | "invoice" | "delivery_note", id: string): string {
  if (id.startsWith("DEVIS ") || id.startsWith("FA ") || id.startsWith("BL ")) {
    return id;
  }

  return normalizeLegacyId(type, id);
}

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

export const DOCUMENT_ISSUER_DEFAULTS = {
  city: "CASABLANCA",
  contact: "ZAKARIA MANSOUR",
  phone: "0674964545",
} as const;

export interface DocumentCompanyOverrides {
  name?: string;
  address?: string;
  phone?: string;
  capital?: string;
  if?: string;
  tp?: string;
  rc?: string;
  ice?: string;
  email?: string;
}

export function companyOverridesFromSettings(settings: Record<string, string | undefined>): DocumentCompanyOverrides {
  return {
    name: settings.companyName?.trim() || settings.companyLegalName?.trim() || undefined,
    address: settings.companyAddress?.trim() || undefined,
    phone: settings.companyPhone?.trim() || undefined,
    capital: settings.companyCapital?.trim() || undefined,
    if: settings.companyIf?.trim() || undefined,
    tp: settings.companyTp?.trim() || undefined,
    rc: settings.companyRc?.trim() || undefined,
    ice: settings.companyIce?.trim() || undefined,
    email: settings.companyEmail?.trim() || undefined,
  };
}

/** Build the full legal footer with defaults for any missing company field. */
export function buildDocumentFooter(company?: DocumentCompanyOverrides | null): string {
  const name = company?.name?.trim() || DOCUMENT_LEGAL_DEFAULTS.name;
  const address = company?.address?.trim() || DOCUMENT_LEGAL_DEFAULTS.address;
  const phone = company?.phone?.trim() ? formatContactPhone(company.phone) : DOCUMENT_LEGAL_DEFAULTS.phone;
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

const UNITS = [
  "zéro",
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
  "treize",
  "quatorze",
  "quinze",
  "seize",
  "dix-sept",
  "dix-huit",
  "dix-neuf",
];

function underHundred(value: number): string {
  if (value < 20) return UNITS[value];
  const tens = Math.floor(value / 10);
  const unit = value % 10;
  const tensWords = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];
  if (tens === 7 || tens === 9) {
    const base = tens === 7 ? "soixante" : "quatre-vingt";
    const remainder = value - (tens === 7 ? 60 : 80);
    if (remainder === 0) return tens === 9 ? "quatre-vingts" : base + "-dix";
    if (remainder === 1 && tens === 7) return "soixante et onze";
    return `${base}-${underHundred(remainder)}`;
  }
  if (unit === 0) return tens === 8 ? "quatre-vingts" : tensWords[tens];
  if (unit === 1 && tens < 8) return `${tensWords[tens]} et un`;
  return `${tensWords[tens]}-${UNITS[unit]}`;
}

function underThousand(value: number): string {
  if (value < 100) return underHundred(value);
  const hundreds = Math.floor(value / 100);
  const remainder = value % 100;
  const hundredWord =
    hundreds === 1 ? "cent" : `${UNITS[hundreds]} cent${remainder === 0 && hundreds > 1 ? "s" : ""}`;
  return remainder === 0 ? hundredWord : `${hundredWord} ${underHundred(remainder)}`;
}

function integerToFrench(value: number): string {
  if (value === 0) return "zéro";
  const parts: string[] = [];
  const millions = Math.floor(value / 1_000_000);
  const thousands = Math.floor((value % 1_000_000) / 1000);
  const remainder = value % 1000;

  if (millions > 0) {
    parts.push(millions === 1 ? "un million" : `${integerToFrench(millions)} millions`);
  }
  if (thousands > 0) {
    parts.push(thousands === 1 ? "mille" : `${underThousand(thousands)} mille`);
  }
  if (remainder > 0) {
    parts.push(underThousand(remainder));
  }

  return parts.join(" ");
}

export function amountToFrenchWords(amount: number): string {
  const dirhams = Math.floor(amount);
  const centimes = Math.round((amount - dirhams) * 100);

  if (centimes > 0) {
    return `${integerToFrench(dirhams)} dirham${dirhams > 1 ? "s" : ""} et ${integerToFrench(centimes)} centime${centimes > 1 ? "s" : ""} toutes taxes comprise`;
  }

  return `${integerToFrench(dirhams)} dirham${dirhams > 1 ? "s" : ""} toutes taxes comprise`;
}
