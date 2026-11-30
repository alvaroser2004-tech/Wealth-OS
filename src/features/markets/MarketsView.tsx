"use client";

import { GitCompareArrows, Plus, Search, X } from "lucide-react";
import { useCallback, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Dialog } from "@/components/ui/Dialog";
import { Select } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { useDataStore } from "@/lib/data/store";
import { PERIODS, type Period } from "@/lib/markets/analytics";
import { ASSET_CATEGORIES, MAX_CUSTOM_ASSETS, type AssetCategory, type CatalogAsset } from "@/lib/markets/catalog";
import { useMarketsFeed, useSymbolSearch, useTrackedAssets } from "@/lib/markets/feed";
import type { SearchResult } from "@/lib/markets/types";
import { cn } from "@/lib/utils/cn";
import { AssetCard } from "./AssetCard";
import { AssetDetail } from "./AssetDetail";
import { COMPARE_COLORS, CompareChart, MAX_COMPARE } from "./CompareChart";
import { useNow } from "./format";
import { FeedBanner, UpdatedLine } from "./status";

type Filter = "all" | "favorites" | AssetCategory;
const FILTERS: readonly { readonly value: Filter; readonly label: string }[] = [
  { value: "all", label: "Todos" },
  { value: "favorites", label: "Favoritos" },
  { value: "index", label: "Índices" },
  { value: "stock", label: "Acciones" },
  { value: "fund", label: "ETF y fondos" },
  { value: "crypto", label: "Cripto" },
];
const CATEGORIES = Object.keys(ASSET_CATEGORIES) as AssetCategory[];
const PERIOD_OPTIONS = PERIODS.map((p) => ({ value: p, label: p }));
const MIN_QUERY = 2;
const MAX_REMOTE_RESULTS = 6;
/** Plans that include a symbol on the free tier ("Basic") — or unknown, which the quote itself will settle. */
const FREE_PLANS = new Set(["Basic", null]);

/** Provider instrument types → our four sections. */
const TYPE_CATEGORY: Readonly<Record<string, AssetCategory>> = {
  "Common Stock": "stock",
  "Depositary Receipt": "stock",
  "Preferred Stock": "stock",
  REIT: "stock",
  ETF: "fund",
  "Mutual Fund": "fund",
  "Closed-end Fund": "fund",
  "Digital Currency": "crypto",
  Index: "index",
};

const matches = (asset: CatalogAsset, q: string): boolean => [asset.symbol, asset.name, asset.tracks ?? ""].some((field) => field.toLowerCase().includes(q));

function Grid({ children }: { readonly children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">{children}</div>;
}

function Section({ title, count, children }: { readonly title: string; readonly count?: number; readonly children: ReactNode }) {
  return (
    <section className="mt-7 first:mt-0">
      <h2 className="mb-3 flex items-baseline gap-2 text-[1.0625rem] font-semibold tracking-[-0.015em]">
        {title}
        {count !== undefined && <span className="text-[0.8125rem] font-normal text-ink-3">{count}</span>}
      </h2>
      {children}
    </section>
  );
}

function RemoteResults({ query, tracked, onAdd }: { readonly query: string; readonly tracked: ReadonlySet<string>; readonly onAdd: (result: SearchResult) => void }) {
  const search = useSymbolSearch(query);
  const unique = [...new Map(search.results.filter((r) => !tracked.has(r.symbol)).map((r) => [r.symbol, r])).values()].slice(0, MAX_REMOTE_RESULTS);
  if (search.loading) return <p className="px-1 py-3 text-[0.8125rem] text-ink-3">Buscando en Twelve Data…</p>;
  if (search.error) return <p className="px-1 py-3 text-[0.8125rem] text-ink-3">No se pudo buscar: {search.error.message}</p>;
  if (!unique.length) return <p className="px-1 py-3 text-[0.8125rem] text-ink-3">Sin más resultados en Twelve Data.</p>;
  return (
    <ul className="divide-y divide-line">
      {unique.map((r) => {
        const available = FREE_PLANS.has(r.plan);
        return (
          <li key={`${r.symbol}|${r.exchange}`} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.875rem] font-medium">{r.name}</p>
              <p className="truncate text-[0.75rem] text-ink-3">
                {r.symbol} · {r.exchange} · {r.type}
                {r.currency ? ` · ${r.currency}` : ""}
              </p>
            </div>
            {available ? (
              <Button size="sm" icon={<Plus size={14} strokeWidth={2} />} onClick={() => onAdd(r)}>
                Añadir
              </Button>
            ) : (
              <span className="shrink-0 text-[0.75rem] text-ink-3">Requiere plan {r.plan}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function CompareCard({
  symbols,
  candidates,
  names,
  onAdd,
  onRemove,
  onClose,
}: {
  readonly symbols: readonly string[];
  readonly candidates: readonly CatalogAsset[];
  readonly names: Readonly<Record<string, string>>;
  readonly onAdd: (symbol: string) => void;
  readonly onRemove: (symbol: string) => void;
  readonly onClose: () => void;
}) {
  const [period, setPeriod] = useState<Period>("1Y");
  const available = candidates.filter((c) => !symbols.includes(c.symbol));
  return (
    <Card className="mb-6">
      <CardHeader
        title="Comparación"
        description="Variación porcentual desde el inicio del periodo"
        action={<Button variant="ghost" size="sm" iconOnly aria-label="Cerrar comparación" icon={<X size={16} strokeWidth={1.9} />} onClick={onClose} />}
      />
      <div className="px-5 pt-4 pb-5 sm:px-6 sm:pb-6">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {symbols.map((symbol, i) => (
            <span key={symbol} className="inline-flex h-8 items-center gap-2 rounded-full border border-line pr-1 pl-3 text-[0.8125rem]">
              <span className="h-2 w-2 rounded-full" style={{ background: COMPARE_COLORS[i] }} aria-hidden />
              {names[symbol] ?? symbol}
              <button type="button" onClick={() => onRemove(symbol)} aria-label={`Quitar ${names[symbol] ?? symbol} de la comparación`} className="flex h-6 w-6 items-center justify-center rounded-full text-ink-3 hover:bg-surface-sunken hover:text-ink">
                <X size={13} strokeWidth={2} />
              </button>
            </span>
          ))}
          {symbols.length < MAX_COMPARE && (
            <Select aria-label="Añadir activo a la comparación" value="" onChange={(e) => e.target.value && onAdd(e.target.value)} className="h-8 w-auto min-w-44 text-[0.8125rem]">
              <option value="">Añadir activo…</option>
              {available.map((c) => (
                <option key={c.symbol} value={c.symbol}>
                  {c.name} ({c.symbol})
                </option>
              ))}
            </Select>
          )}
        </div>
        <SegmentedControl size="sm" label="Periodo de la comparación" options={PERIOD_OPTIONS} value={period} onChange={setPeriod} className="mb-4" />
        {symbols.length ? <CompareChart symbols={symbols} names={names} period={period} /> : <p className="py-10 text-center text-[0.8125rem] text-ink-3">Elige hasta {MAX_COMPARE} activos para compararlos.</p>}
      </div>
    </Card>
  );
}

/** Markets: live quotes by category, search, favourites, detail and comparison. */
export function MarketsView() {
  const feed = useMarketsFeed();
  const { assets } = useTrackedAssets();
  const favorites = useDataStore((s) => s.markets.favorites);
  const custom = useDataStore((s) => s.markets.custom);
  const toggleFavorite = useDataStore((s) => s.toggleFavorite);
  const addCustomAsset = useDataStore((s) => s.addCustomAsset);
  const removeCustomAsset = useDataStore((s) => s.removeCustomAsset);
  const now = useNow();

  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [compare, setCompare] = useState<readonly string[] | null>(null);

  const names = useMemo(() => Object.fromEntries(assets.map((a) => [a.symbol, a.name])), [assets]);
  const tracked = useMemo(() => new Set(assets.map((a) => a.symbol)), [assets]);
  const q = query.trim().toLowerCase();
  const searching = q.length >= MIN_QUERY;
  const opened = assets.find((a) => a.symbol === open) ?? null;

  const onOpen = useCallback((symbol: string) => setOpen(symbol), []);
  const onToggleFavorite = useCallback((symbol: string) => toggleFavorite(symbol), [toggleFavorite]);
  const addToCompare = (symbol: string) => setCompare((c) => [...new Set([...(c ?? []), symbol])].slice(0, MAX_COMPARE));

  const add = (r: SearchResult) => {
    const result = addCustomAsset({ symbol: r.symbol, name: r.name, category: TYPE_CATEGORY[r.type] ?? "stock" });
    if (!result.ok) return toast.error(result.error);
    toast.success(`${r.name} añadido a favoritos`);
    setQuery("");
  };
  const remove = (symbol: string) => {
    removeCustomAsset(symbol);
    setOpen(null);
    setCompare((c) => c?.filter((s) => s !== symbol) ?? null);
  };

  const card = (asset: CatalogAsset) => (
    <AssetCard key={asset.symbol} asset={asset} entry={feed.entries[asset.symbol]} favorite={favorites.includes(asset.symbol)} now={now} onOpen={onOpen} onToggleFavorite={onToggleFavorite} />
  );
  const favoriteAssets = favorites.flatMap((symbol) => assets.filter((a) => a.symbol === symbol));

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <UpdatedLine updatedAt={feed.updatedAt} now={now} />
        <Button size="sm" icon={<GitCompareArrows size={15} strokeWidth={1.9} />} onClick={() => setCompare((c) => c ?? [])} disabled={compare !== null} className="self-start sm:self-auto">
          Comparar activos
        </Button>
      </div>

      <FeedBanner status={feed.status} limit={feed.limit} networkError={feed.networkError} className="mb-5" />

      {compare !== null && (
        <CompareCard
          symbols={compare}
          candidates={assets}
          names={names}
          onAdd={addToCompare}
          onRemove={(symbol) => setCompare((c) => c?.filter((s) => s !== symbol) ?? null)}
          onClose={() => setCompare(null)}
        />
      )}

      <div className="relative mb-4">
        <Search size={16} strokeWidth={1.9} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" aria-hidden />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar activo o símbolo"
          aria-label="Buscar activos"
          className="h-11 w-full rounded-[var(--radius-control)] border border-line bg-surface pr-4 pl-10 text-[0.9375rem] text-ink shadow-[var(--shadow-card)] outline-none placeholder:text-ink-3 focus-visible:border-accent focus-visible:ring-3 focus-visible:ring-accent/15"
        />
      </div>

      {searching ? (
        <>
          <Section title="En tu lista">
            {assets.some((a) => matches(a, q)) ? <Grid>{assets.filter((a) => matches(a, q)).map(card)}</Grid> : <p className="text-[0.8125rem] text-ink-3">Ningún activo de tu lista coincide.</p>}
          </Section>
          <Section title="Añadir desde Twelve Data">
            <Card className="px-4 py-1 sm:px-5">
              {feed.status === "unavailable" ? (
                <p className="py-3 text-[0.8125rem] text-ink-3">La búsqueda necesita el servidor de la app; no está disponible en la vista de prueba.</p>
              ) : (
                <RemoteResults query={q} tracked={tracked} onAdd={add} />
              )}
            </Card>
            <p className="mt-2 text-[0.75rem] text-ink-3">
              Puedes añadir hasta {MAX_CUSTOM_ASSETS} activos ({custom.length} añadidos). El plan gratuito de Twelve Data incluye mercados de EE. UU. y criptomonedas.
            </p>
          </Section>
        </>
      ) : (
        <>
          <div className="-mx-4 mb-5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0" role="tablist" aria-label="Categorías">
            <div className="flex w-max gap-2">
              {FILTERS.map((f) => (
                <button
                  key={f.value}
                  type="button"
                  role="tab"
                  aria-selected={filter === f.value}
                  onClick={() => setFilter(f.value)}
                  className={cn(
                    "h-8 rounded-full px-3.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-150",
                    filter === f.value ? "bg-ink text-ink-inverse" : "bg-surface-sunken text-ink-2 hover:text-ink",
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div key={filter} className="chart-in">
            {filter === "favorites" && (
              <Section title="Favoritos" count={favoriteAssets.length}>
                {favoriteAssets.length ? <Grid>{favoriteAssets.map(card)}</Grid> : <p className="text-[0.8125rem] text-ink-3">Marca activos con la estrella para tenerlos aquí y en el Resumen.</p>}
              </Section>
            )}
            {CATEGORIES.filter((c) => filter === "all" || filter === c).map((category) => {
              const items = assets.filter((a) => a.category === category);
              return (
                <Section key={category} title={ASSET_CATEGORIES[category]} count={items.length}>
                  {category === "index" && <p className="-mt-1.5 mb-3 text-[0.75rem] text-ink-3">Twelve Data no ofrece los índices en sí: cada uno se sigue a través del ETF que lo replica.</p>}
                  <Grid>{items.map(card)}</Grid>
                </Section>
              );
            })}
          </div>
        </>
      )}

      <Dialog open={opened !== null} onClose={() => setOpen(null)} title={opened?.name ?? ""} description={opened ? `${opened.symbol} · ${ASSET_CATEGORIES[opened.category]}` : undefined} wide>
        {opened && (
          <AssetDetail
            asset={opened}
            entry={feed.entries[opened.symbol]}
            favorite={favorites.includes(opened.symbol)}
            custom={custom.some((c) => c.symbol === opened.symbol)}
            comparing={compare?.includes(opened.symbol) ?? false}
            now={now}
            onToggleFavorite={onToggleFavorite}
            onCompare={(symbol) => {
              addToCompare(symbol);
              setOpen(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onRemove={remove}
          />
        )}
      </Dialog>
    </>
  );
}
