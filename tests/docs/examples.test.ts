// The screens' whole stack, loaded with the file and not inside a test: cold, beside the stories in
// Chrome, it alone took longer than an example is given (see `tests/index.test.ts`).
import "@sincpro/web-framework";

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { describe, it } from "vitest";

/**
 * The examples a reader copies run, as written. Every ```tsx runnable (or ```ts runnable) block
 * of a page is joined, in order, into one module and imported: a block that throws, or an
 * `assert` that does not hold, fails the page. Blocks without `runnable` are excerpts and are
 * only read.
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = join(root, "tests/docs/.examples");

const RUNNABLE = [
  "docs/levels.md",
  "docs/entity-and-records.md",
  "docs/one-level-at-a-time.md",
  "docs/values-and-records.md",
  "docs/lists.md",
  "docs/records.md",
  "docs/aggregates.md",
  "docs/interactions.md",
  "docs/stages.md",
  "docs/commands.md",
  "docs/queries-and-changes.md",
  "docs/server-rendering.md",
  "docs/workspace.md",
  "docs/extension.md",
  "docs/device.md",
  "docs/telemetry-and-errors.md",
];

describe("documentation examples", () => {
  it.each(RUNNABLE)(
    "%s runs",
    async (page) => {
      const text = readFileSync(join(root, page), "utf8");
      const blocks = [...text.matchAll(/```tsx? runnable\n([\s\S]*?)```/g)].map(
        (match) => match[1],
      );
      if (blocks.length === 0) throw new Error(`${page} has no runnable block`);
      mkdirSync(out, { recursive: true });
      const module = join(out, page.replace(/[/.]/g, "_") + ".tsx");
      writeFileSync(module, blocks.join("\n"));
      await import(/* @vite-ignore */ pathToFileURL(module).href);
      // An example imports the screens' whole stack (React, web-ui, composer) transformed cold:
      // beside the stories in Chrome that alone takes seconds, so each page has its own limit.
    },
    30_000,
  );
});
