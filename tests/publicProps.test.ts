import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { test } from "vitest";

const SOURCE = join(import.meta.dirname, "../src");

const read = (path: string) => readFileSync(join(SOURCE, path), "utf8");

/** What the public indexes export: each value by its name, each type as `type EntityPickerProps`. */
const exported = new Set(
  ["web/index.ts", "react/index.ts"].flatMap((path) =>
    [...read(path).matchAll(/^export (type )?\{([^}]*)\}/gm)].flatMap(([, allTypes, names]) =>
      names!
        .split(",")
        .map((name) => name.trim())
        .filter((name) => name !== "")
        .map((name) => (allTypes === undefined ? name : `type ${name}`)),
    ),
  ),
);

test("a generic component's props have a name an application can write", () => {
  // Wrapping one, an application types what it takes. `ComponentProps<typeof EntityPicker>` would
  // answer it for a component with no type parameter; of a generic one it loses the record's type.
  const components = readdirSync(SOURCE, { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".tsx"))
    .flatMap((path) => [...read(path).matchAll(/^export function ([A-Z]\w+)</gm)])
    .map(([, name]) => name!)
    .filter((name) => exported.has(name));

  assert.ok(components.includes("EntityPicker"), "the components were found");
  assert.deepEqual(
    components.filter((name) => !exported.has(`type ${name}Props`)),
    [],
  );
});
