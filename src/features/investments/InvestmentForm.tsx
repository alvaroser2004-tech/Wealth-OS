"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { DialogActions } from "@/components/ui/Dialog";
import { Field, MoneyInput, Select, TextInput } from "@/components/ui/Field";
import { toast } from "@/components/ui/Toast";
import { toneClass } from "@/components/ui/Amount";
import { useDataStore, type InvestmentInput } from "@/lib/data/store";
import { INVESTMENT_TYPES, type Investment, type InvestmentType } from "@/lib/data/types";
import { centsToInputValue, parseAmount } from "@/lib/finance/money";
import { computePerformance } from "@/lib/finance/summary";
import { currencySymbol, useFormat } from "@/lib/hooks/useFinance";
import { cn } from "@/lib/utils/cn";
import { todayISO } from "@/lib/utils/dates";

type Errors = Partial<Record<keyof InvestmentInput, string>>;

export function InvestmentForm({ editing, onDone }: { readonly editing: Investment | null; readonly onDone: () => void }) {
  const addInvestment = useDataStore((s) => s.addInvestment);
  const updateInvestment = useDataStore((s) => s.updateInvestment);
  const currency = useDataStore((s) => s.settings.currency);
  const { money, percent, date } = useFormat();

  const [name, setName] = useState(editing?.name ?? "");
  const [type, setType] = useState<InvestmentType>(editing?.type ?? "funds");
  const [invested, setInvested] = useState(editing ? centsToInputValue(editing.invested) : "");
  const [currentValue, setCurrentValue] = useState(editing ? centsToInputValue(editing.currentValue) : "");
  const [since, setSince] = useState(todayISO());
  const [errors, setErrors] = useState<Errors>({});

  const investedCents = parseAmount(invested);
  const valueCents = parseAmount(currentValue);
  const preview = investedCents !== null && valueCents !== null ? computePerformance([{ invested: investedCents, currentValue: valueCents }]) : null;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: Errors = {
      ...(investedCents === null || investedCents < 0 ? { invested: "Introduce la cantidad invertida" } : {}),
      ...(valueCents === null || valueCents < 0 ? { currentValue: "Introduce el valor actual" } : {}),
    };
    if (investedCents === null || valueCents === null || Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }
    const input: InvestmentInput = { name, type, invested: investedCents, currentValue: valueCents, since };
    const result = editing ? updateInvestment(editing.id, input) : addInvestment(input);
    if (!result.ok) {
      // fieldErrors is keyed by schema path; Investment schema paths match InvestmentInput keys.
      setErrors((result.fieldErrors as Errors | undefined) ?? { name: result.error });
      return;
    }
    toast.success(editing ? "Inversión actualizada" : "Inversión añadida");
    onDone();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 pt-2">
      <Field label="Nombre del activo" error={errors.name}>
        {(a11y) => <TextInput {...a11y} autoFocus value={name} maxLength={80} placeholder="Ej. Fondo indexado global" onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label="Tipo de inversión" error={errors.type}>
        {(a11y) => (
          <Select {...a11y} value={type} onChange={(e) => setType(e.target.value as InvestmentType)}>
            {(Object.keys(INVESTMENT_TYPES) as InvestmentType[]).map((key) => (
              <option key={key} value={key}>
                {INVESTMENT_TYPES[key]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Cantidad invertida" error={errors.invested}>
          {(a11y) => <MoneyInput {...a11y} currencySymbol={currencySymbol(currency)} value={invested} onChange={(e) => setInvested(e.target.value)} />}
        </Field>
        <Field
          label="Valor actual"
          error={errors.currentValue}
          hint={editing ? `Actualizado el ${date(editing.updatedAt)}` : undefined}
        >
          {(a11y) => <MoneyInput {...a11y} currencySymbol={currencySymbol(currency)} value={currentValue} onChange={(e) => setCurrentValue(e.target.value)} />}
        </Field>
      </div>
      {!editing && (
        <Field label="Fecha de inicio" optional hint="Se usa para dibujar la evolución desde esa fecha.">
          {(a11y) => <TextInput {...a11y} type="date" value={since} max={todayISO()} onChange={(e) => setSince(e.target.value)} />}
        </Field>
      )}

      <div className="flex items-center justify-between rounded-xl bg-surface-muted px-4 py-3 text-[0.8125rem]">
        <span className="text-ink-2">Rentabilidad calculada</span>
        <span className={cn("num font-semibold", preview && toneClass(preview.gain))}>
          {preview ? `${money(preview.gain, { signed: true })}${preview.returnRate === null ? "" : ` · ${percent(preview.returnRate, { signed: true })}`}` : "—"}
        </span>
      </div>

      <DialogActions>
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary">
          {editing ? "Guardar cambios" : "Añadir inversión"}
        </Button>
      </DialogActions>
    </form>
  );
}
