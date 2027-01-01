import assert from "node:assert/strict";

import { choiceTagOf, presented } from "@sincpro/web-framework";
import { test } from "vitest";

import { restEntity } from "../../../../stories/support/entidad";
import { type Pago, pagoMeta } from "../../../../stories/support/pagos";

const tones = { estado: { EN_REVISION: "warn", VALIDADO: "good" } } as const;

test("a choice's tag reads the entity's own model: the entity is named once", () => {
  // A generated entity carries its model.
  const conModelo = Object.assign(restEntity<Pago>("pagos:pago", { list: "/pagos" }), {
    meta: pagoMeta,
  });
  const pagos = presented(conModelo, { tones });
  assert.deepEqual(choiceTagOf(pagos, "estado", "VALIDADO", "es"), {
    label: choiceTagOf(pagos, pagoMeta, "estado", "VALIDADO", "es").label,
    tone: "good",
  });
  assert.notEqual(choiceTagOf(pagos, "estado", "VALIDADO", "es").label, "VALIDADO");
});

test("a model given still wins; without any, the value is its own word", () => {
  const sinModelo = presented(restEntity<Pago>("pagos:pago", { list: "/pagos" }), { tones });
  assert.deepEqual(choiceTagOf(sinModelo, "estado", "EN_REVISION"), {
    label: "EN_REVISION",
    tone: "warn",
  });
  assert.notEqual(
    choiceTagOf(sinModelo, pagoMeta, "estado", "EN_REVISION", "es").label,
    "EN_REVISION",
  );
});
