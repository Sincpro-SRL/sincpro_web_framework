import assert from "node:assert/strict";

import { memoryTransport } from "@sincpro/client-framework";
import {
  detailOf,
  fieldTotalOf,
  figuresOf,
  measuresOf,
  sumsOf,
} from "@sincpro/client-framework/collections";
import { type AnyRecord, type Bucket, measure } from "@sincpro/criteria";
import { aggregateOf } from "@sincpro/web-framework/domains/collections/components/columns";
import { test } from "vitest";

import { cuotaMeta, pagoMeta } from "../../../../stories/support/pagos";
import {
  clienteMeta,
  facturaMeta,
  FACTURAS,
  VENTAS,
} from "../../../../stories/support/ventas";

test("what adds up by default is the figure a record computes, not what a person types", () => {
  // `amount_total` is a read-only exact amount; `discount` (a %) is typed: never summed.
  assert.deepEqual(sumsOf(facturaMeta), ["amount_total"]);
  assert.deepEqual(sumsOf(clienteMeta), [], "a credit limit is typed, not computed");
  assert.deepEqual(sumsOf(null), []);
});

test("the server adds each group up over every row of it, not the page", async () => {
  const transport = memoryTransport(VENTAS);
  const page = await transport.list<Bucket<AnyRecord>>("/facturas", {
    grouping: { group_by: [{ field: "state" }], measures: measuresOf(["amount_total"]) },
    pagination: { limit: 1 },
  } as never);
  const paid = page.rows.find((bucket) => bucket.value === "paid");
  const expected = FACTURAS.filter((one) => one.state === "paid").reduce(
    (sum, one) => sum + Number(one.amount_total),
    0,
  );
  assert.equal(Number(paid?.measures?.["amount_total"]), expected);
});

test("a group's measures read in the model's words and the value's format", () => {
  const total = figuresOf(measuresOf(["amount_total"], facturaMeta), facturaMeta, "es");
  assert.equal(detailOf(total, { amount_total: "1611.00" }), "Total 1611,00");
  assert.equal(detailOf(total, undefined), undefined);
  assert.equal(detailOf(total, { amount_total: null }), undefined);
  // One of one's own is called what it was asked, in the format of its field
  const average = { "Ticket promedio": measure.avg("amount_total") };
  assert.equal(
    detailOf(figuresOf(average, facturaMeta, "es"), { "Ticket promedio": "537.00" }),
    "Ticket promedio 537,00",
  );
});

test("what the model says adds up comes first — the figure, and its function", () => {
  // `monto` is typed and published with `total: "sum"`: the model's word wins the heuristic.
  assert.deepEqual(sumsOf(pagoMeta), ["monto"]);
  assert.equal(fieldTotalOf(cuotaMeta, "monto"), "sum");
  assert.equal(fieldTotalOf(cuotaMeta, "periodo"), undefined);
  // A list's foot draws it with web-ui's names; a group asks the server with the same function.
  const average = { ...cuotaMeta, fields: { ...cuotaMeta.fields } };
  average.fields["monto"] = { ...cuotaMeta.fields["monto"]!, total: "avg" };
  assert.equal(aggregateOf(average, "monto"), "mean");
  assert.deepEqual(measuresOf(["monto"], average), {
    monto: { function: "avg", field: "monto" },
  });
  assert.deepEqual(measuresOf(["monto"]), { monto: { function: "sum", field: "monto" } });
  // No list of functions means the field did not say: a sum is still asked.
  const silent = { ...facturaMeta, fields: { ...facturaMeta.fields } };
  assert.equal(silent.fields["amount_total"]?.aggregates, undefined);
  assert.deepEqual(measuresOf(["amount_total"], silent), {
    amount_total: { function: "sum", field: "amount_total" },
  });
  // An empty list — a Money — takes no fold. One that names others omits the one asked.
  const money = { ...facturaMeta, fields: { ...facturaMeta.fields } };
  money.fields["amount_total"] = { ...facturaMeta.fields["amount_total"]!, aggregates: [] };
  assert.deepEqual(measuresOf(["amount_total"], money), {});
  const counted = { ...facturaMeta, fields: { ...facturaMeta.fields } };
  counted.fields["amount_total"] = {
    ...facturaMeta.fields["amount_total"]!,
    aggregates: ["count"],
  };
  assert.deepEqual(measuresOf(["amount_total"], counted), {});
  counted.fields["amount_total"] = {
    ...counted.fields["amount_total"]!,
    aggregates: ["sum", "avg"],
  };
  assert.deepEqual(measuresOf(["amount_total"], counted), {
    amount_total: { function: "sum", field: "amount_total" },
  });
});
