import assert from "node:assert/strict";

import {
  defineMeta,
  entity,
  field,
  memoryTransport,
  operation,
  restOperations,
} from "@sincpro/client-framework";
import { defineList, GlobalContext, readListing, useListing } from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

const invoiceMeta = defineMeta({
  aggregate: "Invoice",
  identity: "number",
  display: "number",
  fields: {
    number: field.text({ label: "Number", readonly: true }),
    customer: field.text({ label: "Customer" }),
    state: field.choice(["draft", "paid"], { label: "State" }),
  },
});
const invoices = entity("sales:invoice", {
  model: "Invoice",
  search: operation({
    identity: "sales.list_invoices",
    role: "search",
    query: true,
    entities: ["Invoice"],
    targets: {},
    rest: { method: "GET", path: "/invoices" },
  }),
});

const asked: string[] = [];
const operations = restOperations(
  memoryTransport(
    {
      "/invoices": {
        meta: invoiceMeta,
        rows: [
          { number: "F-1", customer: "Globex", state: "paid" },
          { number: "F-2", customer: "Initech", state: "draft" },
          { number: "F-3", customer: "Umbrella", state: "paid" },
        ],
      },
    },
    { observe: (route) => void asked.push(route) },
  ),
);

const paid = defineList(invoices, {
  id: "paid",
  title: "Paid",
  scope: { selection: { field: "state", operator: "=", value: "paid" } },
});

const page = await readListing(operations, paid, {}, { meta: invoiceMeta });
assert.deepEqual(
  page.rows.map((row) => row.number),
  ["F-1", "F-3"],
);

function PaidInvoices() {
  const listing = useListing(paid, { page });
  return (
    <ul>
      {listing.rows.map((row) => (
        <li key={String(row.number)}>{String(row.customer)}</li>
      ))}
    </ul>
  );
}

const html = renderToString(
  <GlobalContext operations={operations} language="en">
    <PaidInvoices />
  </GlobalContext>,
);
assert.ok(html.includes("Globex") && html.includes("Umbrella") && !html.includes("Initech"));
assert.equal(asked.length, 1, "only the loader's read: rendering asked nothing");
