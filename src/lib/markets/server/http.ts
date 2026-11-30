import "server-only";
import { SYMBOL_PATTERN } from "../catalog";

const OK = 200;

/** Market data must never be cached by browsers or CDNs: freshness is decided by our own cache. */
export const json = (body: unknown, status = OK): Response =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const BAD_REQUEST = 400;
export const badRequest = (message: string): Response => json({ error: { kind: "bad_request", message } }, BAD_REQUEST);

export const isValidSymbol = (value: string): boolean => SYMBOL_PATTERN.test(value);

/** Runs async steps one after another (keeps provider calls within the per-minute budget). */
export const sequential = <TItem, TResult>(items: readonly TItem[], run: (item: TItem) => Promise<TResult>): Promise<TResult[]> =>
  items.reduce<Promise<TResult[]>>(async (acc, item) => [...(await acc), await run(item)], Promise.resolve([]));
