"use client";

import { NavLink as Link } from "@/components/layout/NavLink";
import { ArrowLeft, CheckCircle2, FileSpreadsheet, Lock, Upload } from "lucide-react";
import { useMemo, useRef, useState, type DragEvent } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Checkbox, Field, Select } from "@/components/ui/Field";
import { Badge } from "@/components/ui/misc";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { AccountOptions } from "@/features/transactions/TransactionForm";
import { useDataStore } from "@/lib/data/store";
import {
  DATE_ORDERS,
  MAPPABLE_FIELDS,
  guessAmountMode,
  guessDateOrder,
  guessMapping,
  prepareRows,
  type AmountMode,
  type CellValue,
  type ColumnMapping,
  type DateOrder,
  type MappableField,
  type PreparedRow,
  type RowStatus,
} from "@/lib/import/prepare";
import { ImportFileError, MAX_FILE_MB, MAX_ROWS, readSpreadsheet, type SpreadsheetData } from "@/lib/import/read-file";
import { useAccountMap, useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";
import { todayISO, toISODate } from "@/lib/utils/dates";

const AMOUNT_MODES = [
  { value: "single", label: "Una columna (+/−)" },
  { value: "split", label: "Cargo y abono" },
] as const satisfies readonly { value: AmountMode; label: string }[];

const FIELDS_BY_MODE: Record<AmountMode, readonly MappableField[]> = {
  single: ["date", "description", "amount", "category"],
  split: ["date", "description", "debit", "credit", "category"],
};

const STATUS_BADGE: Record<RowStatus, { label: string; tone: "positive" | "warning" | "negative" }> = {
  valid: { label: "Válido", tone: "positive" },
  duplicate: { label: "Duplicado", tone: "warning" },
  invalid: { label: "Error", tone: "negative" },
};

/** Rendering thousands of rows hurts; the summary counts always cover the whole file. */
const PREVIEW_LIMIT = 300;
const NO_HEADER = -1;
const UNMAPPED = "";
/** Header candidates offered in the selector, and how much of each row to show as its label. */
const HEADER_OPTIONS = 15;
const HEADER_LABEL_CHARS = 60;

interface Config {
  readonly headerIndex: number;
  readonly mapping: ColumnMapping;
  readonly amountMode: AmountMode;
  readonly dateOrder: DateOrder;
}

function initialConfig(data: SpreadsheetData): Config {
  const header = data.rows[data.headerIndex] ?? [];
  const mapping = data.headerIndex === NO_HEADER ? guessMapping([]) : guessMapping(header);
  const dateSamples = data.rows.slice(data.headerIndex + 1).map((r) => (mapping.date === null ? null : (r[mapping.date] ?? null)));
  return { headerIndex: data.headerIndex, mapping, amountMode: guessAmountMode(mapping), dateOrder: guessDateOrder(dateSamples) };
}

const cellLabel = (cell: CellValue): string => (cell instanceof Date ? toISODate(cell) : String(cell ?? ""));

function Dropzone({ onFile, busy }: { readonly onFile: (file: File) => void; readonly busy: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) onFile(file);
  };
  return (
    <Card>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          "m-3 flex flex-col items-center rounded-2xl border border-dashed px-6 py-14 text-center transition-colors duration-150",
          dragging ? "border-focus bg-[color-mix(in_srgb,var(--focus)_6%,transparent)]" : "border-line-strong",
        )}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-sunken text-ink-2">
          <Upload size={20} strokeWidth={1.75} />
        </div>
        <h2 className="mt-4 text-[0.9375rem] font-semibold">Arrastra aquí el extracto de tu banco</h2>
        <p className="mt-1 text-[0.8125rem] text-ink-2">Archivos .csv o .xlsx de hasta {MAX_FILE_MB} MB.</p>
        <Button variant="primary" className="mt-5" disabled={busy} onClick={() => input.current?.click()}>
          {busy ? "Leyendo…" : "Seleccionar archivo"}
        </Button>
        <input
          ref={input}
          type="file"
          accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFile(file);
            // Clearing the DOM input lets the same file be picked again after "Cambiar".
            if (input.current) input.current.value = "";
          }}
        />
        <p className="mt-6 flex items-center gap-1.5 text-[0.75rem] text-ink-3">
          <Lock size={12} strokeWidth={2} />
          El archivo se procesa en tu navegador y no se envía a ningún servidor.
        </p>
      </div>
    </Card>
  );
}

export function ImportView() {
  const accounts = useDataStore((s) => s.accounts);
  const existing = useDataStore((s) => s.transactions);
  const importTransactions = useDataStore((s) => s.importTransactions);
  const accountMap = useAccountMap();
  const { money, date } = useFormat();

  const [data, setData] = useState<SpreadsheetData | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [chosenAccountId, setAccountId] = useState("");
  // Derived, not copied at mount: on a direct visit the view renders before local data has loaded.
  const accountId = accounts.some((a) => a.id === chosenAccountId)
    ? chosenAccountId
    : (accounts.find((a) => a.kind === "bank")?.id ?? accounts[0]?.id ?? "");
  const [applyToBalances, setApplyToBalances] = useState(false);
  const [overrides, setOverrides] = useState<ReadonlyMap<number, boolean>>(new Map());
  const [busy, setBusy] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [imported, setImported] = useState<number | null>(null);

  const loadFile = async (file: File) => {
    setBusy(true);
    setFileError(null);
    try {
      const parsed = await readSpreadsheet(file);
      setData(parsed);
      setConfig(initialConfig(parsed));
      setOverrides(new Map());
    } catch (error) {
      setFileError(error instanceof ImportFileError ? error.message : "No se ha podido leer el archivo.");
    } finally {
      setBusy(false);
    }
  };

  const prepared: PreparedRow[] = useMemo(() => {
    if (!data || !config) return [];
    const rows = data.rows.slice(Math.max(0, config.headerIndex)).slice(0, MAX_ROWS + 1);
    return prepareRows(rows, { ...config, accountId, hasHeader: config.headerIndex !== NO_HEADER }, existing, todayISO()).map((r) => ({
      ...r,
      line: r.line + Math.max(0, config.headerIndex),
    }));
  }, [data, config, accountId, existing]);

  const isIncluded = (row: PreparedRow): boolean => row.status !== "invalid" && (overrides.get(row.line) ?? row.status === "valid");
  const selected = prepared.filter(isIncluded);
  const counts = prepared.reduce<Record<RowStatus, number>>((acc, r) => ({ ...acc, [r.status]: acc[r.status] + 1 }), { valid: 0, duplicate: 0, invalid: 0 });

  const updateConfig = (patch: Partial<Config>) => setConfig((c) => (c ? { ...c, ...patch } : c));
  const updateMapping = (field: MappableField, value: string) =>
    setConfig((c) => (c ? { ...c, mapping: { ...c.mapping, [field]: value === UNMAPPED ? null : Number(value) } } : c));

  const confirm = () => {
    const inputs = selected.flatMap((r) => (r.transaction ? [r.transaction] : []));
    const result = importTransactions(inputs, { applyToBalances });
    if (!result.ok) return toast.error(result.error);
    setImported(result.value);
    toast.success(`${result.value} movimientos importados`);
  };

  const reset = () => {
    setData(null);
    setConfig(null);
    setImported(null);
    setOverrides(new Map());
  };

  const header = (
    <PageHeader
      title="Importar movimientos"
      description="Desde un archivo CSV o Excel exportado de tu banco."
      actions={
        <Link href="/movimientos" className="inline-flex items-center gap-1.5 rounded-lg text-[0.875rem] font-medium text-ink-2 hover:text-ink">
          <ArrowLeft size={16} strokeWidth={1.75} />
          Movimientos
        </Link>
      }
    />
  );

  if (imported !== null) {
    return (
      <>
        {header}
        <Card className="flex flex-col items-center px-6 py-14 text-center">
          <CheckCircle2 size={36} strokeWidth={1.5} className="text-positive" />
          <h2 className="mt-4 text-[1.125rem] font-semibold">{imported} movimientos importados</h2>
          <p className="mt-1 text-[0.875rem] text-ink-2">
            En {accountMap.get(accountId)?.name}. {applyToBalances ? "El saldo de la cuenta se ha actualizado." : "El saldo de la cuenta no se ha modificado."}
          </p>
          <div className="mt-6 flex gap-2">
            <Button onClick={reset}>Importar otro archivo</Button>
            <Link href="/movimientos" className="pressable inline-flex h-10 items-center rounded-[var(--radius-control)] bg-accent px-4 text-[0.875rem] font-medium text-ink-inverse">
              Ver movimientos
            </Link>
          </div>
        </Card>
      </>
    );
  }

  if (!accounts.length) {
    return (
      <>
        {header}
        <Card className="px-6 py-12 text-center text-[0.875rem] text-ink-2">
          Para importar movimientos necesitas al menos una cuenta.{" "}
          <Link href="/patrimonio" className="font-medium text-ink underline underline-offset-2">
            Añade una en Patrimonio
          </Link>
          .
        </Card>
      </>
    );
  }

  if (!data || !config) {
    return (
      <>
        {header}
        <Dropzone onFile={loadFile} busy={busy} />
        {fileError && (
          <p role="alert" className="mt-4 rounded-xl bg-negative-soft px-4 py-3 text-[0.8125rem] text-negative">
            {fileError}
          </p>
        )}
      </>
    );
  }

  const columns = (data.rows[config.headerIndex] ?? data.rows[0] ?? []).map((cell, i) =>
    config.headerIndex === NO_HEADER ? `Columna ${i + 1}` : cellLabel(cell) || `Columna ${i + 1}`,
  );
  const preview = prepared.slice(0, PREVIEW_LIMIT);

  return (
    <>
      {header}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5">
        <Card className="self-start lg:col-span-4">
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                <FileSpreadsheet size={16} strokeWidth={1.75} className="text-ink-2" />
                <span className="truncate">{data.fileName}</span>
              </span>
            }
            action={
              <Button variant="ghost" size="sm" onClick={reset}>
                Cambiar
              </Button>
            }
          />
          <div className="flex flex-col gap-4 px-5 pt-5 pb-6 sm:px-6">
            <Field label="Cuenta de destino">
              {(a11y) => (
                <Select {...a11y} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <AccountOptions accounts={accounts} />
                </Select>
              )}
            </Field>
            <Field label="Fila de encabezados">
              {(a11y) => (
                <Select {...a11y} value={config.headerIndex} onChange={(e) => updateConfig({ headerIndex: Number(e.target.value) })}>
                  <option value={NO_HEADER}>El archivo no tiene encabezados</option>
                  {data.rows.slice(0, HEADER_OPTIONS).map((row, i) => (
                    <option key={i} value={i}>
                      Fila {i + 1}: {row.map(cellLabel).filter(Boolean).join(" · ").slice(0, HEADER_LABEL_CHARS)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>

            <div className="border-t border-line pt-4">
              <p className="mb-3 text-[0.8125rem] font-medium text-ink">Asociar columnas</p>
              <SegmentedControl label="Formato del importe" options={AMOUNT_MODES} value={config.amountMode} onChange={(amountMode) => updateConfig({ amountMode })} size="sm" />
              <div className="mt-3 flex flex-col gap-3">
                {FIELDS_BY_MODE[config.amountMode].map((field) => (
                  <Field key={field} label={MAPPABLE_FIELDS[field]} optional={field === "category"}>
                    {(a11y) => (
                      <Select {...a11y} value={config.mapping[field] ?? UNMAPPED} onChange={(e) => updateMapping(field, e.target.value)}>
                        <option value={UNMAPPED}>— Sin asociar —</option>
                        {columns.map((label, i) => (
                          <option key={i} value={i}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                ))}
                <Field label="Formato de fecha">
                  {(a11y) => (
                    <Select {...a11y} value={config.dateOrder} onChange={(e) => updateConfig({ dateOrder: e.target.value as DateOrder })}>
                      {(Object.keys(DATE_ORDERS) as DateOrder[]).map((key) => (
                        <option key={key} value={key}>
                          {DATE_ORDERS[key]}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </div>
            </div>

            <div className="border-t border-line pt-4">
              <Checkbox
                checked={applyToBalances}
                onChange={(e) => setApplyToBalances(e.target.checked)}
                label="Actualizar el saldo de la cuenta"
                description="Déjalo desmarcado si el saldo que tienes registrado ya incluye estos movimientos (lo habitual al importar un extracto)."
              />
            </div>
          </div>
        </Card>

        <Card className="min-w-0 lg:col-span-8">
          <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-wrap gap-2">
              <Badge tone="positive">{counts.valid} válidos</Badge>
              <Badge tone="warning">{counts.duplicate} posibles duplicados</Badge>
              <Badge tone="negative">{counts.invalid} con errores</Badge>
            </div>
            <Button variant="primary" disabled={!selected.length} onClick={confirm}>
              Importar {selected.length} {selected.length === 1 ? "movimiento" : "movimientos"}
            </Button>
          </div>
          {data.truncated && (
            <p className="border-b border-line px-5 py-2 text-[0.75rem] text-warning sm:px-6">Solo se procesan las primeras {MAX_ROWS} filas del archivo.</p>
          )}
          <div className="max-h-[36rem] overflow-auto">
            <table className="w-full min-w-[40rem] text-[0.8125rem]">
              <thead className="sticky top-0 z-10 bg-surface text-left text-[0.75rem] text-ink-3 shadow-[0_1px_0_var(--border)]">
                <tr>
                  <th className="w-10 py-2.5 pl-5 font-medium sm:pl-6">
                    <span className="sr-only">Incluir</span>
                  </th>
                  <th className="py-2.5 pr-3 font-medium">Fila</th>
                  <th className="py-2.5 pr-3 font-medium">Fecha</th>
                  <th className="py-2.5 pr-3 font-medium">Descripción</th>
                  <th className="py-2.5 pr-3 font-medium">Categoría</th>
                  <th className="py-2.5 pr-3 text-right font-medium">Importe</th>
                  <th className="py-2.5 pr-5 font-medium sm:pr-6">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {preview.map((row) => {
                  const t = row.transaction;
                  const badge = STATUS_BADGE[row.status];
                  return (
                    <tr key={row.line} className={cn(row.status === "invalid" && "text-ink-3")}>
                      <td className="py-2.5 pl-5 sm:pl-6">
                        <input
                          type="checkbox"
                          aria-label={`Incluir fila ${row.line}`}
                          className="h-4 w-4 cursor-pointer accent-[var(--accent)] disabled:cursor-not-allowed"
                          disabled={row.status === "invalid"}
                          checked={isIncluded(row)}
                          onChange={(e) => setOverrides((m) => new Map(m).set(row.line, e.target.checked))}
                        />
                      </td>
                      <td className="num py-2.5 pr-3 text-ink-3">{row.line}</td>
                      <td className="num py-2.5 pr-3 whitespace-nowrap">{t ? date(t.date) : "—"}</td>
                      <td className="max-w-[16rem] truncate py-2.5 pr-3">{t?.description ?? row.raw.map(cellLabel).filter(Boolean).join(" · ")}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-ink-2">{t?.category ?? "—"}</td>
                      <td className={cn("num py-2.5 pr-3 text-right whitespace-nowrap", t?.type === "income" && "text-positive")}>
                        {t ? money(t.type === "income" ? t.amount : -t.amount, { signed: true }) : "—"}
                      </td>
                      <td className="py-2.5 pr-5 sm:pr-6">
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                        {row.status === "invalid" && <span className="mt-1 block text-[0.6875rem] text-negative">{row.errors.join(" · ")}</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {prepared.length > PREVIEW_LIMIT && (
              <p className="px-6 py-3 text-[0.75rem] text-ink-3">
                Mostrando {PREVIEW_LIMIT} de {prepared.length} filas. El resumen y la importación incluyen todas.
              </p>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
