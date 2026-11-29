"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { DialogActions } from "@/components/ui/Dialog";
import { Field, MoneyInput, Select, TextInput } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { useDataStore, type AccountInput } from "@/lib/data/store";
import { CURRENCIES, type Account, type AccountKind } from "@/lib/data/types";
import { centsToInputValue, parseAmount } from "@/lib/finance/money";
import { currencySymbol, useFormat } from "@/lib/hooks/useFinance";

const KIND_OPTIONS = [
  { value: "bank", label: "Cuenta bancaria" },
  { value: "cash", label: "Efectivo" },
] as const satisfies readonly { value: AccountKind; label: string }[];

const ADDED_MESSAGE: Record<AccountKind, string> = { bank: "Cuenta añadida", cash: "Efectivo añadido" };

type Errors = Partial<Record<keyof AccountInput, string>>;

interface AccountFormProps {
  readonly editing: Account | null;
  readonly defaultKind: AccountKind;
  readonly onDone: () => void;
}

export function AccountForm({ editing, defaultKind, onDone }: AccountFormProps) {
  const mainCurrency = useDataStore((s) => s.settings.currency);
  const addAccount = useDataStore((s) => s.addAccount);
  const updateAccount = useDataStore((s) => s.updateAccount);
  const { date } = useFormat();

  const [kind, setKind] = useState<AccountKind>(editing?.kind ?? defaultKind);
  const [name, setName] = useState(editing?.name ?? "");
  const [institution, setInstitution] = useState(editing?.institution ?? "");
  const [balance, setBalance] = useState(editing ? centsToInputValue(editing.balance) : "");
  const [currency, setCurrency] = useState<Account["currency"]>(editing?.currency ?? mainCurrency);
  const [errors, setErrors] = useState<Errors>({});

  const isBank = kind === "bank";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cents = parseAmount(balance || "0");
    if (cents === null) {
      setErrors({ balance: "Introduce un saldo válido, por ejemplo 1.250,00" });
      return;
    }
    const input: AccountInput = { kind, name, institution: isBank ? institution : "", balance: cents, currency };
    const result = editing ? updateAccount(editing.id, input) : addAccount(input);
    if (!result.ok) {
      // fieldErrors is keyed by schema path; Account schema paths match AccountInput keys.
      setErrors((result.fieldErrors as Errors | undefined) ?? { name: result.error });
      return;
    }
    toast.success(editing ? "Cambios guardados" : ADDED_MESSAGE[kind]);
    onDone();
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 pt-2">
      {!editing && <SegmentedControl label="Tipo" options={KIND_OPTIONS} value={kind} onChange={setKind} />}

      <Field label={isBank ? "Nombre de la cuenta" : "Descripción"} error={errors.name}>
        {(a11y) => (
          <TextInput
            {...a11y}
            autoFocus
            value={name}
            maxLength={80}
            placeholder={isBank ? "Ej. Cuenta nómina" : "Ej. Cartera"}
            onChange={(e) => setName(e.target.value)}
          />
        )}
      </Field>

      {isBank && (
        <Field label="Banco" optional error={errors.institution}>
          {(a11y) => <TextInput {...a11y} value={institution} maxLength={60} placeholder="Ej. Mi banco" onChange={(e) => setInstitution(e.target.value)} />}
        </Field>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_8rem]">
        <Field
          label={isBank ? "Saldo actual" : "Cantidad disponible"}
          error={errors.balance}
          hint={editing ? `Última actualización: ${date(editing.balanceUpdatedAt)}` : undefined}
        >
          {(a11y) => <MoneyInput {...a11y} currencySymbol={currencySymbol(currency)} value={balance} onChange={(e) => setBalance(e.target.value)} />}
        </Field>
        <Field label="Moneda" error={errors.currency}>
          {(a11y) => (
            <Select {...a11y} value={currency} onChange={(e) => setCurrency(e.target.value as Account["currency"])}>
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      {currency !== mainCurrency && (
        <p className="-mt-2 text-[0.75rem] text-warning">
          Las cuentas en {currency} se muestran aparte y no suman al patrimonio en {mainCurrency} hasta que exista conversión de divisas.
        </p>
      )}

      <DialogActions>
        <Button onClick={onDone}>Cancelar</Button>
        <Button type="submit" variant="primary">
          {editing ? "Guardar cambios" : "Añadir"}
        </Button>
      </DialogActions>
    </form>
  );
}
