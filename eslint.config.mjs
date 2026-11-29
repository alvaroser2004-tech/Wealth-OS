import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * `ts-patterns/*` rules are enforced by an external editor hook (TypeScript Patterns Enforcer),
 * not by ESLint. Registering the namespace as no-ops lets its `eslint-disable` directives
 * coexist with this config instead of failing as unknown rules.
 */
const noop = { create: () => ({}) };
const tsPatternsNamespace = {
  plugins: { "ts-patterns": { rules: { "no-magic-numbers": noop, "no-param-reassign": noop } } },
  linterOptions: { reportUnusedDisableDirectives: "off" },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  tsPatternsNamespace,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // In-app preview build (own package.json and dependencies).
    "demo/**",
  ]),
]);

export default eslintConfig;
