import assert from "node:assert/strict";

import {
  BoundedContext,
  defineMeta,
  entity,
  field,
  memoryTransport,
  operation,
  Query,
  readPage,
  restOperations,
  servicesWith,
} from "@sincpro/client-framework";
import { cachedOperations, queryKeyOf } from "@sincpro/web-framework/core";

const invoiceMeta = defineMeta({
  aggregate: "Invoice",
  identity: "number",
  fields: { number: field.text({ label: "Number" }) },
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

let requests = 0;
const operations = cachedOperations(
  restOperations(
    memoryTransport(
      { "/invoices": { meta: invoiceMeta, rows: [{ number: "F-1" }] } },
      { observe: () => void (requests += 1) },
    ),
  ),
);

await readPage(operations, invoices, {});
await readPage(operations, invoices, {});
assert.equal(requests, 1, "the same question: from memory");

operations.changed({
  operation: "sales.post_invoice",
  entities: ["Invoice"],
  keys: { Invoice: ["F-1"] },
});
await readPage(operations, invoices, {});
assert.equal(requests, 2, "a write named the invoices: asked again");

class QueryBalance extends Query<number> {
  constructor(readonly customer_id: string) {
    super();
  }
}
const { Feature } = servicesWith<Record<never, never>>();
const billing = new BoundedContext("billing");
billing.feature(QueryBalance)(
  class ReadBalance extends Feature<QueryBalance, number> {
    async execute() {
      return 120;
    }
  },
);
assert.equal(
  queryKeyOf(billing, new QueryBalance("C-4")),
  'billing|billing.QueryBalance|{"customer_id":"C-4"}',
);
