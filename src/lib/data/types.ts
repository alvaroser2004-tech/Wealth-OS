import { z } from "zod";
import { CatalogAssetSchema, DEFAULT_FAVORITES, MAX_CUSTOM_ASSETS } from "@/lib/markets/catalog";

/**
 * Domain model for Wealth OS.
 *
 * Conventions:
 * - Money is always stored as integer cents (`Cents`) to avoid floating point errors.
 * - Calendar dates are stored as local `YYYY-MM-DD` strings (`ISODate`).
 * - Timestamps are ISO-8601 strings.
 */

export const CURRENCIES = ["EUR", "USD", "GBP", "CHF"] as const;
export type Currency = (typeof CURRENCIES)[number];

const MAX_NAME_LENGTH = 80;
const MAX_INSTITUTION_LENGTH = 60;

// Accepts a calendar date shaped "YYYY-MM-DD": matches "2026-11-29", rejects "29/11/2026" and "2026-1-9".
// https://regex101.com/?flavor=javascript&regex=%5E%5Cd%7B4%7D-%5Cd%7B2%7D-%5Cd%7B2%7D%24&testString=2026-11-29%0A29%2F11%2F2026%0A2026-1-9
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const isoDate = z
  .string()
  .regex(ISO_DATE_PATTERN, "Fecha no válida")
  .refine((v) => !Number.isNaN(new Date(`${v}T00:00:00`).getTime()), "Fecha no válida");

const cents = z.number().int("Importe no válido").finite();
const positiveCents = cents.positive("El importe debe ser mayor que 0");
const name = (label: string) =>
  z.string().trim().min(1, `${label} es obligatorio`).max(MAX_NAME_LENGTH, `${label} es demasiado largo`);

/** A place where money lives: a bank account or a pocket of cash. */
export const AccountKindSchema = z.enum(["bank", "cash"]);
export type AccountKind = z.infer<typeof AccountKindSchema>;

export const AccountSchema = z.object({
  id: z.string(),
  kind: AccountKindSchema,
  name: name("El nombre"),
  /** Bank name. Empty for cash. */
  institution: z.string().trim().max(MAX_INSTITUTION_LENGTH).default(""),
  balance: cents,
  currency: z.enum(CURRENCIES),
  /** Date the balance was last updated (manually or by a movement). */
  balanceUpdatedAt: isoDate,
  createdAt: z.string(),
});
export type Account = z.infer<typeof AccountSchema>;

export const INVESTMENT_TYPES = {
  stocks: "Acciones",
  funds: "Fondos de inversión",
  etf: "ETF",
  bonds: "Renta fija",
  crypto: "Criptomonedas",
  pension: "Plan de pensiones",
  real_estate: "Inmobiliario",
  other: "Otros",
} as const;
export type InvestmentType = keyof typeof INVESTMENT_TYPES;
const investmentTypeKeys = Object.keys(INVESTMENT_TYPES) as [InvestmentType, ...InvestmentType[]];

export const ValuationSchema = z.object({ date: isoDate, value: cents.nonnegative() });
export type Valuation = z.infer<typeof ValuationSchema>;

export const InvestmentSchema = z.object({
  id: z.string(),
  name: name("El nombre"),
  type: z.enum(investmentTypeKeys),
  invested: cents.nonnegative("La cantidad invertida no puede ser negativa"),
  currentValue: cents.nonnegative("El valor actual no puede ser negativo"),
  /** Value history, ascending by date. One entry per day at most. */
  valuations: z.array(ValuationSchema),
  updatedAt: isoDate,
  createdAt: z.string(),
});
export type Investment = z.infer<typeof InvestmentSchema>;

export const TransactionTypeSchema = z.enum(["income", "expense", "transfer"]);
export type TransactionType = z.infer<typeof TransactionTypeSchema>;

export const TransactionSchema = z
  .object({
    id: z.string(),
    type: TransactionTypeSchema,
    description: name("La descripción"),
    /** Always positive. The sign is implied by `type`. */
    amount: positiveCents,
    date: isoDate,
    category: z.string().min(1, "Selecciona una categoría"),
    accountId: z.string().min(1, "Selecciona una cuenta"),
    /** Destination account — transfers only. */
    toAccountId: z.string().nullable(),
    /** Where the record came from. Prepared for bank sync in later versions. */
    source: z.enum(["manual", "import", "demo"]),
    createdAt: z.string(),
  })
  .superRefine((t, ctx) => {
    if (t.type === "transfer") {
      if (!t.toAccountId) {
        ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Selecciona la cuenta de destino" });
      } else if (t.toAccountId === t.accountId) {
        ctx.addIssue({ code: "custom", path: ["toAccountId"], message: "Origen y destino deben ser distintos" });
      }
    }
  });
export type Transaction = z.infer<typeof TransactionSchema>;

export const GoalSchema = z.object({
  id: z.string(),
  name: name("El nombre"),
  target: positiveCents,
  saved: cents.nonnegative("La cantidad acumulada no puede ser negativa"),
  deadline: isoDate.nullable(),
  createdAt: z.string(),
});
export type Goal = z.infer<typeof GoalSchema>;

export const DATE_FORMATS = {
  numeric: "31/12/2026",
  short: "31 dic 2026",
  long: "31 de diciembre de 2026",
} as const;
export type DateFormat = keyof typeof DATE_FORMATS;

export const SettingsSchema = z.object({
  currency: z.enum(CURRENCIES),
  dateFormat: z.enum(["numeric", "short", "long"]),
  theme: z.enum(["system", "light", "dark"]),
  /** Privacy mode: mask every amount on screen. */
  hideAmounts: z.boolean(),
  showDecimals: z.boolean(),
});
export type Settings = z.infer<typeof SettingsSchema>;
export type Theme = Settings["theme"];

export const DEFAULT_SETTINGS: Settings = {
  currency: "EUR",
  dateFormat: "numeric",
  theme: "system",
  hideAmounts: false,
  showDecimals: true,
};

/** Market watchlist preferences. Older saves without it get the defaults. */
export const MarketsPrefsSchema = z.object({
  favorites: z.array(z.string()),
  /** Assets added from search, on top of the default universe. */
  custom: z.array(CatalogAssetSchema).max(MAX_CUSTOM_ASSETS),
});
export type MarketsPrefs = z.infer<typeof MarketsPrefsSchema>;
export const DEFAULT_MARKETS_PREFS: MarketsPrefs = { favorites: [...DEFAULT_FAVORITES], custom: [] };

/** Everything persisted. One versioned document, easy to back up or sync. */
export const DataSnapshotSchema = z.object({
  accounts: z.array(AccountSchema),
  investments: z.array(InvestmentSchema),
  transactions: z.array(TransactionSchema),
  goals: z.array(GoalSchema),
  settings: SettingsSchema,
  markets: MarketsPrefsSchema.default(DEFAULT_MARKETS_PREFS),
  /** True while the dataset is the fictitious demo data. */
  isDemo: z.boolean(),
});
export type DataSnapshot = z.infer<typeof DataSnapshotSchema>;

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };
