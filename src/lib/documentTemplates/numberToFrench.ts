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
