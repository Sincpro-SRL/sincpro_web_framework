import assert from "node:assert/strict";

import type { ViewSpec } from "@sincpro/web-composer";
import {
  actionsIn,
  createViewActions,
} from "@sincpro/web-framework/domains/views/services/viewActions";
import { test } from "vitest";

const DUE = { domain: "payments", kind: "due", id: "D-10" };
const view: ViewSpec = {
  domain: "payments",
  kind: "due",
  title: () => "Dues",
  load: async () => () => null,
};
const labels = (spec: ViewSpec, ref = DUE) => spec.actions?.(ref).map((one) => one.label);

test("⌘K offers what the screen of the record offers when it is asked, and nothing once it closed", () => {
  const screens = createViewActions();
  const spec = actionsIn(view, screens);
  assert.deepEqual(labels(spec), []);

  let label = "Charge";
  const pressed: string[] = [];
  const close = screens.offer(DUE, () => [
    { id: "charge", label, onSelect: () => void pressed.push(label) },
  ]);
  assert.deepEqual(labels(spec), ["Charge"]);
  assert.deepEqual(labels(spec, { ...DUE, id: "D-11" }), [], "another record's");

  label = "Charge again";
  spec.actions?.(DUE)[0]?.run({} as never);
  assert.deepEqual(pressed, ["Charge again"], "what it offers now, not when it opened");

  close();
  assert.deepEqual(labels(spec), []);
});

test("the search lists a dock whole: sub-actions by name, whose each one is, none that is off", () => {
  const screens = createViewActions();
  screens.offer(DUE, () => [
    {
      id: "print",
      label: "Print",
      items: [
        { id: "receipt", label: "Receipt" },
        { id: "voucher", label: "Voucher", disabled: true },
      ],
    },
    { id: "block", label: "Block", group: { label: "Member" } },
    { id: "post", label: "Post", disabled: true },
  ]);
  const offered = screens.on(DUE);
  assert.deepEqual(
    offered.map(({ id, label }) => [id, label]),
    [
      ["print/receipt", "Print: Receipt"],
      ["block", "Block · Member"],
    ],
  );
});

test("a view keeps the actions of its own, before its screen's; the last screen opened answers", () => {
  const screens = createViewActions();
  const spec = actionsIn(
    { ...view, actions: () => [{ id: "audit", label: "Audit", run: () => undefined }] },
    screens,
  );
  screens.offer(DUE, () => [
    { id: "charge", label: "On the page" },
    { id: "audit", label: "Audit, in its dock too" },
  ]);
  const closePeek = screens.offer(DUE, () => [{ id: "charge", label: "In the peek" }]);
  assert.deepEqual(labels(spec), ["Audit", "In the peek"]);
  closePeek();
  assert.deepEqual(labels(spec), ["Audit", "On the page"]);
});
