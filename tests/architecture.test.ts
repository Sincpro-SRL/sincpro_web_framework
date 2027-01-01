import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { test } from "vitest";

/**
 * How the package is laid out, held by the build: the same test `@sincpro/client-framework` has of
 * itself, and what `sincpro-client check` asks of an application.
 *
 * Context: lists and records used to import each other — a list edits its cells with the record's
 * fields, a record draws its relations as lists —: twenty-four modules in one circle, where the order
 * the bundler chose decided what was still `undefined`. What opens one from further on loads it when it
 * is drawn (`lazyComponent`): that is not a dependency of the module, and says so in `LOADED_LATER`.
 */
const SOURCE = "src";
const PACKAGE = "@sincpro/web-framework";

/** Each domain and the ones it may know: always below it, so nothing goes round in a circle. */
const KNOWS: Readonly<Record<string, readonly string[]>> = {
  common: [],
  // The browser, and what is sent from it: nobody draws here.
  device: [],
  observability: [],
  // Level 3, drawn: a value, another record, what may be done, one record.
  fields: ["common"],
  relations: ["common", "fields"],
  actions: ["common", "fields", "relations"],
  lists: ["common", "device", "fields", "relations", "actions"],
  records: ["common", "fields", "relations", "actions", "lists"],
  // Level 4: the whole screens, and where one is drawn.
  boards: ["common", "lists"],
  interactions: ["common"],
  views: ["common", "relations", "lists", "records"],
  screens: ["common", "fields", "relations", "actions", "lists", "records", "views"],
  // Level 5: where a screen is found, and what each area brings.
  workspace: ["common", "relations", "actions", "lists", "views", "screens"],
  // Apart: an application's browser tests run it, in Node, and no application loads it.
  testing: ["common"],
};

/** What one domain loads of another that stands on it, once it is drawn. */
const LOADED_LATER: readonly string[] = [
  "relations/components/EntityPicker.tsx -> lists/components/EntityList",
  "lists/components/entityList/columns.tsx -> records/components/CellEdit",
];

/** What each layer of a domain may know of its own: never the ones that stand on it. A compound piece
 *  (`components/entityList/`) keeps what is only its own together, its hooks included. */
const LAYERS: Readonly<Record<string, readonly string[]>> = {
  domain: ["domain"],
  infrastructure: ["domain", "infrastructure"],
  adapters: ["domain", "infrastructure", "adapters"],
  services: ["domain", "infrastructure", "adapters", "services"],
  components: ["domain", "infrastructure", "adapters", "services", "components"],
  entrypoints: [
    "domain",
    "infrastructure",
    "adapters",
    "services",
    "components",
    "entrypoints",
  ],
};

const filesIn = (folder: string): string[] =>
  readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });

/** `src/domains/lists/services/groups.ts` → `["lists", "services", "groups.ts"]`. */
const placeOf = (path: string) => path.split("/").slice(2);

const FILES = filesIn(join(SOURCE, "domains"));
const textOf = (path: string) =>
  readFileSync(path, "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/[^\n]*/gm, "");

/** Every import of the package's own: who asks, and what for (`lists/services/groups`). */
const importsBy = (pattern: RegExp) =>
  FILES.flatMap((path) =>
    [...textOf(path).matchAll(pattern)].map((found) => ({ path, asked: found[1] ?? "" })),
  );
const IMPORTS = importsBy(/from "@sincpro\/web-framework\/domains\/([^"]+)"/g);
const LOADS = importsBy(/import\(\s*"@sincpro\/web-framework\/domains\/([^"]+)"/g);

test("src/ holds the domains and the package's entries, and nothing else", () => {
  assert.deepEqual(readdirSync(SOURCE).sort(), ["domains", "entrypoints"]);
  assert.deepEqual(
    readdirSync(join(SOURCE, "domains")).sort(),
    Object.keys(KNOWS).sort(),
    "a new domain says here which ones it knows",
  );
});

test("a domain is its layers", () => {
  const loose = FILES.filter((path) => {
    const [, layer, file] = placeOf(path);
    return file === undefined || LAYERS[layer ?? ""] === undefined;
  });
  assert.deepEqual(loose, []);
});

test("a domain knows only the ones below it, by their door", () => {
  const wrong = IMPORTS.filter(({ path, asked }) => {
    const [from = ""] = placeOf(path);
    const [to = "", layer, file] = asked.split("/");
    if (to === from) return false;
    if (KNOWS[from]?.includes(to) !== true) return true;
    const isDoor = layer === "entrypoints" && (file === undefined || file === "internal");
    // What runs in Node takes the words alone: the door of `common` draws.
    return !(isDoor || (from === "testing" && asked === "common/infrastructure/copy"));
  });
  assert.deepEqual(
    wrong.map(({ path, asked }) => `${path} -> ${asked}`),
    [],
  );
});

test("what opens one from further on loads it when it is drawn, and is said here", () => {
  const later = LOADS.filter(({ path, asked }) => {
    const [from = ""] = placeOf(path);
    const [to = ""] = asked.split("/");
    return to !== from && KNOWS[from]?.includes(to) !== true;
  }).map(({ path, asked }) => `${placeOf(path).join("/")} -> ${asked}`);
  assert.deepEqual(later.sort(), [...LOADED_LATER].sort());
});

test("inside a domain, no layer knows one that stands on it", () => {
  const wrong = IMPORTS.filter(({ path, asked }) => {
    const [from, layer = ""] = placeOf(path);
    const [to, asks = ""] = asked.split("/");
    return to === from && LAYERS[layer]?.includes(asks) !== true;
  });
  assert.deepEqual(
    wrong.map(({ path, asked }) => `${path} -> ${asked}`),
    [],
  );
});

test("no module imports itself back, not even through types", () => {
  const graph = new Map<string, string[]>();
  for (const { path, asked } of IMPORTS) {
    const from = path.replace(/^src\/domains\//, "").replace(/\.tsx?$/, "");
    const [, layer, file] = asked.split("/");
    const to = layer === "entrypoints" && file === undefined ? `${asked}/index` : asked;
    graph.set(from, [...(graph.get(from) ?? []), to]);
  }
  const done = new Set<string>();
  const circles: string[] = [];
  const visit = (module: string, path: readonly string[]) => {
    if (path.includes(module)) {
      circles.push([...path.slice(path.indexOf(module)), module].join(" -> "));
      return;
    }
    if (done.has(module)) return;
    for (const next of graph.get(module) ?? []) visit(next, [...path, module]);
    done.add(module);
  };
  for (const module of graph.keys()) visit(module, []);
  assert.deepEqual(circles, []);
});

test("a door only names what its domain gives", () => {
  const doors = [...FILES, ...filesIn(join(SOURCE, "entrypoints"))].filter((path) =>
    /\/entrypoints\//.test(path),
  );
  const holding = doors.filter((path) =>
    textOf(path)
      .replace(/export (type )?(\*|\{[^}]*\}) from "[^"]+";/g, "")
      .trim(),
  );
  assert.deepEqual(holding, []);
  assert.ok(doors.every((path) => readFileSync(path, "utf8").includes(PACKAGE)));
});

/** Every module a door brings as it loads, its own and the ones they ask: what is loaded when it is
 *  drawn is not in it. */
function broughtBy(door: string): ReadonlySet<string> {
  const files = new Map(
    [...FILES, ...filesIn(join(SOURCE, "entrypoints"))].map((path) => [
      path.replace(/^src\//, "").replace(/(\/index)?\.tsx?$/, ""),
      path,
    ]),
  );
  const brought = new Set<string>();
  const visit = (module: string) => {
    const path = files.get(module);
    if (path === undefined || brought.has(module)) return;
    brought.add(module);
    for (const found of textOf(path).matchAll(/from "@sincpro\/web-framework\/([^"]+)"/g))
      visit(found[1] ?? "");
  };
  visit(door);
  return brought;
}

test("the door of a level brings its level and the ones below, never one above", () => {
  const domainsOf = (door: string) =>
    new Set(
      [...broughtBy(door)].flatMap((module) =>
        module.startsWith("domains/") ? [module.split("/")[1] ?? ""] : [],
      ),
    );
  const records = domainsOf("entrypoints/records");
  for (const above of ["boards", "interactions", "views", "screens", "workspace"])
    assert.ok(!records.has(above), `/records brings ${above}`);
  assert.ok(!domainsOf("entrypoints/views").has("workspace"), "/views brings workspace");
});
