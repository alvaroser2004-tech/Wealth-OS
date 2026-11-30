# Wealth OS — Arquitectura (v0.1, MVP)

## Stack

| Capa | Elección | Motivo |
| --- | --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) + React 19 | Rutas por sección, prerender estático del *shell*, listo para Supabase/servidor. |
| Lenguaje | TypeScript estricto | Modelo financiero tipado de extremo a extremo. |
| Estilos | Tailwind CSS 4 + *tokens* CSS (`src/app/globals.css`) | Tema claro/oscuro con variables; sin librería de componentes pesada. |
| Estado | Zustand | Store único, acciones síncronas validadas, sin *boilerplate*. |
| Validación | Zod 4 | Mismo esquema para formularios, importaciones, copias de seguridad y datos guardados. |
| Gráficos | Recharts 3 | Área (evolución) y donut (distribución). |
| Iconos | Lucide | Iconografía lineal. |
| Importación | PapaParse (CSV) · read-excel-file (.xlsx) | Ambas mantenidas; `read-excel-file` es ligera y se carga solo al importar un Excel. Se descartó `xlsx` de npm por estar desactualizada. |
| Tests | Vitest + Playwright (e2e manual) | Lógica financiera e importación cubiertas por tests unitarios. |

**Supabase**: no se conecta en esta versión (no hay credenciales y no deben ir en el código). La persistencia está detrás de un adaptador; `supabase/schema.sql` contiene el esquema con RLS listo para aplicar.

## Estructura

```
src/
  app/                      Rutas (finas): cada página monta una vista de feature dentro de <ClientView>
  components/
    ui/                     Primitivas visuales: Button, Card, Dialog, Field, SegmentedControl, Toast, Amount…
    layout/                 AppShell (carga, tema, banners), navegación (sidebar / tab bar), PageHeader
    charts/                 NetWorthChart, AllocationChart
  features/                 Una carpeta por dominio: dashboard, wealth, transactions, goals, investments, import, settings
  lib/
    data/                   types.ts (Zod), store.ts (acciones), storage.ts (adaptador), demo.ts + demo-fixtures.json, categories.ts
    finance/                Lógica pura: money, ledger, summary, history, goals (+ tests)
    import/                 Lectura de archivos y preparación/validación de filas (+ tests)
    hooks/useFinance.ts     Selectores memoizados y formateo ligado a las preferencias
    utils/                  Fechas, cn()
supabase/schema.sql         Esquema preparado (no conectado)
```

Regla: `lib/finance` y `lib/import/prepare.ts` no importan React ni el store; son funciones puras y testeadas.

## Decisiones del modelo financiero

- **Dinero en céntimos enteros** (`Cents`). Nunca se opera con decimales flotantes.
- **Fechas `YYYY-MM-DD` locales**: el orden de cadena es el cronológico.
- **El saldo actual de cada cuenta es la fuente de verdad.** Al crear, editar o borrar un movimiento, el saldo se ajusta (`ledger.applyTransaction`), y al editar se revierte el antiguo y se aplica el nuevo.
- **Transferencias internas**: restan del origen y suman al destino. Nunca cuentan como ingreso ni gasto, y el patrimonio no cambia.
- **Evolución del patrimonio** (`history.buildNetWorthHistory`): saldo en el día *d* = saldo actual − movimientos posteriores a *d*. Para las inversiones se usa el historial de valoraciones (cada cambio de valor guarda un punto por día). Así el gráfico siempre termina exactamente en el patrimonio actual.
- **No se permiten fechas futuras**: el saldo refleja lo que ya ha ocurrido.
- **Multidivisa**: cada cuenta tiene moneda, pero solo suman al total las de la moneda principal. Las demás se indican aparte; la conversión queda para una versión posterior.
- **Importar extractos**: por defecto *no* modifica saldos, porque el saldo registrado suele incluir ya esos movimientos. Es una opción explícita en la pantalla.
- **Ahorro mensual** = ingresos − gastos del mes natural. **Tasa de ahorro** = ahorro / ingresos (sin ingresos: «—»).

## Persistencia

`StorageAdapter` (`src/lib/data/storage.ts`) expone `load / save / clear` y una descripción que la UI muestra al usuario. Implementación actual:

- `localStorageAdapter`: un documento JSON versionado (`wealth-os:data:v1`) validado con Zod al cargar. Si está corrupto, se aparta a otra clave en lugar de sobrescribirlo. **No está cifrado ni sincronizado**, y la app lo dice en Configuración y en la barra lateral.
- El guardado tiene un *debounce* de 250 ms y se fuerza en `pagehide`/`visibilitychange`, así que cerrar la pestaña no pierde cambios.
- El tema se guarda también en una clave aparte para aplicarlo antes del primer *paint* (script inline en `layout.tsx`).

## Mercados (Twelve Data)

```
navegador ──(cada 60 s, pausado en segundo plano)──▶ /api/markets/{overview,series,search}
                                                     │  'use cache: remote' (caché compartida)
                                                     ▼
                                    src/lib/markets/server/*  ──Authorization: apikey──▶ api.twelvedata.com
```

- **La clave** (`TWELVE_DATA_API_KEY`) solo se lee en `server/twelvedata.ts` (`import "server-only"`). Ni la clave ni el dominio del proveedor aparecen en el bundle del cliente.
- **Validación**: cada respuesta se valida con Zod (`types.ts`); los errores del proveedor (`{code, message, status:"error"}`) se clasifican en `not_configured`, `invalid_key`, `plan_required`, `not_found`, `rate_limited_minute`, `rate_limited_day`… y la interfaz los explica. Un error nunca borra el último dato bueno: se sigue mostrando con su hora.
- **Presupuesto del plan gratuito** (8 créditos/min, 800/día): los datos se cachean en el servidor para todos los dispositivos (cotización 15 min con mercado abierto, 90 min cerrado, 20 min cripto; histórico diario 6 h; semanal 24 h; búsqueda 7 días). Los símbolos se piden en orden de prioridad (favoritos primero) y tras un límite el servidor deja de llamar hasta que se reabre la ventana. Con la app abierta todo el día son ~740 créditos.
- **Frescura**: cada precio lleva la hora de la cotización del proveedor: *Mercado abierto*, *Con retraso* (más de 20 min sin cotización nueva con el mercado abierto) o *Último cierre*.
- **Índices**: Twelve Data no ofrece índices; se siguen con ETF que los replican y se indica: SPY (S&P 500), QQQ (Nasdaq-100), URTH (MSCI World), FEZ (EURO STOXX 50, en USD). Vanguard FTSE All-World se representa con VT (FTSE Global All Cap); la versión UCITS (VWCE, XETRA) requiere el plan Grow.
- **Preferencias** (favoritos y activos añadidos, máx. 8) se guardan con el resto de datos del usuario.
- `TWELVE_DATA_BASE_URL` solo existe para tests locales contra un servidor simulado; no se define en despliegues.

## Diseño y movimiento

Sistema inspirado en Apple HIG: fondo `#f5f5f7` / negro, tarjetas blancas con bordes finos, tipografía del sistema (SF en Apple, Inter como respaldo) con *tracking* según el tamaño y cifras tabulares. La paleta de los gráficos está validada (contraste, daltonismo, luminosidad) en ambos modos.

Animación con contención (solo `transform`/`opacity`, todo respeta `prefers-reduced-motion`):

| Elemento | Motivo | Receta |
| --- | --- | --- |
| Botones | Feedback | `scale(0.97)` al pulsar, 100–160 ms `--ease-out` |
| Diálogos | Coherencia espacial | Escritorio: `scale(.97)+opacity`, 200 ms. Móvil: *bottom sheet* `translateY(100%)`, 320 ms `--ease-drawer`. Entra y sale por el mismo camino (`@starting-style`). |
| Segmented control | Indicar estado | El *thumb* se desliza con `transform`, 200 ms |
| Toasts | Evitar cambios bruscos | Entran y salen por abajo; transiciones (no keyframes) para poder reorientarse |
| Barras de progreso | Indicar estado | `scaleX` 500 ms solo al cambiar el valor |

Descartado a propósito: animar la navegación (se usa decenas de veces al día) y dibujar los gráficos o los números (son datos que se leen y no deben moverse por estética).

## Preparado para crecer

- **Sincronización bancaria**: campo `source` en movimientos (`bank_sync` ya existe en el esquema SQL), con la importación como primer paso del mismo flujo.
- **Supabase/cuentas de usuario**: implementar `StorageAdapter` (o migrar a repositorios por entidad) contra `supabase/schema.sql`.
- **Cotizaciones automáticas**: `Investment.valuations` ya guarda el histórico; un proceso solo tiene que añadir puntos.
- **Presupuestos, proyecciones, informes, IA**: consumen las funciones puras de `lib/finance` (`computeCashFlow`, `topExpenseCategories`, `buildNetWorthHistory`…).
