import { defineCollection } from "@sincpro/client-framework";
import {
  calculated,
  type PivotAxes,
  readCollection,
  readPivot,
  shareOf,
} from "@sincpro/client-framework/collections";
import { type AnyRecord, type Bucket, type Criteria, measure } from "@sincpro/criteria";
import {
  installFrameworkCopy,
  pivotOf,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework";
import {
  axisLabels,
  axisSpans,
  chartFromPivot,
  installCopy,
  pathKey,
  type PivotKey,
  SPANISH_COPY,
} from "@sincpro/web-ui";
import { expect, test } from "vitest";

import { facturaMeta } from "../../../../stories/support/ventas";

installFrameworkCopy(SPANISH_FRAMEWORK_COPY);
installCopy(SPANISH_COPY);

/** A bucket as the server counts it: a month cut by its grain is the period, «2026-09». */
function bucket(
  field: string,
  value: unknown,
  count: number,
  groups: readonly Bucket<AnyRecord>[] = [],
): Bucket<AnyRecord> {
  const measures = { amount_total: String(count * 10) };
  return { field, value, count, measures, criteria: {}, groups: [...groups] };
}

/** What web-ui draws of a crossing a server answered: the two questions it is asked. */
async function drawn(
  crossed: readonly Bucket<AnyRecord>[],
  byColumn: readonly Bucket<AnyRecord>[],
  axes: PivotAxes,
  meta = facturaMeta as never,
) {
  const across = [axes.columns].flat().length;
  const invoices = defineCollection<AnyRecord>({
    meta,
    search: async ({ grouping }: Criteria) => ({
      rows: (grouping?.group_by?.length === across ? byColumn : crossed) as never,
    }),
  });
  const reading = await readPivot(invoices, axes, { locale: "es" });
  return pivotOf(reading, { meta, locale: "es" });
}

const BY_MONTH = { rows: [["invoice_date", "month"]], columns: "state" } as const;
const SUMMED = { measures: ["amount_total"] } as const;

// Invoices by month × state: September and November, none in October, two without a date.
const crossed = [
  bucket("invoice_date", "2026-09", 3, [
    bucket("state", "paid", 2),
    bucket("state", "draft", 1),
  ]),
  bucket("invoice_date", "2026-11", 4, [bucket("state", "paid", 4)]),
  bucket("invoice_date", null, 2, [bucket("state", "draft", 2)]),
];
const byColumn = [bucket("state", "paid", 6), bucket("state", "draft", 3)];

test("a level cut by a grain is keyed by its period, and web-ui reads it as a month", async () => {
  const { pivot, rowOf } = await drawn(crossed, byColumn, { ...BY_MONTH, ...SUMMED });
  // The period, never the field's value read as an instant («31/08/2026 20:00» in La Paz).
  expect(pivot.rows.keys).toEqual([["2026-09"], ["2026-11"], [""]]);
  expect(pivot.rows.keys.map((key) => axisLabels(pivot.rows, key).join(""))).toEqual([
    "Septiembre de 2026",
    "Noviembre de 2026",
    "sin fecha",
  ]);
  // A level without a grain still reads as its value says it.
  expect(pivot.columns.keys).toEqual([["Pagada"], ["Borrador"]]);
  expect(pivot.cell(["2026-09"], ["Pagada"])?.count).toBe(2);
  expect(pivot.cell(["2026-11"], ["Borrador"])).toBeUndefined();
  expect(pivot.rowTotal?.([""])?.count).toBe(2);
  expect(pivot.columnTotal?.(["Pagada"])?.count).toBe(6);
  // What is pressed says which group it is, as the server named it.
  expect(rowOf(["2026-11"])?.total.value).toBe("2026-11");
  expect(rowOf(["2027-01"])).toBeUndefined();
});

test("a chart over a pivot by month fills the months nothing fell in, the undated last", async () => {
  const { pivot } = await drawn(crossed, byColumn, { ...BY_MONTH, ...SUMMED });
  const chart = chartFromPivot(pivot);
  expect(chart.categories.map((one) => one.label)).toEqual([
    "Septiembre de 2026",
    "Octubre de 2026",
    "Noviembre de 2026",
    "sin fecha",
  ]);
  // October is a month with nothing, not a missing one.
  expect(chart.categories[1]?.key).toEqual(["2026-10"]);
});

test("a figure reads short under a chart's tick, and says whether it adds up", async () => {
  const { pivot } = await drawn(crossed, byColumn, { ...BY_MONTH, ...SUMMED });
  const [total] = pivot.measures;
  // «Total» is a number the model sums: to the million, and additive.
  // (`Intl` puts a no-break space before the unit: `\s`.)
  expect(total?.formatShort?.(1204933)).toMatch(/^1,2\sM$/);
  expect(total?.additive).toBe(true);
  // An average is not a sum: a chart must not add two of them into «otros».
  const averaged = await drawn(crossed, byColumn, {
    ...BY_MONTH,
    measures: { amount_total: measure.avg("amount_total") },
  });
  expect(averaged.pivot.measures[0]?.additive).toBe(false);
});

test("a relation's groups are named by what the server sent, and a hidden one is not its id", async () => {
  const axes = { rows: "customer", columns: "state", ...SUMMED } as const;
  const keysOf = async (display: string | null) => {
    const customer = { ...bucket("customer", "c1", 2), display };
    return (await drawn([customer], [bucket("state", "paid", 2)], axes)).pivot.rows.keys;
  };
  expect(await keysOf("Globex Bolivia")).toEqual([["Globex Bolivia"]]);
  expect(await keysOf(null)).toEqual([["Sin acceso"]]);
});

test("two groups that read the same are two rows, each with its own figures", async () => {
  // Two customers of one name, and two more the caller may not read.
  const customers = [
    { ...bucket("customer", "c1", 3, [bucket("state", "paid", 3)]), display: "Juan Pérez" },
    { ...bucket("customer", "c2", 5, [bucket("state", "paid", 5)]), display: "Juan Pérez" },
    { ...bucket("customer", "c3", 1, [bucket("state", "draft", 1)]), display: null },
    { ...bucket("customer", "c4", 2, [bucket("state", "paid", 2)]), display: null },
  ];
  const { pivot, rowOf } = await drawn(customers, byColumn, {
    rows: "customer",
    columns: "state",
    ...SUMMED,
  });
  const { keys } = pivot.rows;
  expect(keys.map((key) => pivot.rowTotal?.(key)?.count)).toEqual([3, 5, 1, 2]);
  expect(keys.map((key) => pivot.cell(key, ["Pagada"])?.count)).toEqual([3, 5, undefined, 2]);
  expect(keys.slice(0, 2)).toEqual([["Juan Pérez"], ["Juan Pérez (2)"]]);
  expect(keys.map((key) => rowOf(key)?.total.value)).toEqual(["c1", "c2", "c3", "c4"]);

  // The same down the columns, whichever question brings each group.
  const across = await drawn(
    [bucket("state", "paid", 10, [customers[1]!, customers[0]!])],
    customers,
    { rows: ["state"], columns: "customer", ...SUMMED },
  );
  expect(
    across.pivot.columns.keys.map((key) => [
      across.pivot.cell(["Pagada"], key)?.count,
      across.pivot.columnTotal?.(key)?.count,
    ]),
  ).toEqual([
    [3, 3],
    [5, 5],
    [undefined, 1],
    [undefined, 2],
  ]);
});

// ── As many levels as it takes, and none ─────────────────────────────────────────────────────

const SALES = [
  { id: 1, region: "Norte", product: "Pan", sold_on: "2026-01-05", amount: 100, cost: 60 },
  { id: 2, region: "Norte", product: "Leche", sold_on: "2026-05-05", amount: 50, cost: 45 },
  { id: 3, region: "Sur", product: "Pan", sold_on: "2026-01-09", amount: 300, cost: 200 },
  { id: 4, region: "Este", product: "Leche", sold_on: "2027-01-20", amount: 30, cost: 10 },
];
const sales = defineCollection({ rows: SALES });
const Vendido = measure.sum<(typeof SALES)[number]>("amount");

test("each level of a side is a level of the grid: a product inside its region", async () => {
  const reading = await readPivot(sales, {
    rows: ["region", "product"],
    columns: [
      ["sold_on", "year"],
      ["sold_on", "quarter"],
    ],
    measures: { Vendido },
  });
  const { pivot, rowOf } = pivotOf(reading, { meta: sales.meta, locale: "es" });
  expect(pivot.rows.levels.map(({ field }) => field)).toEqual(["region", "product"]);
  expect(pivot.rows.keys).toEqual([
    ["Este", "Leche"],
    ["Norte", "Leche"],
    ["Norte", "Pan"],
    ["Sur", "Pan"],
  ]);
  expect(axisSpans(pivot.columns, 0).map(({ label, span }) => [label, span])).toEqual([
    ["2026", 2],
    ["2027", 1],
  ]);
  expect(pivot.cell(["Norte", "Pan"], ["2026", "2026-Q1"])?.values).toEqual({ Vendido: 100 });
  expect(rowOf(["Norte", "Leche"])?.path.map(({ value }) => value)).toEqual([
    "Norte",
    "Leche",
  ]);
});

test("a region is a row before its products, and a year a column after its quarters", async () => {
  const reading = await readPivot(sales, {
    rows: ["region", "product"],
    columns: [
      ["sold_on", "year"],
      ["sold_on", "quarter"],
    ],
    measures: { Vendido },
    subtotals: true,
  });
  const { pivot, rowOf, columnOf } = pivotOf(reading, { meta: sales.meta, locale: "es" });
  const read = (key: PivotKey) => axisLabels(pivot.columns, key);
  expect(pivot.rows.keys).toEqual([
    ["Este", "Total"],
    ["Este", "Leche"],
    ["Norte", "Total"],
    ["Norte", "Leche"],
    ["Norte", "Pan"],
    ["Sur", "Total"],
    ["Sur", "Pan"],
  ]);
  expect(pivot.columns.keys.map(read)).toEqual([
    ["2026", "T1"],
    ["2026", "T2"],
    ["2026", "Total"],
    ["2027", "T1"],
    ["2027", "Total"],
  ]);
  const sold = (row: PivotKey, column: PivotKey) =>
    pivot.cell(row, column)?.values["Vendido"];
  const [, , year] = pivot.columns.keys;
  expect([sold(["Norte", "Total"], year!), sold(["Norte", "Pan"], year!)]).toEqual([
    150, 100,
  ]);
  expect(pivot.rowTotal?.(["Norte", "Total"])?.values).toEqual({ Vendido: 150 });
  expect(pivot.columnTotal?.(year!)?.values).toEqual({ Vendido: 450 });
  expect(pivot.total?.values).toEqual({ Vendido: 480 });
  // Pressed, each says which group it is.
  expect(rowOf(["Norte", "Total"])?.total.value).toBe("Norte");
  expect(columnOf(year!)?.total.value).toBe("2026");
});

test("a subtotal is never taken for a product that is called as it", async () => {
  const oneCalledSo = defineCollection({
    rows: [
      { id: 1, region: "Norte", product: "Total", sold_on: "2026-01-05", amount: 100 },
      { id: 2, region: "Norte", product: "Pan", sold_on: "2026-01-05", amount: 50 },
    ],
  });
  const reading = await readPivot(oneCalledSo, {
    rows: ["region", "product", ["sold_on", "month"]],
    measures: { Vendido: measure.sum("amount") },
    subtotals: true,
  });
  const { pivot, rowOf } = pivotOf(reading, { meta: oneCalledSo.meta, locale: "es" });
  const { keys } = pivot.rows;
  expect(new Set(keys.map(pathKey)).size, "no two rows under one key").toBe(keys.length);
  const countOf = (key: PivotKey) => pivot.cell(key, ["Vendido"])?.count;
  expect(keys.map((key) => [rowOf(key)?.total.value, countOf(key)])).toEqual([
    ["Norte", 2],
    ["Pan", 1],
    ["2026-01", 1],
    ["Total", 1],
    ["2026-01", 1],
  ]);
  // Below the line of a group there is nothing: never «sin fecha».
  expect(axisLabels(pivot.rows, keys[0]!)).toEqual(["Norte", "Total", " "]);
});

test("a figure pressed is a group: how it reads, and the question that opens its records", async () => {
  const axes = {
    rows: ["region", "product"],
    columns: [
      ["sold_on", "year"],
      ["sold_on", "quarter"],
    ],
    measures: { Vendido },
    subtotals: true,
  } as const;
  const read = { meta: sales.meta, locale: "es" };
  const { groupOf, opens } = pivotOf(await readPivot(sales, axes), read);
  const opened = async (row: PivotKey, column?: PivotKey) => {
    const group = groupOf(row, column);
    if (group === undefined) return undefined;
    const { rows } = await readCollection(sales, group.criteria);
    return [group.name, rows.map(({ id }) => id)];
  };
  expect(opens).toBe(true);
  expect(await opened(["Norte", "Pan"], ["2026", "2026-Q1"])).toEqual([
    "Norte · Pan · 2026 · T1",
    [1],
  ]);
  // A region in a year, all its products and all its quarters; and a product, whenever it was.
  expect(await opened(["Norte", "Total"], ["2026", "Total"])).toEqual([
    "Norte · 2026",
    [1, 2],
  ]);
  expect(await opened(["Norte", "Pan"])).toEqual(["Norte · Pan", [1]]);
  expect(groupOf(["Sur", "Pan"], ["2027", "2027-Q1"]), "nothing fell there").toBeUndefined();
  expect(groupOf(["Norte", "Pan"], ["otros"]), "a tail a chart gathered").toBeUndefined();

  // «Every Monday» is no condition on a date, nor is what is inside it.
  const byWeekday = pivotOf(
    await readPivot(sales, {
      rows: [{ field: "sold_on", part: "day_of_week" }, "region"],
      measures: { Vendido },
    }),
    read,
  );
  const [monday] = byWeekday.pivot.rows.keys;
  expect([byWeekday.opens, byWeekday.groupOf(monday!)]).toEqual([false, undefined]);
});

test("with no columns each row has its figures: a table, and a chart of one series", async () => {
  const read = { meta: sales.meta, locale: "es" };
  const one = pivotOf(
    await readPivot(sales, {
      rows: "region",
      measures: { Vendido },
      order: "-Vendido",
      limit: 2,
    }),
    read,
  );
  expect(one.pivot.rows.keys).toEqual([["Sur"], ["Norte"]]);
  expect(one.pivot.columns.keys, "named by its only figure").toEqual([["Vendido"]]);
  const chart = chartFromPivot(one.pivot);
  expect(chart.series.map(({ label }) => label)).toEqual(["Vendido"]);
  expect(chart.values).toEqual([[300], [150]]);
  // Under its only column, what the two sold together: of the ones that came.
  expect(one.pivot.columnTotal?.(["Vendido"])?.values).toEqual({ Vendido: 450 });

  const several = pivotOf(
    await readPivot(
      sales,
      {
        rows: "region",
        measures: {
          Vendido,
          Costo: measure.sum("cost"),
          Margen: calculated(
            ["Vendido", "Costo"],
            (sold, cost) => (sold - cost) / sold,
            "percent",
          ),
          Parte: shareOf("Vendido"),
        },
      },
      { locale: "es" },
    ),
    read,
  );
  expect(several.pivot.columns.keys).toEqual([[]]);
  const [north] = several.pivot.rows.keys.filter(([region]) => region === "Norte");
  const cell = several.pivot.cell(north!, []);
  const said = several.pivot.measures.map(({ id, format }) =>
    format?.(cell?.values[id] ?? NaN),
  );
  expect(said).toEqual(["150", "105", "30\u00a0%", "31,3\u00a0%"]);
});
