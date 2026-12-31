import assert from "node:assert/strict";

import { entity, operation } from "@sincpro/client-framework";
import { createTestApi } from "@sincpro/web-composer";
import { openIn, RECORD_SIZE, targetsFor } from "@sincpro/web-framework";

const listOf = (model: string) =>
  operation({
    identity: `sales.list_${model.toLowerCase()}`,
    role: "search",
    query: true,
    entities: [model],
    targets: {},
  });
const invoices = entity("sales:invoice", { model: "Invoice", search: listOf("Invoice") });
const customers = entity("sales:customer", { model: "Customer", search: listOf("Customer") });

const fromInvoice = createTestApi(invoices.ref("F-4"));
openIn(fromInvoice.api, customers.ref("C-4"));
assert.deepEqual(fromInvoice.callsTo("open")[0]?.args, [
  customers.ref("C-4"),
  { to: "modal", size: RECORD_SIZE },
]);

assert.deepEqual(targetsFor({ over: null }), ["modal", "peek", "side", "page", "window"]);
assert.deepEqual(targetsFor({ over: invoices.ref("F-4") }), [
  "side",
  "peek",
  "page",
  "window",
]);
