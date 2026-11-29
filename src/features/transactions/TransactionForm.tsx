"use client";

import { NavLink as Link } from "@/components/layout/NavLink";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { DialogActions } from "@/components/ui/Dialog";
import { Field, MoneyInput, Select, TextInput } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { CATEGORIES, DEFAULT_CATEGORY, TRANSACTION_TYPE_LABELS } from "@/lib/data/categories";
import { useDataStore, type TransactionInput } from "@/lib/data/store";
import type { Account, Transaction, TransactionType } from "@/lib/data/types";
import { centsToInputValue, parseAmount } from "@/lib/finance/money";
import { currencySymbol } from "@/lib/hooks/useFinance";
import { todayISO } from "@/lib/utils/dates";

interface TransactionFormProps {
  readonly editing: Transaction | null;
  readonly defaultType: TransactionType;
  readonly onDone: () => void;
}

const TYPE_OPTIONS = (["expense", "income", "transfer"] as const).map((value) => ({ value, label: TRANSACTION_TYPE_LABELS[value] }));

type Errors = Partial<Record<keyof TransactionInput, string>>;

export function AccountOptions({ accounts }: { readonly accounts: readonly Account[] }) {
  const banks = accounts.filter((a) => a.kind === "bank");
  const cash = accounts.filter((a) => a.kind === "cash");
  return (
    <>
      {!!banks.length && (
        <optgroup label="Cuentas bancarias">
          {banks.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
              {a.institution ? ` · ${a.institution}` : ""}
            </option>
          ))}
        </optgroup>
      )}
      {!!cash.length && (
        <optgroup label="Efectivo">
          {cash.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}

export function TransactionForm({ editing, defaultType, onDone }: TransactionFormProps) {
  const accounts = useDataStore((s) => s.accounts);
  const addTransaction = useDataStore((s) => s.addTransaction);
  const updateTransaction = useDataStore((s) => s.updateTransaction);

  const [type, setType] = useState<TransactionType>(editing?.type ?? defaultType);
  const [amount, setAmount] = useState(editing ? centsToInputValue(editing.amount) : "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [category, setCategory] = useState(editing?.category ?? DEFAULT_CATEGORY[defaultType]);
  const [accountId, setAccountId] = useState(editing?.accountId ?? accounts[0]?.id ?? "");
  const [toAccountId, setToAccountId] = useState(editing?.toAccountId ?? accounts.find((a) => a.id !== accountId)?.id ?? "");
  const [date, setDate] = useState(editing?.date ?? todayISO());
  const [errors, setErrors] = useState<Errors>({});

  if (!accounts.length) {
    return (
      <div className="py-6 text-center">
        <p className="text-[0.875rem] text-ink-2">Para registrar movimientos, primero añade una cuenta bancaria o de efectivo.</p>
        <Link href="/patrimonio" onClick={onDone} className="pressable mt-4 inline-flex h-10 items-center rounded-[var(--radius-control)] bg-accent px-4 text-[0.875rem] font-medium text-ink-inverse">
          Añadir una cuenta
        </Link>
      </div>
    );
  }

  const changeType = (next: TransactionType) => {
    setType(next);
    if (!CATEGORIES[next].includes(category)) setCategory(DEFAULT_CATEGORY[next]);
    setErrors({});
  };

  const currency = accounts.find((a) => a.id === accountId)?.currency ?? "EUR";
  const destination = accounts.find((a) => a.id === toAccountId);
  const currencyMismatch = type === "transfer" && destination && destination.currency !== currency;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cents = parseAmount(amount);
    if (cents === null || cents <= 0) {
      setErrors({ amount: "Introduce un importe mayor que 0" });
      return;
    }
    if (currencyMismatch) {
      setErrors({ toAccountId: "Las transferencias entre monedas distintas aún no están disponibles" });
      return;
    }
    const input: TransactionInput = {
      type,
      amount: cents,
      description,
      category,
      accountId,
      toAccountId: type === "transfer" ? toAccountId : null,
      date,
    };
    const result = editing ? updateTransaction(editing.id, input) : addTransaction(input);
    if (!result.ok) {
      // fieldErrors is keyed by schema path; the Transaction schema paths are exactly the TransactionInput keys.
      setErrors((result.fieldErrors as Errors | undefined) ?? { description: result.error });
      return;
    }
    toast.success(editing ? "Movimiento actualizado" : "Movimiento añadido");
    onDone();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 pt-2">
      <SegmentedControl label="Tipo de movimiento" options={TYPE_OPTIONS} value={type} onChange={changeType} />

      <Field label="Importe" error={errors.amount}>
        {(a11y) => (
          <MoneyInput
            {...a11y}
            large
            autoFocus={!editing}
            currencySymbol={currencySymbol(currency)}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        )}
      </Field>

      <Field label="Descripción" error={errors.description}>
        {(a11y) => (
          <TextInput
            {...a11y}
            value={description}
            maxLength={80}
            placeholder={type === "income" ? "Ej. Nómina de noviembre" : "Ej. Supermercado"}
            onChange={(e) => setDescription(e.target.value)}
          />
        )}
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={type === "transfer" ? "Desde" : "Cuenta"} error={errors.accountId}>
          {(a11y) => (
            <Select {...a11y} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <AccountOptions accounts={accounts} />
            </Select>
          )}
        </Field>
        {type === "transfer" ? (
          <Field label="Hacia" error={errors.toAccountId} hint="No cuenta como ingreso ni como gasto">
            {(a11y) => (
              <Select {...a11y} value={toAccountId} onChange={(e) => setToAccountId(e.target.value)}>
                <option value="" disabled>
                  Selecciona la cuenta
                </option>
                <AccountOptions accounts={accounts.filter((a) => a.id !== accountId)} />
              </Select>
            )}
          </Field>
        ) : (
          <Field label="Categoría" error={errors.category}>
            {(a11y) => (
              <Select {...a11y} value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES[type].map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
      </div>

      <Field label="Fecha" error={errors.date}>
        {(a11y) => <TextInput {...a11y} type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} required />}
      </Field>

      <DialogActions>
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary">
          {editing ? "Guardar cambios" : "Añadir movimiento"}
        </Button>
      </DialogActions>
    </form>
  );
}
