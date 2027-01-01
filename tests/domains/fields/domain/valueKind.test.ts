import assert from "node:assert/strict";

import { valueKindOf } from "@sincpro/web-framework";
import { test } from "vitest";

test("the kind of a value: its choices first, its widget next, its type last", () => {
  const choices = [{ value: "paid", label: "Paid" }];
  assert.equal(valueKindOf({ type: "text", choices, widget: "textarea" }), "choice");
  assert.equal(valueKindOf({ type: "text[]", choices }), "choices");
  assert.equal(valueKindOf({ type: "number", widget: "money" }), "money");
  assert.equal(valueKindOf({ type: "text", widget: "textarea" }), "textarea");
  assert.deepEqual(
    ["text[]", "integer", "number", "boolean", "date", "datetime", "uuid"].map((type) =>
      valueKindOf({ type }),
    ),
    ["words", "number", "number", "boolean", "date", "datetime", "text"],
  );
});
