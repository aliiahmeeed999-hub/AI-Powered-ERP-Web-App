import type { ConfirmationIntent } from "../../types/aiDocumentFlow.js";

const YES_TOKENS = [
  "oui",
  "yes",
  "نعم",
  "ok",
  "okay",
  "confirme",
  "confirmé",
  "exact",
  "exactement",
  "c'est bon",
  "parfait",
  "allez",
  "go",
  "valide",
  "validé",
  "d'accord",
  "daccord",
];

const NO_TOKENS = [
  "non",
  "no",
  "لا",
  "annule",
  "annuler",
  "annulé",
  "stop",
  "abandon",
  "modifier",
  "change",
  "changer",
  "pas comme ça",
  "incorrect",
  "faux",
  "erreur",
  "pas ça",
  "pas ca",
];

const FULL_CANCEL_TOKENS = [
  "annuler complètement",
  "annuler completement",
  "annulation complète",
  "annulation complete",
  "tout annuler",
  "abandonner la demande",
  "cancel completely",
  "cancel all",
];

export function detectFullCancellation(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return FULL_CANCEL_TOKENS.some((token) => normalized.includes(token));
}

export function detectConfirmationIntent(message: string): ConfirmationIntent {
  const normalized = message.trim().toLowerCase();

  if (detectFullCancellation(normalized)) return "ambiguous";
  if (YES_TOKENS.some((token) => normalized.includes(token))) return "yes";
  if (NO_TOKENS.some((token) => normalized.includes(token))) return "no";
  return "ambiguous";
}
