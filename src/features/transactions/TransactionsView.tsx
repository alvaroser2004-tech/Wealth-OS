"use client";

import { NavLink as Link } from "@/components/layout/NavLink";
import { FileUp, ListPlus, Plus, Search, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { toneClass } from "@/components/ui/Amount";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select, TextInput } from "@/components/ui/Field";
import { EmptyState, List } from "@/components/ui/misc";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { normalizeText } from "@/lib/data/categories";
import { useDataStore } from "@/lib/data/store";
import { useUIStore } from "@/lib/data/ui-store";
import type { Transaction, TransactionType } from "@/lib/data/types";
import { computeCashFlow } from "@/lib/finance/summary";
import { useAccountMap, useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";
import { formatMonthLong } from "@/lib/utils/dates";
import { AccountOptions } from "./TransactionForm";
import { TransactionRow } from "./TransactionRow";

type TypeFilter = "all" | TransactionType;
const TYPE_FILTERS = [
  { value: "all", label: "Todos" },
  { value: "expense", label: "Gastos" },
  { value: "income", label: "Ingresos" },
  { value: "transfer", label: "Transf." },
] as const satisfies readonly { value: TypeFilter; label: string }[];

const PAGE_SIZE = 60;
const ALL = "all";
const MONTH_KEY_LENGTH = "YYYY-MM".length;

export function TransactionsView() {
  const transactions = useDataStore((s) => s.transactions);
  const accountsList = useDataStore((s) => s.accounts);
  const mainCurrency = useDataStore((s) => s.settings.currency);
  const deleteTransaction = useDataStore((s) => s.deleteTransaction);
  const restoreTransaction = useDataStore((s) => s.restoreTransaction);
  const openEdit = useUIStore((s) => s.openEditTransaction);
  const openNew = useUIStore((s) => s.openNewTransaction);
  const accounts = useAccountMap();
  const { money } = useFormat();

  const [query, setQuery] = useState("");
  const [type, setType] = useState<TypeFilter>("all");
  const [accountId, setAccountId] = useState(ALL);
  const [month, setMonth] = useState(ALL);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const months = useMemo(
    () => [...new Set(transactions.map((t) => t.date.slice(0, MONTH_KEY_LENGTH)))].sort().reverse(),
    [transactions],
  );

  const filtered = useMemo(() => {
    const q = normalizeText(query);
    return transactions
      .filter((t) => type === ALL || t.type === type)
      .filter((t) => accountId === ALL || t.accountId === accountId || t.toAccountId === accountId)
      .filter((t) => month === ALL || t.date.startsWith(month))
      .filter((t) => !q || normalizeText(`${t.description} ${t.category}`).includes(q))
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }, [transactions, type, accountId, month, query]);

  const flow = useMemo(() => {
    const counted = new Set(accountsList.filter((a) => a.currency === mainCurrency).map((a) => a.id));
    return computeCashFlow(filtered, "0000-01-01", "9999-12-31", counted);
  }, [filtered, accountsList, mainCurrency]);

  const visible = filtered.slice(0, limit);
  const groups = visible.reduce<{ month: string; items: Transaction[] }[]>((acc, t) => {
    const month = t.date.slice(0, MONTH_KEY_LENGTH);
    const last = acc.at(-1);
    if (last?.month === month) last.items.push(t);
    else acc.push({ month, items: [t] });
    return acc;
  }, []);
  const countedIds = useMemo(() => new Set(accountsList.filter((a) => a.currency === mainCurrency).map((a) => a.id)), [accountsList, mainCurrency]);

  const remove = (t: Transaction) => {
    const result = deleteTransaction(t.id);
    if (!result.ok) return toast.error(result.error);
    toast.success("Movimiento eliminado", { label: "Deshacer", onClick: () => restoreTransaction(result.value) });
  };

  const isFiltering = query || type !== ALL || accountId !== ALL || month !== ALL;

  return (
    <>
      <PageHeader
        title="Movimientos"
        description="Ingresos, gastos y transferencias entre tus cuentas."
        actions={
          <>
            <Link
              href="/movimientos/importar"
              className="pressable inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] border border-line-strong bg-surface px-4 text-[0.875rem] font-medium hover:bg-surface-muted"
            >
              <FileUp size={16} strokeWidth={1.75} />
              Importar
            </Link>
            <Button variant="primary" icon={<Plus size={17} strokeWidth={2} />} onClick={() => openNew()}>
              Nuevo movimiento
            </Button>
          </>
        }
      />

      {transactions.length ? (
        <Card>
          <div className="flex flex-col gap-3 border-b border-line px-4 py-4 sm:px-5">
            <div className="flex flex-col gap-3 md:flex-row">
              <div className="relative flex-1">
                <Search size={16} strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" />
                <TextInput
                  type="search"
                  aria-label="Buscar movimientos"
                  placeholder="Buscar por descripción o categoría"
                  className="pl-10"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setLimit(PAGE_SIZE);
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3 md:w-[26rem]">
                <Select aria-label="Filtrar por cuenta" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value={ALL}>Todas las cuentas</option>
                  <AccountOptions accounts={accountsList} />
                </Select>
                <Select aria-label="Filtrar por mes" value={month} onChange={(e) => setMonth(e.target.value)}>
                  <option value={ALL}>Todos los meses</option>
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthLong(`${m}-01`)}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <SegmentedControl label="Tipo de movimiento" options={TYPE_FILTERS} value={type} onChange={setType} size="sm" className="sm:w-80" />
              <dl className="flex gap-5 text-[0.75rem]">
                {[
                  { label: "Ingresos", value: flow.income, signed: true },
                  { label: "Gastos", value: -flow.expenses, signed: true },
                  { label: "Neto", value: flow.savings, signed: true },
                ].map((s) => (
                  <div key={s.label}>
                    <dt className="text-ink-3">{s.label}</dt>
                    <dd className={cn("num font-medium", s.label === "Gastos" ? "text-ink" : toneClass(s.value))}>{money(s.value, { signed: s.signed })}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {groups.length ? (
            <div className="px-3 pb-3 sm:px-4">
              {groups.map((g) => {
                const monthFlow = computeCashFlow(g.items, "0000-01-01", "9999-12-31", countedIds);
                return (
                <section key={g.month} aria-label={formatMonthLong(`${g.month}-01`)}>
                  <h3 className="flex items-baseline justify-between px-2 pt-5 pb-1.5 text-[0.75rem] font-medium text-ink-3">
                    <span className="first-letter:uppercase">{formatMonthLong(`${g.month}-01`)}</span>
                    <span className={cn("num", toneClass(monthFlow.savings))}>{money(monthFlow.savings, { signed: true })}</span>
                  </h3>
                  <List>
                    {g.items.map((t) => (
                      <TransactionRow
                        key={t.id}
                        transaction={t}
                        accounts={accounts}
                        onSelect={openEdit}
                        trailing={
                          <Button variant="ghost" size="sm" iconOnly aria-label={`Eliminar ${t.description}`} icon={<Trash2 size={15} strokeWidth={1.75} />} onClick={() => remove(t)} />
                        }
                      />
                    ))}
                  </List>
                </section>
                );
              })}
              {filtered.length > limit && (
                <div className="flex justify-center pt-4 pb-2">
                  <Button size="sm" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                    Mostrar más ({filtered.length - limit} restantes)
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <EmptyState
              icon={<Search size={20} strokeWidth={1.75} />}
              title="Sin resultados"
              description="Ningún movimiento coincide con los filtros."
              action={
                isFiltering && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setQuery("");
                      setType(ALL);
                      setAccountId(ALL);
                      setMonth(ALL);
                    }}
                  >
                    Quitar filtros
                  </Button>
                )
              }
            />
          )}
        </Card>
      ) : (
        <Card>
          <EmptyState
            icon={<ListPlus size={20} strokeWidth={1.75} />}
            title="Aún no hay movimientos"
            description="Añádelos uno a uno o impórtalos desde un archivo CSV o Excel de tu banco."
            action={
              <div className="flex gap-2">
                <Link href="/movimientos/importar" className="pressable inline-flex h-8 items-center rounded-[0.625rem] border border-line-strong px-3 text-[0.8125rem] font-medium">
                  Importar archivo
                </Link>
                <Button variant="primary" size="sm" onClick={() => openNew()}>
                  Añadir movimiento
                </Button>
              </div>
            }
          />
        </Card>
      )}
    </>
  );
}
