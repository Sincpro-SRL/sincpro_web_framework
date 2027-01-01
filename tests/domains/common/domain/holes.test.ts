import assert from "node:assert/strict";

import { actionsOf, filled } from "@sincpro/web-framework";
import { test } from "vitest";

test("a list given as data drops its holes, as React's children do", () => {
  const can = (what: string) => what === "ventas";
  assert.deepEqual(
    filled([can("ventas") && "a", can("contabilidad") && "b", null, undefined, 0, ""]),
    ["a", 0, ""],
  );
});

test("a screen's actions with holes are still data for the dock", () => {
  const avisar = { id: "avisar", label: "Avisar", onSelect: () => {} };
  const { dock, drawn } = actionsOf([false, avisar, null]);
  assert.deepEqual(dock, [avisar]);
  assert.equal(drawn, null);
});
