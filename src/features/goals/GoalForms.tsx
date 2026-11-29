"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { DialogActions } from "@/components/ui/Dialog";
import { Field, MoneyInput, TextInput } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { useDataStore, type GoalInput } from "@/lib/data/store";
import type { Goal } from "@/lib/data/types";
import { centsToInputValue, parseAmount } from "@/lib/finance/money";
import { currencySymbol, useFormat } from "@/lib/hooks/useFinance";
import { todayISO } from "@/lib/utils/dates";

type Errors = Partial<Record<keyof GoalInput, string>>;

export function GoalForm({ editing, onDone }: { readonly editing: Goal | null; readonly onDone: () => void }) {
  const addGoal = useDataStore((s) => s.addGoal);
  const updateGoal = useDataStore((s) => s.updateGoal);
  const currency = useDataStore((s) => s.settings.currency);

  const [name, setName] = useState(editing?.name ?? "");
  const [target, setTarget] = useState(editing ? centsToInputValue(editing.target) : "");
  const [saved, setSaved] = useState(editing ? centsToInputValue(editing.saved) : "");
  const [deadline, setDeadline] = useState(editing?.deadline ?? "");
  const [errors, setErrors] = useState<Errors>({});

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const targetCents = parseAmount(target);
    const savedCents = parseAmount(saved || "0");
    if (targetCents === null || targetCents <= 0 || savedCents === null || savedCents < 0) {
      setErrors({
        ...(targetCents === null || targetCents <= 0 ? { target: "Introduce una cantidad objetivo mayor que 0" } : {}),
        ...(savedCents === null || savedCents < 0 ? { saved: "Introduce una cantidad válida" } : {}),
      });
      return;
    }
    const input: GoalInput = { name, target: targetCents, saved: savedCents, deadline: deadline || null };
    const result = editing ? updateGoal(editing.id, input) : addGoal(input);
    if (!result.ok) {
      // fieldErrors is keyed by schema path; Goal schema paths match GoalInput keys.
      setErrors((result.fieldErrors as Errors | undefined) ?? { name: result.error });
      return;
    }
    toast.success(editing ? "Objetivo actualizado" : "Objetivo creado");
    onDone();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 pt-2">
      <Field label="Nombre" error={errors.name}>
        {(a11y) => <TextInput {...a11y} autoFocus value={name} maxLength={80} placeholder="Ej. Fondo de emergencia" onChange={(e) => setName(e.target.value)} />}
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Cantidad objetivo" error={errors.target}>
          {(a11y) => <MoneyInput {...a11y} currencySymbol={currencySymbol(currency)} value={target} onChange={(e) => setTarget(e.target.value)} />}
        </Field>
        <Field label="Cantidad acumulada" error={errors.saved}>
          {(a11y) => <MoneyInput {...a11y} currencySymbol={currencySymbol(currency)} value={saved} onChange={(e) => setSaved(e.target.value)} />}
        </Field>
      </div>
      <Field label="Fecha límite" optional error={errors.deadline} hint="Con fecha límite calculamos cuánto ahorrar al mes.">
        {(a11y) => <TextInput {...a11y} type="date" value={deadline} min={editing ? undefined : todayISO()} onChange={(e) => setDeadline(e.target.value)} />}
      </Field>
      <DialogActions>
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary">
          {editing ? "Guardar cambios" : "Crear objetivo"}
        </Button>
      </DialogActions>
    </form>
  );
}

const DIRECTIONS = [
  { value: "add", label: "Aportar" },
  { value: "withdraw", label: "Retirar" },
] as const;
type Direction = (typeof DIRECTIONS)[number]["value"];
const SIGN: Record<Direction, 1 | -1> = { add: 1, withdraw: -1 };

/** Quick contribution: adds to (or takes from) the accumulated amount. */
export function ContributionForm({ goal, onDone }: { readonly goal: Goal; readonly onDone: () => void }) {
  const updateGoal = useDataStore((s) => s.updateGoal);
  const currency = useDataStore((s) => s.settings.currency);
  const { money } = useFormat();
  const [direction, setDirection] = useState<Direction>("add");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string>();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cents = parseAmount(amount);
    if (cents === null || cents <= 0) return setError("Introduce un importe mayor que 0");
    const nextSaved = goal.saved + SIGN[direction] * cents;
    if (nextSaved < 0) return setError(`No puedes retirar más de ${money(goal.saved)}`);
    const result = updateGoal(goal.id, { name: goal.name, target: goal.target, deadline: goal.deadline, saved: nextSaved });
    if (!result.ok) return setError(result.error);
    toast.success(nextSaved >= goal.target && goal.saved < goal.target ? `¡Objetivo "${goal.name}" alcanzado!` : "Cantidad actualizada");
    onDone();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 pt-2">
      <SegmentedControl label="Operación" options={DIRECTIONS} value={direction} onChange={setDirection} />
      <Field label="Importe" error={error} hint={`Acumulado actual: ${money(goal.saved)} de ${money(goal.target)}`}>
        {(a11y) => <MoneyInput {...a11y} large autoFocus currencySymbol={currencySymbol(currency)} value={amount} onChange={(e) => setAmount(e.target.value)} />}
      </Field>
      <DialogActions>
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary">
          Confirmar
        </Button>
      </DialogActions>
    </form>
  );
}
