import type { Currency } from "@/lib/data/types";

/** Integer number of cents. All money in the app flows through this type. */
export type Cents = number;

const CENTS_PER_UNIT = 100;
const LOCALE = "es-ES";
const DECIMAL_DIGITS = 2;

export const toCents = (units: number): Cents => Math.round(units * CENTS_PER_UNIT);
export const fromCents = (cents: Cents): number => cents / CENTS_PER_UNIT;

export const sumCents = (values: readonly Cents[]): Cents => values.reduce((acc, v) => acc + v, 0);

/**
 * Parses user-typed or imported amounts in European or international notation.
 * "1.234,56" → 123456, "1234.56" → 123456, "-45,9" → -4590, "€ 12" → 1200.
 * Returns null when the text is not a number.
 */
export function parseAmount(raw: string | number): Cents | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? toCents(raw) : null;

  // Removes everything that cannot be part of a number: "€ -1.234,56" → "-1.234,56", "12 EUR" → "12".
  // https://regex101.com/?flavor=javascript&regex=%5B%5E%5Cd%2C.%5C-%5D&flags=g&testString=%E2%82%AC%20-1.234%2C56%0A12%20EUR
  const cleaned = raw.trim().replace(/[^\d,.-]/g, "");
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  const decimalSeparator = lastComma > lastDot ? "," : ".";
  const thousandsSeparator = decimalSeparator === "," ? "." : ",";

  const separatorCount = cleaned.split(decimalSeparator).length - 1;
  const fraction = cleaned.slice(cleaned.lastIndexOf(decimalSeparator) + 1);
  const THOUSANDS_GROUP = 3;
  // "1.234" and "1,234" are ambiguous: a single separator followed by exactly 3 digits is read as thousands.
  // Only for dots: Spanish "12.500" means twelve thousand five hundred, while "1,234" stays a decimal comma.
  const onlyDots = lastComma === -1;
  const repeatedSeparator = separatorCount > 1;
  const decimalIsThousands =
    repeatedSeparator || (onlyDots && separatorCount === 1 && fraction.length === THOUSANDS_GROUP);

  const groupSeparator = decimalIsThousands ? decimalSeparator : thousandsSeparator;
  const integerPart = decimalIsThousands ? cleaned : cleaned.slice(0, Math.max(0, cleaned.lastIndexOf(decimalSeparator)) || cleaned.length);
  if (integerPart.includes(decimalSeparator) && !decimalIsThousands) return null;
  const groups = integerPart.split(groupSeparator);
  const wellGrouped = groups.slice(1).every((g) => g.length === THOUSANDS_GROUP);
  if (!wellGrouped) return null;

  const normalized = decimalIsThousands
    ? cleaned.split(decimalSeparator).join("")
    : cleaned.split(thousandsSeparator).join("").replace(decimalSeparator, ".");

  // Accepts an optional minus, digits, and an optional fraction: matches "-1234.56" and "12", rejects "1.2.3" and "-".
  // https://regex101.com/?flavor=javascript&regex=%5E-%3F%5Cd%2B(%5C.%5Cd%2B)%3F%24&testString=-1234.56%0A12%0A1.2.3%0A-
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? toCents(value) : null;
}

/** Plain decimal string for an input field: 123456 → "1234,56". */
export const centsToInputValue = (cents: Cents): string =>
  fromCents(cents).toFixed(DECIMAL_DIGITS).replace(".", ",");

interface FormatMoneyOptions {
  readonly currency: Currency;
  readonly showDecimals?: boolean;
  /** Prefix positive values with "+" (used for deltas and income). */
  readonly signed?: boolean;
  readonly compact?: boolean;
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(key: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const cached = formatterCache.get(key);
  if (cached) return cached;
  const formatter = new Intl.NumberFormat(LOCALE, options);
  formatterCache.set(key, formatter);
  return formatter;
}

export function formatMoney(cents: Cents, { currency, showDecimals = true, signed = false, compact = false }: FormatMoneyOptions): string {
  const digits = showDecimals && !compact ? DECIMAL_DIGITS : 0;
  const key = `${currency}|${digits}|${signed}|${compact}`;
  const formatter = getFormatter(key, {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: signed ? "exceptZero" : "auto",
    notation: compact ? "compact" : "standard",
    // es-ES omits the thousands separator for 4-digit numbers by default; always group for scanability.
    useGrouping: "always",
  });
  return formatter.format(fromCents(cents)).replace(HYPHEN, MINUS);
}

/** Typographic minus: same width as "+", aligns in tabular columns. */
const HYPHEN = "-";
const MINUS = "\u2212";

const percentFormatter = (signed: boolean, digits: number): Intl.NumberFormat =>
  getFormatter(`pct|${signed}|${digits}`, {
    style: "percent",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    signDisplay: signed ? "exceptZero" : "auto",
  });

/** `ratio` is a fraction: 0.153 → "15,3 %". */
export const formatPercent = (ratio: number, { signed = false, digits = 1 } = {}): string =>
  percentFormatter(signed, digits).format(ratio).replace(HYPHEN, MINUS);
