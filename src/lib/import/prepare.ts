import { DEFAULT_CATEGORY, matchCategory, normalizeText } from "@/lib/data/categories";
import type { TransactionInput } from "@/lib/data/store";
import type { Transaction, TransactionType } from "@/lib/data/types";
import { parseAmount } from "@/lib/finance/money";
import { isValidISODate, toISODate, type ISODate } from "@/lib/utils/dates";

export type CellValue = string | number | Date | boolean | null;
export type Row = readonly CellValue[];

export const DATE_ORDERS = { dmy: "DD/MM/AAAA", ymd: "AAAA-MM-DD", mdy: "MM/DD/AAAA" } as const;
export type DateOrder = keyof typeof DATE_ORDERS;

export const MAPPABLE_FIELDS = {
  date: "Fecha",
  description: "Descripción",
  amount: "Importe (+/−)",
  debit: "Cargo (gasto)",
  credit: "Abono (ingreso)",
  category: "Categoría",
} as const;
export type MappableField = keyof typeof MAPPABLE_FIELDS;

/** Column index for each field, or null when unmapped. */
export type ColumnMapping = Record<MappableField, number | null>;
export type AmountMode = "single" | "split";

export interface ImportConfig {
  readonly mapping: ColumnMapping;
  readonly amountMode: AmountMode;
  readonly dateOrder: DateOrder;
  readonly accountId: string;
  readonly hasHeader: boolean;
}

export type RowStatus = "valid" | "invalid" | "duplicate";

export interface PreparedRow {
  /** 1-based line number in the source file, for error messages. */
  readonly line: number;
  readonly raw: Row;
  readonly status: RowStatus;
  readonly errors: readonly string[];
  readonly transaction: TransactionInput | null;
}

const HEADER_KEYWORDS: Record<MappableField, readonly string[]> = {
  date: ["fecha", "date", "f. valor", "f. operacion", "fecha valor", "fecha operacion", "dia"],
  description: ["concepto", "descripcion", "description", "detalle", "movimiento", "concept", "memo", "beneficiario"],
  amount: ["importe", "amount", "cantidad", "valor", "monto", "importe (eur)", "importe eur"],
  debit: ["cargo", "debe", "debit", "gasto", "salida", "retirada"],
  credit: ["abono", "haber", "credit", "ingreso", "entrada"],
  category: ["categoria", "category", "tipo de gasto", "rubro"],
};

const cellText = (cell: CellValue): string => (cell instanceof Date ? toISODate(cell) : String(cell ?? "").trim());

/** Fields claim columns in this order, so a specific header ("F. Valor" → date) wins over a vague keyword ("valor"). */
const GUESS_ORDER: readonly MappableField[] = ["date", "description", "debit", "credit", "amount", "category"];

/** Guesses which column holds each field. Exact header matches first, then partial; each column is used once. */
export function guessMapping(header: Row): ColumnMapping {
  const names = header.map((cell) => normalizeText(cellText(cell)));
  const empty: ColumnMapping = { date: null, description: null, amount: null, debit: null, credit: null, category: null };
  const claim = (mapping: ColumnMapping, matches: (name: string, keywords: readonly string[]) => boolean): ColumnMapping =>
    GUESS_ORDER.reduce<ColumnMapping>((acc, field) => {
      if (acc[field] !== null) return acc;
      const used = new Set(Object.values(acc).filter((v): v is number => v !== null));
      const index = names.findIndex((name, i) => !used.has(i) && !!name && matches(name, HEADER_KEYWORDS[field]));
      return index === -1 ? acc : { ...acc, [field]: index };
    }, mapping);
  const exact = claim(empty, (name, keywords) => keywords.includes(name));
  return claim(exact, (name, keywords) => keywords.some((k) => name.includes(k)));
}

export const guessAmountMode = (mapping: ColumnMapping): AmountMode =>
  mapping.amount === null && mapping.debit !== null && mapping.credit !== null ? "split" : "single";

// Splits a textual date into its numeric parts: "31/12/2026" → ["31","12","2026"], "2026-12-31" → ["2026","12","31"]; "31 dic" yields one part only.
// https://regex101.com/?flavor=javascript&regex=%5B%5C%2F%5C-.%5Cs%5D%2B&testString=31%2F12%2F2026%0A2026-12-31%0A31.12.26
const DATE_SEPARATORS = /[/\-.\s]+/;

const YEAR_DIGITS = 4;
const DATE_PARTS = 3;
const PAD_WIDTH = 2;
/** Line numbers are 1-based; a header row pushes the first data row to line 2. */
const FIRST_LINE = 1;
const TWO_DIGIT_YEAR_BASE = 2000;
const MAX_DAY_OF_MONTH = 31;
const MAX_MONTH = 12;

/** Infers day/month order from sample values. European order wins when ambiguous. */
export function guessDateOrder(samples: readonly CellValue[]): DateOrder {
  const parts = samples
    .filter((s): s is string => typeof s === "string")
    .map((s) => s.trim().split(DATE_SEPARATORS))
    .filter((p) => p.length === DATE_PARTS);
  if (parts.some((p) => p[0]?.length === YEAR_DIGITS)) return "ymd";
  const firstOverTwelve = parts.some((p) => Number(p[0]) > MAX_MONTH);
  const secondOverTwelve = parts.some((p) => Number(p[1]) > MAX_MONTH);
  return secondOverTwelve && !firstOverTwelve ? "mdy" : "dmy";
}

/** Excel stores dates as days since 1899-12-30. Plausible range: years ~1955 to ~2119. */
const EXCEL_EPOCH_UTC = Date.parse("1899-12-30T00:00:00Z");
const MS_PER_DAY = 86_400_000;
const EXCEL_SERIAL_MIN = 20_000;
const EXCEL_SERIAL_MAX = 80_000;

const isoFromUTCDate = (d: Date): ISODate => toISODate(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));

/** Position of [year, month, day] inside the split date for each order. */
const PART_ORDER: Record<DateOrder, { readonly year: number; readonly month: number; readonly day: number }> = {
  dmy: { day: 0, month: 1, year: DATE_PARTS - 1 },
  ymd: { year: 0, month: 1, day: DATE_PARTS - 1 },
  mdy: { month: 0, day: 1, year: DATE_PARTS - 1 },
};

export function parseDateCell(cell: CellValue, order: DateOrder): ISODate | null {
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? null : isoFromUTCDate(cell);
  if (typeof cell === "number") {
    if (cell < EXCEL_SERIAL_MIN || cell > EXCEL_SERIAL_MAX) return null;
    return isoFromUTCDate(new Date(EXCEL_EPOCH_UTC + Math.round(cell) * MS_PER_DAY));
  }
  if (typeof cell !== "string") return null;
  const parts = cell.trim().split(" ")[0]?.split(DATE_SEPARATORS) ?? [];
  if (parts.length !== DATE_PARTS) return null;
  const { year: yi, month: mi, day: di } = PART_ORDER[order];
  const rawYear = Number(parts[yi]);
  const month = Number(parts[mi]);
  const day = Number(parts[di]);
  const CENTURY = 100;
  const year = rawYear < CENTURY ? TWO_DIGIT_YEAR_BASE + rawYear : rawYear;
  if (!Number.isInteger(year) || month > MAX_MONTH || day > MAX_DAY_OF_MONTH) return null;
  const pad = (n: number): string => String(n).padStart(PAD_WIDTH, "0");
  const iso = `${year}-${pad(month)}-${pad(day)}`;
  return isValidISODate(iso) ? iso : null;
}

const amountOf = (cell: CellValue): number | null => {
  if (cell === null || cell === "" || typeof cell === "boolean" || cell instanceof Date) return null;
  return parseAmount(cell);
};

/** Signed cents: positive = income, negative = expense. */
function readSignedAmount(row: Row, config: ImportConfig): { value: number | null; error: string | null } {
  const { mapping, amountMode } = config;
  if (amountMode === "single") {
    if (mapping.amount === null) return { value: null, error: "Asocia la columna de importe" };
    const value = amountOf(row[mapping.amount] ?? null);
    return value === null ? { value: null, error: "Importe no válido" } : { value, error: null };
  }
  if (mapping.debit === null && mapping.credit === null) return { value: null, error: "Asocia las columnas de cargo y abono" };
  const debit = mapping.debit === null ? null : amountOf(row[mapping.debit] ?? null);
  const credit = mapping.credit === null ? null : amountOf(row[mapping.credit] ?? null);
  if (debit === null && credit === null) return { value: null, error: "Importe no válido" };
  return { value: (credit ?? 0) - Math.abs(debit ?? 0), error: null };
}

const MAX_DESCRIPTION = 80;

export const duplicateKey = (t: Pick<Transaction, "accountId" | "date" | "type" | "amount" | "description">): string =>
  [t.accountId, t.date, t.type, t.amount, normalizeText(t.description)].join("|");

/**
 * Validates and converts raw rows into movements.
 * A row is a possible duplicate when the same account, date, type, amount and
 * description already exist — in the app or earlier in the same file.
 */
export function prepareRows(
  rows: readonly Row[],
  config: ImportConfig,
  existing: readonly Transaction[],
  today: ISODate,
): PreparedRow[] {
  const dataRows = config.hasHeader ? rows.slice(1) : rows;
  const offset = config.hasHeader ? FIRST_LINE + 1 : FIRST_LINE;
  const known = new Set(existing.map(duplicateKey));
  const seenInFile = new Set<string>();

  return dataRows.map((raw, index) => {
    const errors: string[] = [];
    const { mapping } = config;

    const date = mapping.date === null ? null : parseDateCell(raw[mapping.date] ?? null, config.dateOrder);
    if (mapping.date === null) errors.push("Asocia la columna de fecha");
    else if (!date) errors.push("Fecha no válida");
    else if (date > today) errors.push("Fecha futura");

    const description = mapping.description === null ? "" : cellText(raw[mapping.description] ?? null).slice(0, MAX_DESCRIPTION);
    if (!description) errors.push("Falta la descripción");

    const amount = readSignedAmount(raw, config);
    if (amount.error) errors.push(amount.error);
    else if (!amount.value) errors.push("Importe igual a 0");

    if (!config.accountId) errors.push("Selecciona la cuenta de destino");

    if (errors.length || !date || !amount.value) {
      return { line: index + offset, raw, status: "invalid", errors, transaction: null };
    }

    const type: TransactionType = amount.value > 0 ? "income" : "expense";
    const categoryText = mapping.category === null ? "" : cellText(raw[mapping.category] ?? null);
    const transaction: TransactionInput = {
      type,
      description,
      amount: Math.abs(amount.value),
      date,
      category: matchCategory(type, categoryText) ?? DEFAULT_CATEGORY[type],
      accountId: config.accountId,
      toAccountId: null,
    };

    const key = duplicateKey(transaction);
    const isDuplicate = known.has(key) || seenInFile.has(key);
    seenInFile.add(key);
    return {
      line: index + offset,
      raw,
      status: isDuplicate ? "duplicate" : "valid",
      errors: isDuplicate ? ["Posible duplicado"] : [],
      transaction,
    };
  });
}
