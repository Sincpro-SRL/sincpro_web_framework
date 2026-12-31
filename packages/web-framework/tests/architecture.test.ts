import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { expect, test } from "vitest";

/**
 * Context: two rules `make doctor` does not see, because they need the whole graph. `web/list` and
 * `web/record` used to import each other — a list edits its cells with the record's fields, a
 * record draws its relations as lists —: twenty-four modules in one circle, where the order the
 * bundler chose decided what was still `undefined`. What both draw with is `web/entity/`; the two
 * places where one opens the other load it when it is drawn (`lazyComponent`), which is not a
 * dependency of the module. Type imports count: a type cycle is a dependency pointing the wrong way.
 */

const SOURCE = join(import.meta.dirname, "..", "src");

/** The folders of `web/`, from what the others stand on to what stands on them. A folder imports
 *  itself and the ones before it. */
const WEB_FOLDERS = [
  "entity",
  "list",
  "record",
  "board",
  "interaction",
  "workspace",
] as const;

/** Module (`web/list/EntityList`) → the modules it imports. The folders' `index` are left out:
 *  they only publish, and through them everything would reach everything. */
function graph(): Map<string, string[]> {
  const filesIn = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) return filesIn(path);
      return /\.tsx?$/.test(entry.name) && entry.name !== "index.ts" ? [path] : [];
    });
  return new Map(
    filesIn(SOURCE).map((file) => [
      relative(SOURCE, file).replace(/\.tsx?$/, ""),
      [
        ...readFileSync(file, "utf8").matchAll(/from "@sincpro\/web-framework\/([^"]+)"/g),
      ].map((match) => match[1] ?? ""),
    ]),
  );
}

const webFolderOf = (module: string): string | undefined => {
  const [root, folder, file] = module.split("/");
  return root === "web" && file !== undefined ? folder : undefined;
};

test("every folder of web/ has its place", () => {
  const folders = readdirSync(join(SOURCE, "web"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  expect(folders.sort()).toEqual([...WEB_FOLDERS].sort());
});

test("a folder of web/ imports only itself and the ones before it", () => {
  const rankOf = (folder: string) => WEB_FOLDERS.findIndex((one) => one === folder);
  const climbing: string[] = [];
  for (const [module, imports] of graph()) {
    const from = webFolderOf(module);
    for (const target of imports) {
      const to = webFolderOf(target);
      if (to === undefined) continue;
      // What sits at the root of `web/` is below every folder: it draws for all of them.
      if (from === undefined ? module.startsWith("web/") : rankOf(to) > rankOf(from))
        climbing.push(`${module} → ${target}`);
    }
  }
  expect(climbing).toEqual([]);
});

test("no module imports itself back, not even through types", () => {
  const modules = graph();
  const visited = new Map<string, "open" | "done">();
  const path: string[] = [];
  const cycles: string[] = [];
  const visit = (module: string) => {
    visited.set(module, "open");
    path.push(module);
    for (const next of modules.get(module) ?? []) {
      if (!modules.has(next)) continue;
      if (visited.get(next) === "open")
        cycles.push([...path.slice(path.indexOf(next)), next].join(" → "));
      else if (visited.get(next) === undefined) visit(next);
    }
    path.pop();
    visited.set(module, "done");
  };
  for (const module of modules.keys()) if (visited.get(module) === undefined) visit(module);
  expect(cycles).toEqual([]);
});
