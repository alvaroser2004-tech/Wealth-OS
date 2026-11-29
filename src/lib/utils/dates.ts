import type { DateFormat } from "@/lib/data/types";

/** Local calendar date as "YYYY-MM-DD". String comparison equals chronological order. */
export type ISODate = string;

const LOCALE = "es-ES";
const PAD = 2;
const MS_PER_DAY = 86_400_000;

const pad = (n: number): string => String(n).padStart(PAD, "0");

export const toISODate = (d: Date): ISODate => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Noon avoids DST edges when doing day arithmetic. */
export const fromISODate = (iso: ISODate): Date => {
  const [y, m, d] = iso.split("-").map(Number);
  const NOON = 12;
  return new Date(y, m - 1, d, NOON);
};

export const todayISO = (): ISODate => toISODate(new Date());

export const addDays = (iso: ISODate, days: number): ISODate => {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
};

export const addMonths = (iso: ISODate, months: number): ISODate => {
  const d = fromISODate(iso);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, lastDay));
  return toISODate(d);
};

export const daysBetween = (from: ISODate, to: ISODate): number =>
  Math.round((fromISODate(to).getTime() - fromISODate(from).getTime()) / MS_PER_DAY);

export const startOfMonth = (iso: ISODate): ISODate => `${iso.slice(0, "YYYY-MM".length)}-01`;

export const isValidISODate = (iso: string): boolean => {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return false;
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
};

const FORMAT_OPTIONS: Record<DateFormat, Intl.DateTimeFormatOptions> = {
  numeric: { day: "2-digit", month: "2-digit", year: "numeric" },
  short: { day: "numeric", month: "short", year: "numeric" },
  long: { day: "numeric", month: "long", year: "numeric" },
};

const formatters = new Map<string, Intl.DateTimeFormat>();
const getFormatter = (key: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => {
  const cached = formatters.get(key);
  if (cached) return cached;
  const f = new Intl.DateTimeFormat(LOCALE, options);
  formatters.set(key, f);
  return f;
};

export const formatDate = (iso: ISODate, format: DateFormat): string =>
  getFormatter(format, FORMAT_OPTIONS[format]).format(fromISODate(iso)).replace(".", "");

/** "29 nov" — compact label for chart axes and lists. */
export const formatDayMonth = (iso: ISODate): string =>
  getFormatter("dm", { day: "numeric", month: "short" }).format(fromISODate(iso)).replace(".", "");

/** "nov 2026" */
export const formatMonthYear = (iso: ISODate): string =>
  getFormatter("my", { month: "short", year: "numeric" }).format(fromISODate(iso)).replace(".", "");

/** "noviembre de 2026" */
export const formatMonthLong = (iso: ISODate): string =>
  getFormatter("ml", { month: "long", year: "numeric" }).format(fromISODate(iso));

/** Relative label for recent dates: "Hoy", "Ayer", or the formatted date. */
export function formatRelativeDate(iso: ISODate, format: DateFormat, today: ISODate = todayISO()): string {
  const diff = daysBetween(iso, today);
  const RELATIVE: Record<number, string> = { 0: "Hoy", 1: "Ayer" };
  return RELATIVE[diff] ?? formatDate(iso, format);
}
