import assert from "node:assert/strict";

import {
  defineMeta,
  field,
  memoryTransport,
  Money,
  numberTextOf,
  restOperations,
} from "@sincpro/client-framework";
import { installCurrency, installRegion } from "@sincpro/client-framework/fields";
import { installTimeZone } from "@sincpro/client-framework/values";
import type { AnyRecord } from "@sincpro/criteria";
import {
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework/domains/common/infrastructure/copy";
import {
  readPastedLines,
  recordNamed,
  valuePasted,
} from "@sincpro/web-framework/domains/records/domain/pastedLines";
import type { PastedLine } from "@sincpro/web-ui";
import { afterEach, beforeEach, test } from "vitest";

import { productoMeta, productos } from "../../../../stories/support/contactos";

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
afterEach(() => {
  installTimeZone(undefined);
  installRegion(undefined);
  installCurrency(undefined);
});

const read = (name: string, text: string, held?: unknown) =>
  valuePasted(line, name, text, "es-BO", held);

test("a number is read in the region it was drawn in, whatever the language", () => {
  for (const [language, region] of [
    ["es", "es-MX"],
    ["en", "es-BO"],
    ["es", "es-BO"],
  ] as const) {
    installRegion(region);
    // «1,500» is a thousand and a half in one region, and one and a half in the other.
    for (const price of [1500, 1500.5, 0.125]) {
      const drawn = numberTextOf(price, language) ?? "";
      assert.equal(
        valuePasted(line, "price", drawn, language),
        price,
        `${language} ${region}`,
      );
    }
  }
});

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

test("an hour is read as it is written, and one that does not exist is not read", () => {
  const instant = (said: string) => {
    const value = read("at", said);
    return value === undefined ? undefined : new Date(value as string).toISOString();
  };
  assert.equal(instant("24/12/2026 2:30 p. m."), "2026-12-24T18:30:00.000Z");
  assert.equal(instant("24/12/2026, 2:30:15 PM"), "2026-12-24T18:30:00.000Z");
  assert.equal(instant("24/12/2026 12:05 a.m."), "2026-12-24T04:05:00.000Z");
  assert.equal(instant("2026-12-24T18:30:00Z"), "2026-12-24T18:30:00.000Z");
  assert.equal(instant("24/12/2026"), "2026-12-24T04:00:00.000Z");
  assert.equal(instant("24/12/2026 25:10"), undefined);
  assert.equal(instant("24/12/2026 14:75"), undefined);
  assert.equal(instant("24/12/2026 14:30 PM"), undefined);
  assert.equal(instant("24/12/2026 0:30 am"), undefined);
});

test("a money keeps its currency", () => {
  assert.deepEqual(read("price", "320,50", { amount: "1", currency: "USD" }), {
    amount: "320.5",
    currency: "USD",
  });
  assert.ok(Money.isMoney(read("price", "1", { amount: "1", currency: "USD" })));
});

const moneyMeta = defineMeta({
  aggregate: "Money",
  identity: "",
  fields: { amount: field.number({ exact: true }), currency: field.text() },
});
const priced = defineMeta({
  aggregate: "Line",
  identity: "id",
  fields: {
    id: field.text(),
    price: field.embedded(moneyMeta, { label: "Precio" }),
    cost: field.number({ label: "Costo", widget: "money" }),
    discount: field.embedded(
      defineMeta({
        aggregate: "Discount",
        identity: "",
        fields: { percent: field.number({ label: "Descuento" }), reason: field.text() },
      }),
    ),
  },
});

test("a money pasted where there was none is in the business's currency", () => {
  installCurrency("BOB");
  const price = (said: string, held?: unknown) =>
    valuePasted(priced, "price", said, "es-BO", held);
  assert.deepEqual(price("1.450,50"), { amount: "1450.5", currency: "BOB" });
  assert.deepEqual(price("Bs. 20"), { amount: "20", currency: "BOB" });
  assert.equal(price("a consultar"), undefined);
});

test("an amount in another currency is not read as one in ours", () => {
  installCurrency("BOB");
  const said = (name: string, text: string, held?: unknown) =>
    valuePasted(priced, name, text, "es-BO", held);
  // Twenty dollars over a price in bolivianos is not twenty bolivianos.
  for (const text of ["US$ 20", "20 USD", "$us 20", "€ 20"]) {
    assert.equal(said("price", text), undefined, text);
    assert.equal(said("cost", text), undefined, text);
  }
  assert.equal(said("cost", "Bs 20"), 20);
  const dollars = { amount: "1", currency: "USD" };
  assert.deepEqual(said("price", "US$ 20", dollars), { amount: "20", currency: "USD" });
  assert.deepEqual(said("price", "$us 20", dollars), { amount: "20", currency: "USD" });
  assert.equal(said("price", "Bs 20", dollars), undefined);
});

test("the dash of a price is never read as a minus", () => {
  installCurrency("BOB");
  for (const [text, amount] of [
    ["Bs.- 20", 20],
    ["Bs.- 1.250,50", 1250.5],
    ["20.-", 20],
    ["20,-", 20],
  ] as const) {
    const price = { amount: String(amount), currency: "BOB" };
    assert.deepEqual(valuePasted(priced, "price", text, "es-BO"), price, text);
    assert.equal(read("price", text), amount, text);
  }
  assert.equal(read("price", "Bs. -20"), -20);
});

test("a price in a code no country uses is pasted as any other", async () => {
  installCurrency("BOB");
  const held = { amount: "1", currency: "PUNTOS" };
  const range = ["12", "Bs 12", "13"].map((text, at) => ({
    kind: "change" as const,
    line: { id: String(at), price: held },
    cells: { price: text },
    texts: [text],
  }));
  // «Bs 12» says another one: it is said, and the lines around it are written.
  const { lines, unread } = await readPastedLines(range, {
    ...options,
    definition: priced,
    columns: ["price"],
  });
  assert.deepEqual(
    lines.map((one) => one.changes["price"]),
    [
      { amount: "12", currency: "PUNTOS" },
      { amount: "13", currency: "PUNTOS" },
    ],
  );
  assert.deepEqual(unread, [{ label: "Precio", text: "Bs 12" }]);
});

test("a column of a value the line embeds is pasted as any other", async () => {
  const row = { kind: "change", line: { id: "1" }, texts: ["10", "x"] } as const;
  const { lines, unread } = await readPastedLines(
    [{ ...row, cells: { "discount.percent": "10", "discount.nope": "x" } }],
    { ...options, definition: priced, columns: ["discount.percent"] },
  );
  assert.deepEqual(lines[0]?.changes, { "discount.percent": 10 });
  assert.deepEqual(unread, [{ label: "discount.nope", text: "x" }]);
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
    (await recordNamed(productos.collection, productoMeta, text, { operations }))?.id ?? null;
  assert.equal(await named("CEM-25"), "CEM-25");
  assert.equal(await named("cemento 50 KG"), "CEM-50");
  /* A part of a name is no name, and two with the same one are nobody. */
  assert.equal(await named("Cemento"), null);
  assert.equal(await named("Fierro 12 mm"), null);
  assert.equal(await named("Yeso"), null);
});

test("a record among many that say its name is found, and never by a word that is no name", async () => {
  const row = (code: string, title: string, notes = "") => ({
    code,
    title,
    picture: "",
    availability: "",
    notes,
  });
  const rows = [
    ...Array.from({ length: 40 }, (_, at) => row(`A-${String(at)}`, `Cemento ${String(at)}`)),
    row("CEM", "Cemento"),
    row("YES", "Yeso", "Escayola"),
    row("CAL", "Cal Viva"),
    ...Array.from({ length: 40 }, (_, at) =>
      row(`D-${String(at)}`, `CAL viva ${String(at)}`),
    ),
  ];
  const meta = { ...productoMeta, search: undefined } as typeof productoMeta;
  const operations = restOperations(memoryTransport({ "/productos": { meta, rows } }));
  const named = async (text: string) =>
    (await recordNamed(productos.collection, meta, text, { operations }))?.id ?? null;
  // Forty come before it, and the search answers eight.
  assert.equal(await named("Cemento"), "CEM");
  // In other letters, with more than a page that say it, nobody knows whether it is the only one:
  // the first of the page is called just so, and there may be another behind.
  assert.equal(await named("cal viva"), null);
});

test("what cannot go into a cell is said: a relation of many, a column that is no field", async () => {
  const asked: string[] = [];
  const { lines, unread } = await readPastedLines(
    range([{ note: "Cemento, Yeso", picking: "12", quantity: "3" }]),
    {
      ...options,
      headers: { picking: "Preparado" },
      relationOf: (field) =>
        field === "note"
          ? ({ relation: "note", key: "note", many: true, held: true } as never)
          : undefined,
      find: (_relation, text) => {
        asked.push(text);
        return Promise.resolve(null);
      },
    },
  );
  assert.deepEqual(asked, []);
  assert.deepEqual(lines[0]?.changes, { quantity: 3 });
  assert.deepEqual(unread, [
    { label: "Nota", text: "Cemento, Yeso" },
    { label: "Preparado", text: "12" },
  ]);
});

test("a blank row keeps its line, under the titles too", async () => {
  const { lines, unread } = await readPastedLines(
    range([
      { note: "Nota", quantity: "Cantidad" },
      { note: "uno", quantity: "1" },
      { note: "", quantity: "" },
      { note: "tres", quantity: "3" },
    ]),
    options,
  );
  assert.deepEqual(
    lines.map((one) => [one.line["id"], one.changes["note"]]),
    [
      ["0", "uno"],
      ["2", "tres"],
    ],
  );
  assert.deepEqual(unread, []);
});
