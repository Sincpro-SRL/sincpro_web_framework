// The screens' whole stack, loaded with the file and not inside a test: cold, beside the stories in
// Chrome, it alone took longer than an example is given (see `tests/index.test.ts`).
import "@sincpro/web-framework";

import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import ts from "typescript";
import { describe, it } from "vitest";

/**
 * The examples a reader copies run and compile, as written. Every ```tsx runnable (or ```ts
 * runnable) block of a page is joined, in order, into one module and imported: a block that
 * throws, or an `assert` that does not hold, fails the page. Blocks without `runnable` are
 * excerpts and are only read.
 */
const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = join(root, "tests/docs/.examples");

/** Every page that has one, so that a new page is never left out. `documentation.md` shows how a block is
 *  written, and runs nothing. */
const RUNNABLE = readdirSync(join(root, "docs"), { encoding: "utf8", recursive: true })
  .map((path) => `docs/${path}`)
  .filter((path) => path.endsWith(".md") && path !== "docs/documentation.md")
  .filter((path) => /```tsx? runnable\n/.test(readFileSync(join(root, path), "utf8")))
  .sort();

/** The runnable blocks of a page, as one module. */
function moduleOf(page: string): string {
  const text = readFileSync(join(root, page), "utf8");
  const blocks = [...text.matchAll(/```tsx? runnable\n([\s\S]*?)```/g)].map(
    (match) => match[1],
  );
  if (blocks.length === 0) throw new Error(`${page} has no runnable block`);
  mkdirSync(out, { recursive: true });
  const module = join(out, page.replace(/[/.]/g, "_") + ".tsx");
  writeFileSync(module, blocks.join("\n"));
  return module;
}

describe("documentation examples", () => {
  it.each(RUNNABLE)(
    "%s runs",
    async (page) => {
      await import(/* @vite-ignore */ pathToFileURL(moduleOf(page)).href);
      // An example imports the screens' whole stack (React, web-ui, composer) transformed cold:
      // beside the stories in Chrome that alone takes seconds, so each page has its own limit.
    },
    30_000,
  );

  it("compile, for who copies them into a strict project", () => {
    const pages = RUNNABLE.map(moduleOf);
    const { config } = ts.readConfigFile(join(root, "tsconfig.json"), (path) =>
      ts.sys.readFile(path),
    );
    const { options } = ts.parseJsonConfigFileContent(config, ts.sys, root);
    const program = ts.createProgram(pages, options);
    const problems = pages.flatMap((page) =>
      program.getSemanticDiagnostics(program.getSourceFile(page)).map(({ messageText }) => ({
        page: relative(out, page),
        problem: ts.flattenDiagnosticMessageText(messageText, " "),
      })),
    );
    assert.deepEqual(problems, []);
  }, 120_000);
});
