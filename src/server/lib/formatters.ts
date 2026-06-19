const MONTHS_FR = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export function formatDateFr(date: Date = new Date()): string {
  return `${date.getDate()} ${MONTHS_FR[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatAmountMad(amount: number): string {
  const formatted = Math.round(amount * 100) / 100;
  const [whole, fraction] = formatted.toFixed(2).split(".");
  const wholeFormatted = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return `${wholeFormatted},${fraction} MAD`;
}

export function computeTtcFromHt(amountHT: number, vatRate = 0.2): number {
  return Math.round(amountHT * (1 + vatRate) * 100) / 100;
}

export function computeVatFromHt(amountHT: number, vatRate = 0.2): number {
  return Math.round(amountHT * vatRate * 100) / 100;
}

export function formatVatPercent(vatRate: number): string {
  const pct = vatRate * 100;
  return Number.isInteger(pct) ? String(pct) : pct.toFixed(1).replace(/\.0$/, "");
}
