# Wealth OS

Gestor de finanzas personales: patrimonio, movimientos, objetivos de ahorro e inversiones. Versión 0.1 (MVP).

> **Almacenamiento**: en esta versión los datos se guardan **solo en tu navegador** (localStorage), sin cifrado ni sincronización. Descarga copias de seguridad desde *Configuración → Datos y privacidad*.

> La primera vez se cargan **datos de demostración ficticios** (marcados con un aviso). Pulsa «Empezar con mis datos» para empezar desde cero.

## Funcionalidades

- **Resumen**: mercados (índices, mayores movimientos del día y favoritos), patrimonio neto, evolución (1 M, 3 M, 6 M, 1 A, Todo), distribución, ingresos/gastos/ahorro del mes con tasa de ahorro y mayores gastos, últimos movimientos y objetivos.
- **Patrimonio**: cuentas bancarias y efectivo (crear, editar, eliminar), total calculado automáticamente.
- **Movimientos**: ingresos, gastos y transferencias internas; búsqueda, filtros, edición y borrado con «Deshacer».
- **Importación** CSV/Excel (.xlsx): detección de encabezados y columnas, cargo/abono o importe con signo, validación de fechas e importes, detección de duplicados y vista previa antes de confirmar. Todo se procesa en el navegador.
- **Objetivos de ahorro**: progreso, cantidad restante, ahorro mensual necesario según la fecha límite, aportaciones rápidas.
- **Inversiones → Mercados**: cotizaciones reales de Twelve Data por categorías (índices, acciones, ETF y fondos, criptomonedas): precio, divisa, variación diaria, semanal y mensual, gráfico 1D/1W/1M/3M/6M/1Y/ALL, buscador, favoritos y comparación de hasta 3 activos. Se actualizan solas y cada precio indica si es de mercado abierto, con retraso o último cierre.
- **Inversiones → Mi cartera**: cantidad invertida, valor actual, rentabilidad y reparto por tipo.
- **Configuración**: moneda principal, formato de fecha, tema claro/oscuro/sistema, modo privacidad, decimales, gestión de cuentas, copia de seguridad JSON y restauración.

## Desarrollo

Requisitos: Node.js 22+.

```bash
npm install
```

```bash
npm run dev
```

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo en http://localhost:3000 |
| `npm run build` / `npm start` | Compilación y servidor de producción |
| `npm test` | Tests unitarios (lógica financiera e importación) |
| `npm run lint` · `npm run typecheck` | ESLint y TypeScript |

### Cotizaciones (Twelve Data)

La sección Mercados necesita una clave gratuita de [Twelve Data](https://twelvedata.com/pricing). Se guarda **solo en el servidor**: el navegador habla con las rutas `/api/markets/*` de la app, nunca con Twelve Data.

- **Vercel**: *Project → Settings → Environment Variables* → `TWELVE_DATA_API_KEY` = tu clave (Production y Preview) → *Redeploy*.
- **Local**: crea `.env.local` (ignorado por git) con `TWELVE_DATA_API_KEY=tu_clave`.

Sin clave, la app funciona igual y Mercados explica cómo configurarla. El resto de la app no necesita variables de entorno. La arquitectura, las decisiones de cálculo y la hoja de ruta están en [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Vista previa en un solo archivo (`demo/`)

`demo/` compila la misma interfaz como una única página HTML (Vite) para verla en entornos sin servidor, como la vista de prueba de Claude. Las rutas pasan a anclas `#seccion` y la descarga de copias de seguridad se desactiva, porque ese visor bloquea las descargas. No forma parte del despliegue de la app.

```bash
cd demo && npm install && npm run build
```
