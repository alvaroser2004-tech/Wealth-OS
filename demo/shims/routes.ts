/** App paths ↔ plain `#name` anchors (the only hash form the Artifact viewer passes through). */
export const PATH_TO_HASH: Record<string, string> = {
  "/": "resumen",
  "/patrimonio": "patrimonio",
  "/movimientos": "movimientos",
  "/movimientos/importar": "importar",
  "/objetivos": "objetivos",
  "/inversiones": "inversiones",
  "/configuracion": "configuracion",
};

const HASH_TO_PATH: Record<string, string> = Object.fromEntries(Object.entries(PATH_TO_HASH).map(([path, hash]) => [hash, path]));

export const currentPath = (): string => HASH_TO_PATH[window.location.hash.slice(1)] ?? "/";
