import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import { stagesAhead, stagesOf } from "@sincpro/web-framework/core";

const from = (...value: string[]) => ({ field: "state", operator: "in", value }) as const;
const shipmentMeta = defineMeta({
  aggregate: "Shipment",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    state: field.choice(["invoiced", "packed", "shipped", "cancelled"], {
      labels: { invoiced: "Invoice", packed: "Packing list", shipped: "Shipped" },
    }),
    packages: field.integer({ requiredWhen: from("packed", "shipped") }),
    packing_list: field.text({ requiredWhen: from("packed", "shipped") }),
    bill_of_lading: field.text({ requiredWhen: from("shipped") }),
  },
});
const way = { exits: ["cancelled"] };

assert.deepEqual(
  stagesOf(shipmentMeta, "state", way).map((stage) => stage.label),
  ["Invoice", "Packing list", "Shipped"],
);

const shipment = { id: "IMP-1", state: "invoiced", packages: 12 };
const [next, later] = stagesAhead(shipmentMeta, shipment, "state", way);
assert.equal(next?.label, "Packing list");
assert.deepEqual(next?.missing, ["packing_list"]);
assert.deepEqual(later?.missing, ["bill_of_lading"]);

// Off the path there is nothing ahead: a cancelled one goes nowhere.
assert.deepEqual(
  stagesAhead(shipmentMeta, { ...shipment, state: "cancelled" }, "state", way),
  [],
);
