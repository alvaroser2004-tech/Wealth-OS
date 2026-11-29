import Papa from "papaparse";
import { guessMapping, type CellValue, type Row } from "./prepare";

const BYTES_PER_MB = 1_048_576;
export const MAX_FILE_MB = 5;
export const MAX_FILE_BYTES = MAX_FILE_MB * BYTES_PER_MB;
export const MAX_ROWS = 5000;
/** Bank exports often start with a few lines of account info before the real header. */
const HEADER_SEARCH_ROWS = 15;
const REPLACEMENT_CHAR = "\uFFFD";
const BYTE_ORDER_MARK = "\uFEFF";

export class ImportFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImportFileError";
  }
}

export interface SpreadsheetData {
  readonly fileName: string;
  readonly rows: readonly Row[];
  /** Best guess for the header row index (0-based), or -1 when the file has no header. */
  readonly headerIndex: number;
  readonly truncated: boolean;
}

const EXTENSION_READERS: Record<string, (file: File) => Promise<Row[]>> = {
  csv: readCsv,
  txt: readCsv,
  tsv: readCsv,
  xlsx: readXlsx,
};

const extensionOf = (name: string): string => name.split(".").pop()?.toLowerCase() ?? "";

/** Parses a CSV or Excel file entirely in the browser. Nothing is uploaded. */
export async function readSpreadsheet(file: File): Promise<SpreadsheetData> {
  if (file.size > MAX_FILE_BYTES) throw new ImportFileError(`El archivo supera el máximo de ${MAX_FILE_MB} MB.`);
  const extension = extensionOf(file.name);
  if (extension === "xls") {
    throw new ImportFileError("El formato .xls antiguo no está soportado. Ábrelo en Excel y guárdalo como .xlsx o CSV.");
  }
  const reader = EXTENSION_READERS[extension];
  if (!reader) throw new ImportFileError("Formato no soportado. Usa un archivo .csv o .xlsx.");

  const raw = await reader(file);
  const rows = raw.filter((row) => row.some((cell) => cell !== null && String(cell).trim() !== ""));
  if (!rows.length) throw new ImportFileError("El archivo está vacío o no contiene filas legibles.");

  const width = Math.max(...rows.map((r) => r.length));
  const normalized = rows.slice(0, MAX_ROWS + HEADER_SEARCH_ROWS).map((r) => Array.from({ length: width }, (_, i) => r[i] ?? null));
  return {
    fileName: file.name,
    rows: normalized,
    headerIndex: detectHeaderRow(normalized),
    truncated: rows.length > MAX_ROWS + HEADER_SEARCH_ROWS,
  };
}

/** First row (among the first few) whose cells look like column names for a date and an amount. */
export function detectHeaderRow(rows: readonly Row[]): number {
  const candidates = rows.slice(0, HEADER_SEARCH_ROWS);
  const index = candidates.findIndex((row) => {
    const m = guessMapping(row);
    return m.date !== null && (m.amount !== null || m.debit !== null || m.credit !== null);
  });
  return index;
}

async function readCsv(file: File): Promise<Row[]> {
  const buffer = await file.arrayBuffer();
  const utf8 = new TextDecoder("utf-8").decode(buffer);
  // Spanish bank exports are frequently Windows-1252; fall back when UTF-8 decoding produced garbage.
  const text = utf8.includes(REPLACEMENT_CHAR) ? new TextDecoder("windows-1252").decode(buffer) : utf8;
  const parsed = Papa.parse<string[]>(text.startsWith(BYTE_ORDER_MARK) ? text.slice(1) : text, { skipEmptyLines: "greedy" });
  if (parsed.errors.length && !parsed.data.length) throw new ImportFileError("No se ha podido leer el CSV.");
  return parsed.data.map((row) => row.map((cell): CellValue => (cell.trim() === "" ? null : cell.trim())));
}

/** Excel cells arrive as string | number | boolean | Date | null; anything else becomes text. */
function toCellValue(cell: unknown): CellValue {
  if (cell === null || cell === undefined || cell === "") return null;
  if (cell instanceof Date || typeof cell === "string" || typeof cell === "number" || typeof cell === "boolean") return cell;
  return String(cell);
}

async function readXlsx(file: File): Promise<Row[]> {
  const { readSheet } = await import("read-excel-file/browser");
  try {
    const rows = await readSheet(file);
    return rows.map((row) => row.map(toCellValue));
  } catch (error) {
    throw new ImportFileError(`No se ha podido leer el Excel${error instanceof Error ? ` (${error.message})` : ""}.`);
  }
}
