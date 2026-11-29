import { DataSnapshotSchema, type DataSnapshot } from "./types";

/**
 * Persistence boundary. The app only talks to this interface, so moving from
 * browser storage to a synced backend (e.g. Supabase) means adding an adapter,
 * not touching features.
 */
export interface StorageAdapter {
  /** Shown to the user so they always know where their data lives. */
  readonly description: string;
  readonly isCloudSynced: boolean;
  load(): Promise<LoadResult>;
  save(snapshot: DataSnapshot): Promise<void>;
  clear(): Promise<void>;
}

export type LoadResult =
  | { readonly status: "empty" }
  | { readonly status: "ok"; readonly snapshot: DataSnapshot }
  | { readonly status: "corrupted"; readonly error: string };

const STORAGE_KEY = "wealth-os:data:v1";
const CORRUPTED_BACKUP_KEY = "wealth-os:data:corrupted";
/** Read by the inline theme script in the root layout before first paint. */
export const THEME_STORAGE_KEY = "wealth-os:theme";

export class StorageUnavailableError extends Error {
  constructor(cause: unknown) {
    super("El almacenamiento del navegador no está disponible.", { cause });
    this.name = "StorageUnavailableError";
  }
}

/** Parses and validates an untrusted JSON document (stored data or a user backup file). */
export function parseSnapshot(raw: string): { ok: true; snapshot: DataSnapshot } | { ok: false; error: string } {
  const json = ((): unknown => {
    try {
      return JSON.parse(raw);
    } catch {
      return undefined;
    }
  })();
  if (json === undefined) return { ok: false, error: "El archivo no contiene JSON válido." };
  const parsed = DataSnapshotSchema.safeParse(json);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: `Datos no válidos en "${first?.path.join(".") || "raíz"}": ${first?.message ?? "formato desconocido"}` };
  }
  return { ok: true, snapshot: parsed.data };
}

/**
 * Local, unencrypted storage in this browser only. Not synced, not backed up.
 * The UI states this explicitly in Settings.
 */
export const localStorageAdapter: StorageAdapter = {
  description: "Solo en este navegador (localStorage). Sin sincronización ni cifrado.",
  isCloudSynced: false,

  async load() {
    const raw = readKey(STORAGE_KEY);
    if (raw === null) return { status: "empty" };
    const parsed = parseSnapshot(raw);
    if (parsed.ok) return { status: "ok", snapshot: parsed.snapshot };
    // Keep the unreadable document aside instead of silently overwriting the user's data.
    writeKey(CORRUPTED_BACKUP_KEY, raw);
    return { status: "corrupted", error: parsed.error };
  },

  async save(snapshot) {
    writeKey(STORAGE_KEY, JSON.stringify(snapshot));
    writeKey(THEME_STORAGE_KEY, snapshot.settings.theme);
  },

  async clear() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch (error) {
      throw new StorageUnavailableError(error);
    }
  },
};

function readKey(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    throw new StorageUnavailableError(error);
  }
}

function writeKey(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    throw new StorageUnavailableError(error);
  }
}
