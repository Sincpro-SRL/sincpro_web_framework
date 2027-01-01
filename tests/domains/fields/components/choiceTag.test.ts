import assert from "node:assert/strict";

import { defineCollection } from "@sincpro/client-framework";
import { choiceTagOf, presented } from "@sincpro/web-framework";
import { test } from "vitest";

import { restEntity } from "../../../../stories/support/entidad";
import { type Pago, pagoMeta } from "../../../../stories/support/pagos";

const tones = { estado: { EN_REVISION: "warn", VALIDADO: "good" } } as const;

test("a choice's tag reads the structure it is a value of: its word, in the tone its look gives it", () => {
  const validado = { label: "Validado", tone: "good" };
  // Of an entity, of one of its two sides, or of rows nobody named.
  const pagos = presented(
    { ...restEntity<Pago>("pagos:pago", { list: "/pagos" }), meta: pagoMeta },
    { tones },
  );
  assert.deepEqual(choiceTagOf(pagos, "estado", "VALIDADO", "es"), validado);
  const filas = presented(defineCollection({ meta: pagoMeta, rows: [] }), { tones });
  assert.deepEqual(choiceTagOf(filas, "estado", "VALIDADO", "es"), validado);
  assert.deepEqual(
    choiceTagOf({ meta: pagoMeta, look: { tones } }, "estado", "VALIDADO", "es"),
    validado,
  );
});

test("without a structure the value is its own word, and its tone is still said", () => {
  const sinModelo = presented(restEntity<Pago>("pagos:pago", { list: "/pagos" }), { tones });
  assert.deepEqual(choiceTagOf(sinModelo, "estado", "EN_REVISION"), {
    label: "EN_REVISION",
    tone: "warn",
  });
});
