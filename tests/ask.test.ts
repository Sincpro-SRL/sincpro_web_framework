import assert from "node:assert/strict";

import { askFormOf, unansweredOf } from "@sincpro/web-framework";
import { test } from "vitest";

import { cuentaMeta } from "../stories/support/colegio";

const cuenta = { id: "C-01", nombre: "Lucía Choque", areas: ["CONTROL_PAGOS"] };

test("an asked field reads as the record's field of that name, filled from the record", () => {
  const form = askFormOf(["areas"], { meta: cuentaMeta, locale: "es", record: cuenta });
  assert.deepEqual(
    form.fields.map((one) => [one.name, one.label, one.labelled]),
    [["areas", "Áreas", true]],
  );
  assert.deepEqual(form.initial, { areas: ["CONTROL_PAGOS"] });
});

test("the record's key is never asked: the action already knows whose record it is", () => {
  const form = askFormOf(["id", "nombre"], { meta: cuentaMeta, record: cuenta });
  assert.deepEqual(
    form.fields.map((one) => one.name),
    ["nombre"],
  );
});

test("a field the entity does not have is the action's own, drawn by its label", () => {
  const form = askFormOf([{ name: "motivo", label: "Motivo", widget: "textarea" }], {
    meta: cuentaMeta,
    record: cuenta,
  });
  assert.deepEqual(
    form.fields.map((one) => [one.name, one.label, one.labelled]),
    [["motivo", "Motivo", false]],
  );
  assert.deepEqual(form.initial, {});
});

test("a required answer is the action's word, else the model's fixed required", () => {
  const form = askFormOf(
    [{ name: "motivo", label: "Motivo", widget: "textarea", required: true }, "nombre"],
    { meta: cuentaMeta, record: cuenta },
  );
  assert.deepEqual(
    form.fields.map((one) => [one.name, one.required]),
    [
      ["motivo", true],
      ["nombre", cuentaMeta.fields["nombre"]?.required === true],
    ],
  );
});

test("what keeps an action from running: the required answers still empty, by their label", () => {
  const form = askFormOf(
    [
      { name: "motivo", label: "Motivo", required: true },
      { name: "nota", label: "Nota" },
      { name: "areas", required: true },
    ],
    { meta: cuentaMeta, locale: "es" },
  );
  assert.deepEqual(unansweredOf(form, { motivo: "", nota: "", areas: [] }), [
    "Motivo",
    "Áreas",
  ]);
  assert.deepEqual(unansweredOf(form, { motivo: "Duplicado", areas: ["TIENDA"] }), []);
});
