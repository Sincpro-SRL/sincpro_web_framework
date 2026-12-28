import assert from "node:assert/strict";

import { actionsOf, type DockedAction } from "@sincpro/web-framework";
import { dockedOf } from "@sincpro/web-framework/web/entity/dock";
import { createElement } from "react";
import { test } from "vitest";

test("a screen's actions as data go to the dock; drawn by hand, where they are put", () => {
  const exportar = { id: "export", label: "Exportar", onSelect: () => {} };
  const asData = { dock: [exportar], dialogs: [], drawn: null };
  assert.deepEqual(actionsOf([exportar]), asData);
  // A hole — `can(X) && { … }` — is no action.
  assert.deepEqual(actionsOf([false, exportar, undefined]), asData);
  // Nothing given is no actions, not a node.
  const nothing = { dock: [], dialogs: [], drawn: null };
  assert.deepEqual(actionsOf(undefined), nothing);
  assert.deepEqual(actionsOf(false), nothing);
  assert.deepEqual(actionsOf([]), nothing);
  // A node — one, or a list of them — is drawn by hand.
  const boton = createElement("button", null, "Importar");
  assert.deepEqual(actionsOf(boton), { dock: [], dialogs: [], drawn: boton });
  assert.deepEqual(actionsOf([boton]), { dock: [], dialogs: [], drawn: [boton] });
  assert.deepEqual(actionsOf("Importar"), { dock: [], dialogs: [], drawn: "Importar" });
});

test("an action that brings its window goes to the dock, and its window to the screen", () => {
  const exportar = { id: "export", label: "Exportar", onSelect: () => {} };
  const ventana = createElement("p", null, "¿Qué se importa?");
  const importar: DockedAction = {
    action: { id: "import", label: "Importar", onSelect: () => {} },
    dialog: ventana,
  };
  const { dock, dialogs, drawn } = actionsOf([exportar, importar]);
  assert.deepEqual(dock, [exportar, importar.action]);
  // Keyed by its action: another one that comes before it does not start its window over.
  assert.deepEqual(
    dialogs.map((one) => one.key),
    ["import"],
  );
  assert.equal(drawn, null);
});

test("an action's gesture as a dock's action: its look as given, off while it runs", () => {
  const gesture = { start: () => {}, busy: false, dialog: null };
  // What the screen left out is not written; its id is its label unless it says one.
  const { action } = dockedOf(gesture, "Aprobar", { primary: true, icon: undefined });
  assert.deepEqual(Object.keys(action).sort(), [
    "disabled",
    "id",
    "label",
    "onSelect",
    "primary",
  ]);
  assert.equal(action.id, "Aprobar");
  assert.equal(action.onSelect, gesture.start);
  assert.equal(dockedOf(gesture, "Eliminar", { id: "delete" }).action.id, "delete");
  // Running, it is not offered again; the screen may turn it off too.
  assert.equal(dockedOf({ ...gesture, busy: true }, "Aprobar", {}).action.disabled, true);
  assert.equal(dockedOf(gesture, "Aprobar", {}, true).action.disabled, true);
});
