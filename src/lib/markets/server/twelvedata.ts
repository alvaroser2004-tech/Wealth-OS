import "server-only";
import type { z } from "zod";
import { classifyProviderError } from "../analytics";
import { TdErrorSchema, type MarketErrorInfo } from "../types";

/**
 * Minimal Twelve Data REST client. Runs only on the server: the key comes from the
 * TWELVE_DATA_API_KEY environment variable and is sent in the documented header
 * (`Authorization: apikey …`), never in URLs that could end up in logs or the browser.
 */

const BASE_URL = "https://api.twelvedata.com";
/** Local end-to-end tests point this at a stub server; never set in deployments. */
const baseUrl = (): string => process.env.TWELVE_DATA_BASE_URL ?? BASE_URL;
const TIMEOUT_MS = 10_000;

export class MarketDataError extends Error {
  readonly info: MarketErrorInfo;
  constructor(info: MarketErrorInfo) {
    super(info.message);
    this.name = "MarketDataError";
    this.info = info;
  }
}

export const apiKeyConfigured = (): boolean => Boolean(process.env.TWELVE_DATA_API_KEY);

/**
 * GET an endpoint and validate the body. Errors are reported by the provider in the
 * body (`{"code","message","status":"error"}`), so the body is checked whatever the HTTP status.
 */
export async function tdGet<TSchema extends z.ZodType>(path: string, params: Record<string, string>, schema: TSchema): Promise<z.infer<TSchema>> {
  const key = process.env.TWELVE_DATA_API_KEY;
  if (!key) {
    throw new MarketDataError({ kind: "not_configured", message: "Falta la variable de entorno TWELVE_DATA_API_KEY en el servidor." });
  }

  const url = `${baseUrl()}/${path}?${new URLSearchParams(params).toString()}`;
  const response = await (async () => {
    try {
      return await fetch(url, {
        headers: { Authorization: `apikey ${key}` },
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (error) {
      throw new MarketDataError({ kind: "upstream", message: `No se pudo contactar con Twelve Data (${error instanceof Error ? error.message : "error de red"}).` });
    }
  })();

  const body: unknown = await response.json().catch(() => null);
  const providerError = TdErrorSchema.safeParse(body);
  if (providerError.success) {
    throw new MarketDataError(classifyProviderError(providerError.data.code, providerError.data.message, Date.now()));
  }
  if (!response.ok) {
    throw new MarketDataError(classifyProviderError(response.status, `Twelve Data respondió ${response.status}.`, Date.now()));
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new MarketDataError({ kind: "upstream", message: "Twelve Data devolvió datos con un formato inesperado; no se muestran." });
  }
  return parsed.data;
}

/** Serializable error for API responses (class instances cannot cross the cache boundary). */
export const toErrorInfo = (error: unknown): MarketErrorInfo =>
  error instanceof MarketDataError ? error.info : { kind: "upstream", message: error instanceof Error ? error.message : "Error desconocido" };
