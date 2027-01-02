import assert from "node:assert/strict";

import type { AnyRecord, Bucket } from "@sincpro/criteria";
import {
  figuresOf,
  installFrameworkCopy,
  measuresOf,
  pivotOf,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework";
import { axisLabels, chartFromPivot, installCopy, SPANISH_COPY } from "@sincpro/web-ui";
import { test } from "vitest";

import { facturaMeta } from "../../../../stories/support/ventas";

installFrameworkCopy(SPANISH_FRAMEWORK_COPY);
installCopy(SPANISH_COPY);
/** The total of an invoice, added up as its structure says. */
const TOTAL = figuresOf(measuresOf(["amount_total"], facturaMeta), facturaMeta, "es");

/** A bucket as the server counts it: a month cut by its grain is the period, «2026-09». */
function bucket(
  field: string,
  value: unknown,
  count: number,
  groups: Bucket<AnyRecord>[] = [],
): Bucket<AnyRecord> {
  return {
    field,
    value,
    count,
    measures: { amount_total: String(count * 10) },
    groups,
  } as never;
}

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

const pivot = pivotOf({
  crossed,
  byColumn,
  rows: { field: "invoice_date", grain: "month" },
  columns: { field: "state" },
  figures: TOTAL,
  meta: facturaMeta,
  locale: "es",
});

test("a level cut by a grain is keyed by its period, and web-ui reads it as a month", () => {
  // The period, never the field's value read as an instant («31/08/2026 20:00» in La Paz).
  assert.deepEqual(pivot.rows.keys, [["2026-09"], ["2026-11"], [""]]);
  assert.deepEqual(
    pivot.rows.keys.map((key) => axisLabels(pivot.rows, key).join("")),
    ["Septiembre de 2026", "Noviembre de 2026", "sin fecha"],
  );
  // A level without a grain still reads as its value says it.
  assert.deepEqual(pivot.columns.keys, [["Pagada"], ["Borrador"]]);
  assert.equal(pivot.cell(["2026-09"], ["Pagada"])?.count, 2);
  assert.equal(pivot.rowTotal?.([""])?.count, 2);
});

test("a chart over a pivot by month fills the months nothing fell in, the undated last", () => {
  const chart = chartFromPivot(pivot);
  assert.deepEqual(
    chart.categories.map((one) => one.label),
    ["Septiembre de 2026", "Octubre de 2026", "Noviembre de 2026", "sin fecha"],
  );
  // October is a month with nothing, not a missing one.
  assert.deepEqual(chart.categories[1]?.key, ["2026-10"]);
});

test("a measure reads short under a chart's tick, and says whether it adds up", () => {
  const [total] = pivot.measures;
  // «Total» is a number the model sums (`measuresOf`'s default): to the million, and additive.
  // (`Intl` puts a no-break space before the unit: `\s`.)
  assert.match(total?.formatShort?.(1204933) ?? "", /^1,2\sM$/);
  assert.equal(total?.additive, true);
  // An average is not a sum: a chart must not add two of them into «otros».
  const averaged = {
    ...facturaMeta,
    fields: {
      ...facturaMeta.fields,
      amount_total: { ...facturaMeta.fields["amount_total"]!, total: "avg" },
    },
  };
  const [average] = pivotOf({
    crossed,
    byColumn,
    rows: { field: "invoice_date", grain: "month" },
    columns: { field: "state" },
    figures: figuresOf(
      measuresOf(["amount_total"], averaged as never),
      averaged as never,
      "es",
    ),
    meta: averaged as never,
    locale: "es",
  }).measures;
  assert.equal(average?.additive, false);
});

test("a relation's groups are named by what the server sent, and a hidden one is not its id", () => {
  const named = pivotOf({
    crossed: [{ ...bucket("customer", "c1", 2), display: "Globex Bolivia" }],
    byColumn: [bucket("state", "paid", 2)],
    rows: { field: "customer" },
    columns: { field: "state" },
    figures: TOTAL,
    meta: facturaMeta,
    locale: "es",
  });
  assert.deepEqual(named.rows.keys, [["Globex Bolivia"]]);
  const hidden = pivotOf({
    crossed: [{ ...bucket("customer", "c1", 2), display: null }],
    byColumn: [bucket("state", "paid", 2)],
    rows: { field: "customer" },
    columns: { field: "state" },
    figures: TOTAL,
    meta: facturaMeta,
    locale: "es",
  });
  assert.deepEqual(hidden.rows.keys, [["Sin acceso"]]);
  // A month stays the period even if a display came with it.
  assert.deepEqual(pivot.rows.keys, [["2026-09"], ["2026-11"], [""]]);
});

test("two groups that read the same are two rows, each with its own figures", () => {
  // Two customers of one name, and two more the caller may not read.
  const customers = [
    { ...bucket("customer", "c1", 3, [bucket("state", "paid", 3)]), display: "Juan Pérez" },
    { ...bucket("customer", "c2", 5, [bucket("state", "paid", 5)]), display: "Juan Pérez" },
    { ...bucket("customer", "c3", 1, [bucket("state", "draft", 1)]), display: null },
    { ...bucket("customer", "c4", 2, [bucket("state", "paid", 2)]), display: null },
  ];
  const byCustomer = pivotOf({
    crossed: customers,
    byColumn,
    rows: { field: "customer" },
    columns: { field: "state" },
    figures: TOTAL,
    meta: facturaMeta,
    locale: "es",
  });
  const { keys } = byCustomer.rows;
  assert.deepEqual(
    keys.map((key) => byCustomer.rowTotal?.(key)?.count),
    [3, 5, 1, 2],
  );
  assert.deepEqual(
    keys.map((key) => byCustomer.cell(key, ["Pagada"])?.count),
    [3, 5, undefined, 2],
  );
  assert.deepEqual(keys.slice(0, 2), [["Juan Pérez"], ["Juan Pérez (2)"]]);

  // The same down the columns, whichever question brings each group.
  const acrossCustomers = pivotOf({
    crossed: [bucket("state", "paid", 10, [customers[1]!, customers[0]!])],
    byColumn: customers,
    rows: { field: "state" },
    columns: { field: "customer" },
    figures: TOTAL,
    meta: facturaMeta,
    locale: "es",
  });
  assert.deepEqual(
    acrossCustomers.columns.keys.map((key) => [
      acrossCustomers.cell(["Pagada"], key)?.count,
      acrossCustomers.columnTotal?.(key)?.count,
    ]),
    [
      [3, 3],
      [5, 5],
      [undefined, 1],
      [undefined, 2],
    ],
  );
});
