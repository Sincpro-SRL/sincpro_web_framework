import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import { stagesAhead, stagesOf } from "@sincpro/web-framework";
import { test } from "vitest";

import { CAMINO, importacionMeta } from "../stories/support/importaciones";
import { shipments } from "../stories/support/imports-contract/imports/adapters/generated/entities";

const from = (...value: string[]) => ({ field: "state", operator: "in", value }) as const;

const shipment = defineMeta({
  aggregate: "Shipment",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    state: field.choice(["ordered", "packed", "shipped", "cancelled"], {
      labels: { ordered: "Pedido", packed: "Empacado", shipped: "Embarcado" },
    }),
    packages: field.integer({ requiredWhen: from("packed", "shipped") }),
    carrier: field.text({ requiredWhen: from("shipped") }),
  },
});
const WAY = ["ordered", "packed", "shipped"];

test("the stages are the model's values, in its order and its words", () => {
  assert.deepEqual(
    stagesOf(shipment, "state").map((one) => one.id),
    ["ordered", "packed", "shipped", "cancelled"],
  );
  assert.deepEqual(
    stagesOf(shipment, "state", { only: WAY }).map((one) => one.label),
    ["Pedido", "Empacado", "Embarcado"],
  );
  // One the model does not have is nowhere to stand; without a model there is nothing yet.
  assert.deepEqual(stagesOf(shipment, "state", { only: ["ordered", "lost"] }).length, 1);
  assert.deepEqual(stagesOf(null, "state"), []);
});

test("a stage keeps the value the model publishes, to be compared by the server", () => {
  const level = defineMeta({
    aggregate: "Level",
    identity: "id",
    fields: { id: field.text(), step: { ...field.integer(), choices: [1, 2] } },
  });
  assert.deepEqual(
    stagesOf(level, "step").map(({ id, value }) => [id, value]),
    [
      ["1", 1],
      ["2", 2],
    ],
  );
});

test("each stage ahead says what it asks for, a field only where it is first asked", () => {
  const ahead = stagesAhead(shipment, { id: "1", state: "ordered", packages: 4 }, "state", {
    only: WAY,
  });
  assert.deepEqual(
    ahead.map(({ id, needs, missing }) => ({ id, needs: needs.length, missing })),
    [
      { id: "packed", needs: 1, missing: [] },
      { id: "shipped", needs: 1, missing: ["carrier"] },
    ],
  );
});

test("nothing is ahead of the last stage, nor of a record off the path", () => {
  assert.deepEqual(stagesAhead(shipment, { state: "shipped" }, "state", { only: WAY }), []);
  assert.deepEqual(stagesAhead(shipment, { state: "cancelled" }, "state", { only: WAY }), []);
  assert.deepEqual(stagesAhead(shipment, {}, "state", { only: WAY }), []);
});

test("the example of story 116 asks for what sincpro_framework publishes, stage by stage", () => {
  const way = { only: CAMINO };
  const published = shipments.meta;
  // What is asked, not in which order: a contract publishes its fields by their name.
  const asSet = (names: readonly string[]) => [...names].sort();
  assert.deepEqual(
    stagesOf(importacionMeta, "state", way).map((stage) => [stage.id, stage.label]),
    stagesOf(published, "state", { ...way, locale: "es" }).map((stage) => [
      stage.id,
      stage.label,
    ]),
  );
  for (const state of [...CAMINO, "cancelled"]) {
    const asked = (meta: typeof published) =>
      stagesAhead(meta, { state }, "state", way).map((stage) => [
        stage.id,
        asSet(stage.missing),
      ]);
    assert.deepEqual(asked(importacionMeta), asked(published), state);
  }
  assert.deepEqual(
    stagesAhead(published, { state: "ordered" }, "state", way).map((stage) => stage.missing),
    [
      ["invoice", "invoice_number"],
      ["packages", "packing_list"],
      ["arrives_at", "bill_of_lading"],
      ["customs_declaration"],
      [],
    ],
  );
});

test("what nobody can fill yet is not asked ahead, and an empty list is not there", () => {
  const parcel = defineMeta({
    aggregate: "Parcel",
    identity: "id",
    fields: {
      id: field.text({ readonly: true }),
      state: field.choice(["ordered", "packed"]),
      boxes: {
        ...field.one2many("Box", { identifiedBy: "parcel_id" }),
        required_when: from("packed"),
      },
      // The model shows it only once it is there: the Command that moves it asks for it.
      sealed_by: {
        ...field.text({ requiredWhen: from("packed") }),
        visible_when: from("packed"),
      },
    },
  });
  const page = (value: number) => ({
    items: [],
    count: { value, exact: true },
    cursor: null,
  });
  const needs = (boxes: unknown) =>
    stagesAhead(parcel, { id: "1", state: "ordered", boxes }, "state")[0]?.needs;
  assert.deepEqual(needs(page(0)), [{ name: "boxes", done: false }]);
  assert.deepEqual(needs(page(3)), [{ name: "boxes", done: true }]);
});
