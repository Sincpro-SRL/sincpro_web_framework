import assert from "node:assert/strict";

import {
  defineMeta,
  entity,
  field,
  memoryTransport,
  operation,
  restOperations,
} from "@sincpro/client-framework";
import { GlobalContext, useRecord } from "@sincpro/web-framework";
import { formOf, needsToReach, readRecordOnServer } from "@sincpro/web-framework/core";
import { renderToString } from "react-dom/server";

const invoiceMeta = defineMeta({
  aggregate: "Invoice",
  identity: "number",
  display: "number",
  fields: {
    number: field.text({ label: "Number", readonly: true }),
    customer: field.text({ label: "Customer" }),
    due: field.date({ label: "Due" }),
  },
});
const route = (path: string) => ({ method: "GET", path });
const invoices = entity("sales:invoice", {
  model: "Invoice",
  search: operation({
    identity: "sales.list_invoices",
    role: "search",
    query: true,
    entities: ["Invoice"],
    targets: {},
    rest: route("/invoices"),
  }),
  get: operation({
    identity: "sales.get_invoice",
    role: "get",
    query: true,
    entities: ["Invoice"],
    targets: { Invoice: "id" },
    rest: route("/invoices/{id}"),
  }),
});

const operations = restOperations(
  memoryTransport({
    "/invoices": {
      meta: invoiceMeta,
      rows: [{ number: "F-7", customer: "Globex", due: "2026-03-12" }],
    },
  }),
);

assert.deepEqual(formOf(invoiceMeta).fields, ["customer", "due"], "the number is its name");

const initial = await readRecordOnServer(operations, invoices, "F-7", { meta: invoiceMeta });
assert.equal(initial?.record?.customer, "Globex");

function InvoicePage() {
  const invoice = useRecord(invoices, "F-7", { initial });
  return (
    <h1>{invoice.status === "ready" ? String(invoice.record.customer) : invoice.status}</h1>
  );
}

const html = renderToString(
  <GlobalContext operations={operations} language="en" timeZone="America/La_Paz">
    <InvoicePage />
  </GlobalContext>,
);
assert.equal(html, "<h1>Globex</h1>", "ready from the server's read: no skeleton");

const isDelivered = { field: "state", operator: "=", value: "delivered" } as const;
const saleMeta = defineMeta({
  aggregate: "Sale",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    state: field.text({ required: true }),
    delivery_date: field.date({ requiredWhen: isDelivered, readonlyWhen: isDelivered }),
    received_by: field.text({ requiredWhen: isDelivered }),
  },
});
const sale = { id: "S-1", state: "sent", delivery_date: "2026-11-02" };
assert.deepEqual(needsToReach(saleMeta, sale, { state: "delivered" }), [
  { name: "delivery_date", done: true },
  { name: "received_by", done: false },
]);
