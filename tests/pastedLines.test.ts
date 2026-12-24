import assert from "node:assert/strict";

import {
  defineMeta,
  field,
  installTimeZone,
  memoryTransport,
  Money,
  restOperations,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import {
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework/core/copy";
import {
  readPastedLines,
  recordNamed,
  valuePasted,
} from "@sincpro/web-framework/web/record/pastedLines";
import type { PastedLine } from "@sincpro/web-ui";
import { afterEach, beforeEach, test } from "vitest";

import { productoMeta, productos } from "../stories/support/contactos";

const line = defineMeta({
  aggregate: "Line",
  identity: "id",
  display: "note",
  name: "Líneas",
  fields: {
    id: field.text({ label: "Línea", readonly: true }),
    note: field.text({ label: "Nota" }),
    quantity: field.integer({ label: "Cantidad" }),
    price: field.number({ label: "Precio" }),
    urgent: field.boolean({ label: "Urgente" }),
    due: field.date({ label: "Entrega" }),
    at: field.datetime({ label: "Hora" }),
    unit: field.choice(["kg", "bx"], {
      label: "Unidad",
      labels: { kg: "Kilogramo", bx: "Caja" },
    }),
  },
});

beforeEach(() => {
  installFrameworkCopy(SPANISH_FRAMEWORK_COPY);
  installTimeZone("America/La_Paz");
});
afterEach(() => installTimeZone(undefined));

const read = (name: string, text: string, held?: unknown) =>
  valuePasted(line, name, text, "es-BO", held);

test("each cell is read by the type of its field", () => {
  assert.equal(read("quantity", "1.200"), 1200);
  assert.equal(read("quantity", "2,5"), undefined);
  assert.equal(read("price", "Bs. 1.450,50"), 1450.5);
  assert.equal(read("price", "gratis"), undefined);
  assert.equal(read("urgent", "Sí"), true);
  assert.equal(read("urgent", "no"), false);
  assert.equal(read("urgent", "tal vez"), undefined);
  assert.equal(read("due", "24/12/2026"), "2026-12-24");
  assert.equal(read("due", "31/02/2026"), undefined);
  assert.equal(read("unit", "caja"), "bx");
  assert.equal(read("unit", "KG"), "kg");
  assert.equal(read("unit", "litro"), undefined);
  assert.equal(read("note", "  tal cual  "), "tal cual");
});

test("an instant is read on the wall clock of the business", () => {
  assert.equal(
    new Date(read("at", "24/12/2026 14:30") as string).toISOString(),
    "2026-12-24T18:30:00.000Z",
  );
});

test("a money keeps its currency", () => {
  assert.deepEqual(read("price", "320,50", { amount: "1", currency: "USD" }), {
    amount: "320.5",
    currency: "USD",
  });
  assert.ok(Money.isMoney(read("price", "1", { amount: "1", currency: "USD" })));
});

const range = (rows: Record<string, string>[]): PastedLine<AnyRecord>[] =>
  rows.map((cells, at) => ({
    kind: "change",
    line: { id: String(at) },
    cells,
    texts: Object.values(cells),
  }));

const options = {
  definition: line,
  columns: ["note", "quantity", "price", "unit"],
  locale: "es-BO",
  writable: (_line: AnyRecord, name: string) => name !== "id",
  relationOf: () => undefined,
  find: () => Promise.resolve(null),
};

test("the copied titles are no line, and the rows keep their place", async () => {
  const { lines, unread } = await readPastedLines(
    range([
      { note: "Nota", quantity: "cantidad" },
      { note: "uno", quantity: "1" },
      { note: "dos", quantity: "2" },
    ]),
    options,
  );
  assert.deepEqual(
    lines.map((one) => [one.line["id"], one.changes["note"]]),
    [
      ["0", "uno"],
      ["1", "dos"],
    ],
  );
  assert.deepEqual(unread, []);
});

test("titles in another order, among others, say which column is which", async () => {
  const { lines, unread, strange } = await readPastedLines(
    range([
      { note: "N°", quantity: "Precio", price: "Cantidad", unit: "Total" },
      { note: "1", quantity: "4,50", price: "12", unit: "54" },
    ]),
    options,
  );
  assert.deepEqual(lines[0]?.changes, { price: 4.5, quantity: 12 });
  assert.deepEqual(strange, ["N°", "Total"]);
  assert.deepEqual(unread, []);
});

test("a line that says one title is a line, and what falls past the last column is said", async () => {
  const [first] = range([{ note: "Precio", quantity: "3" }]);
  const { lines, unread, strange } = await readPastedLines(
    [{ ...first!, texts: ["Precio", "3", "de más"] }],
    options,
  );
  assert.deepEqual(lines[0]?.changes, { note: "Precio", quantity: 3 });
  assert.deepEqual(unread, [{ label: "", text: "de más" }]);
  assert.deepEqual(strange, []);
});

test("a blank cell writes nothing; one that may not be written is said", async () => {
  const { lines, unread } = await readPastedLines(
    range([{ note: "", quantity: "3", id: "PL-9", price: "x" }]),
    options,
  );
  assert.deepEqual(lines[0]?.changes, { quantity: 3 });
  assert.deepEqual(unread, [
    { label: "Línea", text: "PL-9" },
    { label: "Precio", text: "x" },
  ]);
});

test("a name repeated in a hundred rows is asked once", async () => {
  const asked: string[] = [];
  const relation = {
    relation: "product",
    key: "product_code",
    target: "Product",
    many: false,
    held: true,
  };
  const { lines } = await readPastedLines(
    range(Array.from({ length: 100 }, () => ({ note: "Cemento" }))),
    {
      ...options,
      relationOf: () => relation as never,
      find: (_relation, text) => {
        asked.push(text);
        return Promise.resolve({ id: "CEM", record: { code: "CEM" } });
      },
    },
  );
  assert.deepEqual(asked, ["Cemento"]);
  assert.equal(lines.length, 100);
  assert.deepEqual(lines[0]?.changes, { product_code: "CEM", product: { code: "CEM" } });
});

test("a record is taken only when one says exactly that", async () => {
  const rows = [
    ["CEM-50", "Cemento 50 kg"],
    ["CEM-25", "Cemento 25 kg"],
    ["FIE-12", "Fierro 12 mm"],
    ["FIE-12B", "Fierro 12 mm"],
  ].map(([code, title]) => ({ code, title, picture: "", availability: "", notes: "" }));
  const operations = restOperations(
    memoryTransport({ "/productos": { meta: productoMeta, rows } }),
  );
  const named = async (text: string) =>
    (await recordNamed(operations, productos, productoMeta, text))?.id ?? null;
  assert.equal(await named("CEM-25"), "CEM-25");
  assert.equal(await named("cemento 50 KG"), "CEM-50");
  /* A part of a name is no name, and two with the same one are nobody. */
  assert.equal(await named("Cemento"), null);
  assert.equal(await named("Fierro 12 mm"), null);
  assert.equal(await named("Yeso"), null);
});
