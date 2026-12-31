import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import { summaryOf, textOf } from "@sincpro/web-framework/core";

const invoiceMeta = defineMeta({
  aggregate: "Invoice",
  identity: "number",
  display: "number",
  fields: {
    number: field.text({ label: { default: "Number", es: "Número" }, readonly: true }),
    state: field.choice(["draft", "paid"], {
      label: "State",
      labels: {
        draft: { default: "Draft", es: "Borrador" },
        paid: { default: "Paid", es: "Pagada" },
      },
    }),
    total: field.number({ label: "Total", exact: true }),
    due: field.date({ label: "Due" }),
  },
});

const invoice = { number: "F-1", state: "paid", total: "1150.50", due: "2026-03-12" };

assert.equal(textOf(invoiceMeta, "state", invoice.state, "es"), "Pagada");
assert.equal(textOf(invoiceMeta, "state", invoice.state, "en"), "Paid");
assert.equal(textOf(invoiceMeta, "due", invoice.due, "es"), "12/03/2026");
assert.equal(textOf(invoiceMeta, "total", invoice.total, "es"), "1150,50");
assert.equal(
  textOf(invoiceMeta, "state", null, "es"),
  null,
  "nothing to read: the caller draws empty",
);

const summary = summaryOf(invoiceMeta, invoice, { locale: "es" });
assert.equal(summary.name, "F-1");
assert.equal(summary.state, "Pagada");
assert.equal(summary.image, null, "no picture: none is drawn");
