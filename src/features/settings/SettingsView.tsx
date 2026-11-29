"use client";

import { Download, HardDrive, RotateCcw, Trash2, Upload } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Field, Select, Switch } from "@/components/ui/Field";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { toast } from "@/components/ui/Toast";
import { AccountsSection } from "@/features/wealth/AccountsSection";
import { parseSnapshot } from "@/lib/data/storage";
import { useDataStore } from "@/lib/data/store";
import { CURRENCIES, DATE_FORMATS, type Currency, type DataSnapshot, type DateFormat, type Theme } from "@/lib/data/types";
import { formatMoney } from "@/lib/finance/money";
import { formatDate, todayISO } from "@/lib/utils/dates";

const THEME_OPTIONS = [
  { value: "system", label: "Sistema" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Oscuro" },
] as const satisfies readonly { value: Theme; label: string }[];

const CURRENCY_NAMES: Record<Currency, string> = { EUR: "Euro", USD: "Dólar estadounidense", GBP: "Libra esterlina", CHF: "Franco suizo" };

const SAMPLE_CENTS = 123456;
/** Set only by the in-app preview build, whose viewer blocks file downloads. */
const DOWNLOADS_BLOCKED = process.env.NEXT_PUBLIC_SANDBOXED === "1";
const JSON_INDENT = 2;

const ROADMAP = [
  "Sincronización en la nube con cuenta de usuario",
  "Conexión bancaria automática",
  "Cotizaciones automáticas de inversiones",
  "Presupuestos mensuales por categoría",
  "Proyecciones patrimoniales e informes",
  "Asistente con inteligencia artificial",
];

function Section({ title, description, children }: { readonly title: string; readonly description?: ReactNode; readonly children: ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} description={description} />
      <div className="flex flex-col gap-5 px-5 pt-5 pb-6 sm:px-6">{children}</div>
    </Card>
  );
}

type Pending = { readonly kind: "none" } | { readonly kind: "demo" } | { readonly kind: "wipe" } | { readonly kind: "restore"; readonly snapshot: DataSnapshot };

function DataSection() {
  const adapter = useDataStore((s) => s.adapter);
  const exportSnapshot = useDataStore((s) => s.exportSnapshot);
  const replaceAll = useDataStore((s) => s.replaceAll);
  const loadDemoData = useDataStore((s) => s.loadDemoData);
  const startEmpty = useDataStore((s) => s.startEmpty);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<Pending>({ kind: "none" });
  const close = () => setPending({ kind: "none" });

  const downloadBackup = () => {
    const blob = new Blob([JSON.stringify(exportSnapshot(), null, JSON_INDENT)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wealth-os-copia-${todayISO()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Copia de seguridad descargada");
  };

  const readBackup = async (file: File) => {
    const parsed = parseSnapshot(await file.text());
    if (!parsed.ok) return toast.error(parsed.error);
    setPending({ kind: "restore", snapshot: parsed.snapshot });
  };

  const confirmations: Record<Exclude<Pending["kind"], "none">, { title: string; description: string; label: string; run: () => void }> = {
    demo: {
      title: "¿Cargar datos de demostración?",
      description: "Tus datos actuales se sustituirán por datos ficticios. Descarga antes una copia si quieres conservarlos.",
      label: "Cargar demostración",
      run: () => {
        loadDemoData();
        toast.success("Datos de demostración cargados");
      },
    },
    wipe: {
      title: "¿Borrar todos los datos?",
      description: "Se eliminarán cuentas, movimientos, inversiones y objetivos de este navegador. Esta acción no se puede deshacer.",
      label: "Borrar todo",
      run: () => {
        startEmpty();
        toast.success("Datos eliminados");
      },
    },
    restore: {
      title: "¿Restaurar esta copia?",
      description: "Los datos actuales se sustituirán por los de la copia de seguridad.",
      label: "Restaurar",
      run: () => {
        if (pending.kind !== "restore") return;
        replaceAll(pending.snapshot);
        toast.success("Copia restaurada");
      },
    },
  };
  const active = pending.kind === "none" ? null : confirmations[pending.kind];

  return (
    <Section title="Datos y privacidad">
      <div className="flex gap-3 rounded-xl bg-surface-muted px-4 py-3">
        <HardDrive size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-ink-2" />
        <p className="text-[0.8125rem] text-ink-2">
          <span className="font-medium text-ink">Almacenamiento: </span>
          {adapter.description} Si borras los datos del navegador, se perderán: descarga copias de seguridad con regularidad.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!DOWNLOADS_BLOCKED && (
          <Button icon={<Download size={15} strokeWidth={1.75} />} onClick={downloadBackup}>
            Descargar copia (JSON)
          </Button>
        )}
        <Button icon={<Upload size={15} strokeWidth={1.75} />} onClick={() => fileInput.current?.click()}>
          Restaurar copia
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void readBackup(file);
            if (fileInput.current) fileInput.current.value = "";
          }}
        />
      </div>
      {DOWNLOADS_BLOCKED && (
        <p className="-mt-2 text-[0.75rem] text-ink-3">En esta vista de prueba no se pueden descargar archivos; la copia de seguridad está disponible en la versión instalada.</p>
      )}
      <div className="flex flex-wrap gap-2 border-t border-line pt-5">
        <Button variant="ghost" icon={<RotateCcw size={15} strokeWidth={1.75} />} onClick={() => setPending({ kind: "demo" })}>
          Cargar datos de demostración
        </Button>
        <Button variant="danger" icon={<Trash2 size={15} strokeWidth={1.75} />} onClick={() => setPending({ kind: "wipe" })}>
          Borrar todos los datos
        </Button>
      </div>
      <ConfirmDialog
        open={active !== null}
        onClose={close}
        title={active?.title ?? ""}
        description={active?.description ?? ""}
        confirmLabel={active?.label ?? ""}
        onConfirm={() => active?.run()}
      />
    </Section>
  );
}

export function SettingsView() {
  const settings = useDataStore((s) => s.settings);
  const updateSettings = useDataStore((s) => s.updateSettings);
  const sampleDate = todayISO();

  return (
    <>
      <PageHeader title="Configuración" description="Preferencias, cuentas y datos de la aplicación." />
      <div className="flex max-w-3xl flex-col gap-4 lg:gap-5">
        <Section title="General">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Moneda principal" hint="Los totales se calculan en esta moneda.">
              {(a11y) => (
                <Select {...a11y} value={settings.currency} onChange={(e) => updateSettings({ currency: e.target.value as Currency })}>
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>
                      {c} · {CURRENCY_NAMES[c]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Formato de fecha" hint={`Hoy: ${formatDate(sampleDate, settings.dateFormat)}`}>
              {(a11y) => (
                <Select {...a11y} value={settings.dateFormat} onChange={(e) => updateSettings({ dateFormat: e.target.value as DateFormat })}>
                  {(Object.keys(DATE_FORMATS) as DateFormat[]).map((key) => (
                    <option key={key} value={key}>
                      {DATE_FORMATS[key]}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        </Section>

        <Section title="Apariencia">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[0.875rem] font-medium">Tema</p>
              <p className="mt-0.5 text-[0.8125rem] text-ink-2">«Sistema» sigue el modo claro u oscuro de tu dispositivo.</p>
            </div>
            <SegmentedControl label="Tema" options={THEME_OPTIONS} value={settings.theme} onChange={(theme) => updateSettings({ theme })} className="sm:w-72" />
          </div>
        </Section>

        <Section title="Visualización">
          <Switch
            label="Ocultar importes"
            description="Modo privacidad: enmascara las cantidades en toda la aplicación."
            checked={settings.hideAmounts}
            onChange={(hideAmounts) => updateSettings({ hideAmounts })}
          />
          <Switch
            label="Mostrar decimales"
            description={`Ejemplo: ${formatMoney(SAMPLE_CENTS, { currency: settings.currency, showDecimals: settings.showDecimals })}`}
            checked={settings.showDecimals}
            onChange={(showDecimals) => updateSettings({ showDecimals })}
          />
        </Section>

        <div className="flex flex-col gap-4 lg:gap-5">
          <h2 className="mt-2 text-[0.9375rem] font-semibold">Gestión de cuentas</h2>
          <AccountsSection kind="bank" />
          <AccountsSection kind="cash" />
        </div>

        <DataSection />

        <Section title="Próximas versiones" description="Funciones previstas. Todavía no están disponibles.">
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ROADMAP.map((item) => (
              <li key={item} className="flex items-center gap-2 text-[0.8125rem] text-ink-2">
                <span className="h-1 w-1 rounded-full bg-ink-3" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </>
  );
}
