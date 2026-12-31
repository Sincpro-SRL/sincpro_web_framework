import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const src = fileURLToPath(new URL("./src", import.meta.url));
const client = fileURLToPath(new URL("../client-framework/src", import.meta.url));

/**
 * Context: the package is not built as an application — `make build` compiles `src/` with tsc
 * and whoever consumes it bundles it. This is only for Storybook.
 *
 * The alias exists because the package imports itself (`@sincpro/web-framework/...`): without
 * it Vite would resolve that name through `exports` to `dist/`, which Storybook must never
 * need. client-framework, released beside it, is read from its source too: what changes there is
 * seen here with nothing built. `dedupe` keeps ONE React: web-ui and criteria-react bring hooks,
 * and a second copy breaks them.
 */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: [
      {
        find: /^@sincpro\/web-framework$/,
        replacement: `${src}/index.ts`,
      },
      { find: /^@sincpro\/web-framework\/core$/, replacement: `${src}/core/index.ts` },
      { find: /^@sincpro\/web-framework\/react$/, replacement: `${src}/react/index.ts` },
      { find: /^@sincpro\/web-framework\//, replacement: `${src}/` },
      { find: /^@sincpro\/client-framework$/, replacement: `${client}/index.ts` },
      {
        find: /^@sincpro\/client-framework\/(console|opentelemetry|sentry)$/,
        replacement: `${client}/observability/adapters/$1.ts`,
      },
      {
        find: /^@sincpro\/client-framework\/parquet$/,
        replacement: `${client}/client/adapters/parquet.ts`,
      },
      { find: /^@sincpro\/client-framework\//, replacement: `${client}/` },
    ],
  },
});
