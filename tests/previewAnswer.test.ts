import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import { withoutMadeUpIds } from "@sincpro/web-framework/core/previewAnswer";
import { test } from "vitest";

const saleMeta = defineMeta({
  aggregate: "Sale",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    note: field.text(),
    lines: field.one2many("SaleLine", {
      identifiedBy: "sale_id",
      definition: defineMeta({
        aggregate: "SaleLine",
        identity: "id",
        fields: {
          id: field.text({ readonly: true }),
          quantity: field.integer(),
          amount: field.number({ exact: true, readonly: true }),
        },
      }),
    }),
  },
});
const stored = { id: "L-1", quantity: 2 };
const added = { quantity: 0 };
const atLeastOne = (line: string | number) => ({
  message: "One at least.",
  field: "lines",
  path: ["lines", line, "quantity"],
});

test("a line sent without an id is named by its position, whatever is said of it", () => {
  const answer = withoutMadeUpIds(
    saleMeta,
    { lines: [added, stored, added] },
    {
      values: {
        note: "",
        lines: [
          { id: "made-up-1", quantity: 0, amount: "0.00" },
          { id: "L-1", quantity: 2, amount: "9.00" },
          { id: "made-up-2", quantity: 0, amount: "0.00" },
        ],
      },
      states: {
        note: { required: true },
        lines: {
          visible: true,
          items: {
            "made-up-1": { amount: { readonly: true } },
            "L-1": { amount: { readonly: false } },
            "made-up-2": { amount: { visible: false } },
          },
        },
      },
      warnings: [
        atLeastOne("made-up-2"),
        atLeastOne("L-1"),
        { message: "Long.", field: "note" },
      ],
    },
  );
  assert.deepEqual(answer, {
    values: {
      note: "",
      lines: [
        { quantity: 0, amount: "0.00" },
        { id: "L-1", quantity: 2, amount: "9.00" },
        { quantity: 0, amount: "0.00" },
      ],
    },
    states: {
      note: { required: true },
      lines: {
        visible: true,
        items: {
          0: { amount: { readonly: true } },
          "L-1": { amount: { readonly: false } },
          2: { amount: { visible: false } },
        },
      },
    },
    warnings: [atLeastOne(2), atLeastOne("L-1"), { message: "Long.", field: "note" }],
  });
});

test("with nothing computed of them, their states say which line each one is", () => {
  const answer = withoutMadeUpIds(
    saleMeta,
    { lines: [stored, added] },
    {
      values: {},
      states: { lines: { items: { "L-1": {}, "made-up": { amount: { visible: false } } } } },
      warnings: [atLeastOne("made-up")],
    },
  );
  assert.deepEqual(answer.states?.["lines"]?.items, {
    1: { amount: { visible: false } },
    "L-1": {},
  });
  assert.deepEqual(answer.warnings, [atLeastOne(1)]);
});

test("a server that names a new line by its position is read as it is", () => {
  const answer = {
    values: { lines: [{ quantity: 0, amount: "0.00" }] },
    states: { lines: { items: { 0: { amount: { readonly: true } } } } },
    warnings: [atLeastOne(0)],
  };
  assert.deepEqual(withoutMadeUpIds(saleMeta, { lines: [added] }, answer), answer);
});
