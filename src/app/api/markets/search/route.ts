import { searchSymbols } from "@/lib/markets/server/data";
import { badRequest, json } from "@/lib/markets/server/http";

const MIN_QUERY = 2;
const MAX_QUERY = 40;

/** GET /api/markets/search?q=apple — each distinct query costs 1 API credit once, then is cached for a week. */
export async function GET(request: Request): Promise<Response> {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().toLowerCase();
  if (query.length < MIN_QUERY || query.length > MAX_QUERY) return badRequest(`Escribe entre ${MIN_QUERY} y ${MAX_QUERY} caracteres.`);
  const result = await searchSymbols(query);
  return json(result.ok ? { results: result.data } : { error: result.error });
}
