/* eslint-disable ts-patterns/no-magic-numbers -- test fixtures are literal by design */
import { describe, expect, it } from "vitest";
import type { Transaction } from "@/lib/data/types";
import { guessDateOrder, guessMapping, parseDateCell, prepareRows, type ImportConfig } from "./prepare";

const rows = [
  ["Fecha", "Concepto", "Importe", "Categoría"],
  ["03/11/2026", "Supermercado", "-54,30", "supermercado"],
  ["27/10/2026", "Nómina", "2.850,00", "Nomina"],
  ["27/10/2026", "Nómina", "2.850,00", "Nomina"],
  ["32/10/2026", "Mal", "10", ""],
  ["01/12/2099", "Futuro", "10", ""],
  ["05/11/2026", "", "10", ""],
  ["06/11/2026", "Sin importe", "abc", ""],
];

describe("import", () => {
  it("guesses columns from Spanish bank headers", () => {
    expect(guessMapping(rows[0])).toEqual({ date: 0, description: 1, amount: 2, debit: null, credit: null, category: 3 });
    expect(guessMapping(["F. Valor", "Descripción", "Cargo", "Abono"])).toEqual({ date: 0, description: 1, amount: null, debit: 2, credit: 3, category: null });
    expect(guessMapping(["Fecha valor", "Fecha operación", "Concepto", "Importe", "Saldo"])).toMatchObject({ date: 0, description: 2, amount: 3 });
  });

  it("parses dates in several orders and from Excel", () => {
    expect(parseDateCell("03/11/2026", "dmy")).toBe("2026-11-03");
    expect(parseDateCell("2026-11-03", "ymd")).toBe("2026-11-03");
    expect(parseDateCell("11/03/2026", "mdy")).toBe("2026-11-03");
    expect(parseDateCell("3.11.26", "dmy")).toBe("2026-11-03");
    expect(parseDateCell("31/02/2026", "dmy")).toBeNull();
    expect(parseDateCell(46329, "dmy")).toBe("2026-11-03");
    expect(parseDateCell(new Date(Date.UTC(2026, 10, 3)), "dmy")).toBe("2026-11-03");
    expect(guessDateOrder(["2026-01-05"])).toBe("ymd");
    expect(guessDateOrder(["12/25/2026"])).toBe("mdy");
    expect(guessDateOrder(["05/06/2026"])).toBe("dmy");
  });

  it("validates rows and flags duplicates", () => {
    const config: ImportConfig = {
      mapping: guessMapping(rows[0]),
      amountMode: "single",
      dateOrder: "dmy",
      accountId: "acc",
      hasHeader: true,
    };
    const existing: Transaction[] = [
      {
        id: "1",
        type: "expense",
        description: "supermercado ",
        amount: 5430,
        date: "2026-11-03",
        category: "Supermercado",
        accountId: "acc",
        toAccountId: null,
        source: "manual",
        createdAt: "",
      },
    ];
    const prepared = prepareRows(rows, config, existing, "2026-11-29");
    expect(prepared.map((r) => r.status)).toEqual(["duplicate", "valid", "duplicate", "invalid", "invalid", "invalid", "invalid"]);
    expect(prepared[1].transaction).toMatchObject({ type: "income", amount: 285000, category: "Nómina", date: "2026-10-27" });
    expect(prepared[0].transaction).toMatchObject({ type: "expense", amount: 5430, category: "Supermercado" });
    expect(prepared[3].errors).toContain("Fecha no válida");
    expect(prepared[4].errors).toContain("Fecha futura");
    expect(prepared[5].errors).toContain("Falta la descripción");
    expect(prepared[6].errors).toContain("Importe no válido");
    expect(prepared[1].line).toBe(3);
  });

  it("supports separate debit and credit columns", () => {
    const split = [
      ["Fecha", "Concepto", "Cargo", "Abono"],
      ["2026-11-01", "Luz", "60,00", ""],
      ["2026-11-02", "Bizum", "", "25"],
    ];
    const config: ImportConfig = { mapping: guessMapping(split[0]), amountMode: "split", dateOrder: "ymd", accountId: "a", hasHeader: true };
    const prepared = prepareRows(split, config, [], "2026-11-29");
    expect(prepared.map((r) => [r.transaction?.type, r.transaction?.amount])).toEqual([
      ["expense", 6000],
      ["income", 2500],
    ]);
  });
});
