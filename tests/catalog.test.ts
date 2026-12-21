import assert from "node:assert/strict";

import {
  amountOf,
  boxOf,
  categoriesOf,
  categoryOf,
  dateOf,
  pointOf,
  sameValue,
} from "@sincpro/web-framework";
import { test } from "vitest";

import { facturaMeta } from "../stories/support/ventas";

test("a date is a local day: the 1st does not fall on the day before", () => {
  const day = dateOf("2026-03-01");
  assert.ok(day);
  assert.equal(day.getFullYear(), 2026);
  assert.equal(day.getMonth(), 2);
  assert.equal(day.getDate(), 1);
});

test("an amount is the number behind the text, including money", () => {
  assert.equal(amountOf("1150.50"), 1150.5);
  assert.equal(amountOf({ amount: "19.9", currency: "BOB" }), 19.9);
  assert.equal(amountOf(""), null);
});

test("two records hold the same datum by the raw value, not the formatted text", () => {
  assert.equal(sameValue("1150.50", "1150.5"), false);
  assert.equal(sameValue(["a"], ["a"]), true);
  assert.equal(sameValue(null, null), true);
});

test("a choice's lanes keep the model's order and its words", () => {
  assert.deepEqual(categoriesOf(facturaMeta, "state", "es"), [
    { id: "draft", label: "Borrador" },
    { id: "posted", label: "Publicada" },
    { id: "paid", label: "Pagada" },
    { id: "cancelled", label: "Anulada" },
  ]);
  assert.equal(categoriesOf(facturaMeta, "number", "es"), undefined);
  assert.equal(categoryOf(facturaMeta, { state: "paid" }, "state"), "paid");
});

test("a record without both coordinates is unplaced; a box defaults its size", () => {
  assert.deepEqual(pointOf(null, { lat: "-17.78", lng: -63.18 }, "lat", "lng"), {
    lat: -17.78,
    lng: -63.18,
  });
  assert.equal(pointOf(null, { lat: -17.78 }, "lat", "lng"), null);
  assert.deepEqual(boxOf(null, { x: 12, y: 8 }, "x", "y"), { x: 12, y: 8, w: 10, h: 10 });
  assert.equal(boxOf(null, { x: 12 }, "x", "y"), null);
});
