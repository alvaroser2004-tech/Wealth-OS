import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const fromRoot = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

/** Single-file build of the Wealth OS UI for the in-app preview (Artifact). The Next.js app is untouched. */
export default defineConfig({
  root: fromRoot("."),
  plugins: [react(), tailwindcss(), viteSingleFile()],
  define: { "process.env.NEXT_PUBLIC_SANDBOXED": JSON.stringify("1") },
  resolve: {
    alias: [
      { find: "next/link", replacement: fromRoot("./shims/next-link.tsx") },
      { find: "next/navigation", replacement: fromRoot("./shims/next-navigation.ts") },
      { find: "read-excel-file/browser", replacement: "read-excel-file/universal" },
      { find: "@", replacement: fromRoot("../src") },
    ],
  },
  build: { outDir: fromRoot("./dist"), emptyOutDir: true },
});
