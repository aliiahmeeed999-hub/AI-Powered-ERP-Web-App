import { INFO_JOB_COMPANY } from "./constants";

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
  return value.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseDocumentDate(value?: string | Date | null): Date | null {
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

export function formatDocumentDatePartial(value?: string | Date | null): string {
  const date = parseDocumentDate(value);
  const year = date?.getFullYear() ?? new Date().getFullYear();
  return `/  /${year}`;
}

export function formatContactPhone(phone?: string | null): string {
  if (!phone) return INFO_JOB_COMPANY.phone;
  const digits = phone.replace(/\D/g, "");
  if (digits.length >= 10) {
    const local = digits.slice(-10);
    return `${local.slice(0, 4)} ${local.slice(4, 6)} ${local.slice(6, 8)} ${local.slice(8, 10)}`;
  }
  return phone;
}

export function getDocumentReference(type: "quote" | "invoice" | "delivery_note", id: string): string {
  if (type === "delivery_note") return "BL";
  if (id.startsWith("DEVIS ") || id.startsWith("FA ")) return id;
  if (type === "quote") return id.replace(/^DEV-/, "DEVIS ");
  if (type === "invoice") return id.replace(/^FAC-/, "FA ");
  return id;
}
