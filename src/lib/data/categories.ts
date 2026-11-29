import type { TransactionType } from "./types";

export const TRANSFER_CATEGORY = "Transferencia interna";

export const CATEGORIES: Record<TransactionType, readonly string[]> = {
  income: ["Nómina", "Freelance", "Rendimientos", "Reembolsos", "Regalos", "Otros ingresos"],
  expense: [
    "Vivienda",
    "Supermercado",
    "Restaurantes",
    "Transporte",
    "Suministros",
    "Suscripciones",
    "Salud",
    "Ocio",
    "Compras",
    "Viajes",
    "Educación",
    "Impuestos",
    "Otros gastos",
  ],
  transfer: [TRANSFER_CATEGORY],
};

export const DEFAULT_CATEGORY: Record<TransactionType, string> = {
  income: "Otros ingresos",
  expense: "Otros gastos",
  transfer: TRANSFER_CATEGORY,
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  expense: "Gasto",
  income: "Ingreso",
  transfer: "Transferencia",
};

// Matches combining accent marks left after NFD decomposition: "nómina" → "nomina"; plain "nomina" is unchanged.
// https://regex101.com/?flavor=javascript&regex=%5Cp%7BDiacritic%7D&flags=gu&testString=no%CC%81mina%0Anomina
const DIACRITICS = /\p{Diacritic}/gu;

export const normalizeText = (s: string): string => s.trim().toLowerCase().normalize("NFD").replace(DIACRITICS, "");
const normalize = normalizeText;

/** Maps free text (e.g. from an imported file) onto a known category, if it matches one. */
export function matchCategory(type: TransactionType, raw: string): string | null {
  const wanted = normalize(raw);
  if (!wanted) return null;
  return CATEGORIES[type].find((c) => normalize(c) === wanted) ?? null;
}
