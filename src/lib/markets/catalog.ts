import { z } from "zod";

export const ASSET_CATEGORIES = {
  index: "Índices",
  stock: "Acciones",
  fund: "ETF y fondos",
  crypto: "Criptomonedas",
} as const;
export type AssetCategory = keyof typeof ASSET_CATEGORIES;

const MAX_SYMBOL_LENGTH = 20;
const MAX_NAME_LENGTH = 80;

export const CatalogAssetSchema = z.object({
  /** Provider symbol, e.g. "AAPL" or "BTC/USD". */
  symbol: z.string().min(1).max(MAX_SYMBOL_LENGTH),
  name: z.string().min(1).max(MAX_NAME_LENGTH),
  category: z.enum(["index", "stock", "fund", "crypto"]),
  /** For index proxies: the index this ETF replicates (the index itself is not offered by the provider). */
  tracks: z.string().optional(),
  /** Short, factual caveat shown with the asset. */
  note: z.string().optional(),
});
export type CatalogAsset = z.infer<typeof CatalogAssetSchema>;

/**
 * Default watch universe. Every symbol was checked against Twelve Data on the free
 * Basic plan (US listings + crypto). Indices are not offered by the provider, so
 * each is followed through the ETF that replicates it, and labelled as such.
 */
export const DEFAULT_ASSETS: readonly CatalogAsset[] = [
  { symbol: "SPY", name: "S&P 500", category: "index", tracks: "S&P 500", note: "Vía el ETF SPDR S&P 500 (SPY)" },
  { symbol: "QQQ", name: "Nasdaq 100", category: "index", tracks: "Nasdaq-100", note: "Vía el ETF Invesco QQQ (QQQ)" },
  { symbol: "URTH", name: "MSCI World", category: "index", tracks: "MSCI World", note: "Vía el ETF iShares MSCI World (URTH)" },
  { symbol: "FEZ", name: "Euro Stoxx 50", category: "index", tracks: "EURO STOXX 50", note: "Vía el ETF SPDR EURO STOXX 50 (FEZ), cotiza en USD" },

  { symbol: "NVDA", name: "NVIDIA", category: "stock" },
  { symbol: "AAPL", name: "Apple", category: "stock" },
  { symbol: "MSFT", name: "Microsoft", category: "stock" },
  { symbol: "AMZN", name: "Amazon", category: "stock" },
  { symbol: "TSLA", name: "Tesla", category: "stock" },
  { symbol: "GOOGL", name: "Alphabet", category: "stock" },
  { symbol: "META", name: "Meta Platforms", category: "stock" },

  { symbol: "VOO", name: "Vanguard S&P 500", category: "fund" },
  { symbol: "IVV", name: "iShares Core S&P 500", category: "fund" },
  { symbol: "URTH", name: "iShares MSCI World", category: "fund" },
  {
    symbol: "VT",
    name: "Vanguard Total World",
    category: "fund",
    note: "Equivalente cotizado en EE. UU. a Vanguard FTSE All-World (replica el FTSE Global All Cap). La versión UCITS (VWCE) requiere el plan Grow de Twelve Data.",
  },

  { symbol: "BTC/USD", name: "Bitcoin", category: "crypto" },
  { symbol: "ETH/USD", name: "Ethereum", category: "crypto" },
];

export const DEFAULT_FAVORITES: readonly string[] = ["SPY", "NVDA", "BTC/USD"];

/** Assets the user adds from search are tracked too; capped to protect the daily API budget. */
export const MAX_CUSTOM_ASSETS = 8;

// Valid provider symbols: letters, digits, dot, dash and one slash pair. Matches "AAPL", "BRK.B", "BTC/USD"; rejects "AAPL;DROP", "a b".
// https://regex101.com/?flavor=javascript&regex=%5E%5BA-Z0-9.%5C-%5D%7B1%2C12%7D(%5C%2F%5BA-Z0-9%5D%7B2%2C8%7D)%3F%24&flags=i&testString=AAPL%0ABRK.B%0ABTC%2FUSD%0AAAPL%3BDROP%0Aa%20b
export const SYMBOL_PATTERN = /^[A-Z0-9.-]{1,12}(\/[A-Z0-9]{2,8})?$/i;

export const isCryptoSymbol = (symbol: string): boolean => symbol.includes("/");

/** Unique symbols of the default universe plus the user's own additions. */
export const trackedSymbols = (custom: readonly CatalogAsset[]): string[] => [
  ...new Set([...DEFAULT_ASSETS.map((a) => a.symbol), ...custom.map((a) => a.symbol)]),
];
