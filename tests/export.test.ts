import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import {
  csvOf,
  decimalOf,
  exportColumnsOf,
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework";
import { test } from "vitest";

installFrameworkCopy(SPANISH_FRAMEWORK_COPY);

/** In front of every export: a spreadsheet reads it as UTF-8. */
const BOM = String.fromCharCode(0xfeff);

const factura = defineMeta({
  aggregate: "Factura",
  identity: "number",
  fields: {
    number: field.text({ label: "Número" }),
    cliente: field.text({ label: "Cliente" }),
    total: field.number({ label: "Total" }),
    pagada: field.boolean({ label: "Pagada" }),
  },
});

const LINEAS = [
  JSON.stringify({ number: "F-1", cliente: "Globex Bolivia", total: 1150.5, pagada: true }),
  "",
  JSON.stringify({ number: "F-2", cliente: 'La "Casa"; S.R.L.', total: 20, pagada: false }),
];

test("an export reads as a spreadsheet of the region: the model's words, «;» and a decimal comma", () => {
  const csv = csvOf(LINEAS, exportColumnsOf(factura, "es"), "es-BO");
  assert.equal(
    csv,
    `${BOM}Número;Cliente;Total;Pagada\n` +
      "F-1;Globex Bolivia;1150,5;sí\n" +
      // A cell with the separator or a quote is quoted, its quotes doubled.
      'F-2;"La ""Casa""; S.R.L.";20;no\n',
  );
});

test("where the region writes a decimal point, cells are separated by commas", () => {
  assert.equal(decimalOf("en-US"), ".");
  assert.equal(decimalOf("es-BO"), ",");
  const csv = csvOf(LINEAS.slice(0, 1), exportColumnsOf(factura, "en"), "en-US");
  assert.equal(csv.split("\n")[1], "F-1,Globex Bolivia,1150.5,sí");
});

test("a column may be a field of a value the record embeds, by its path", () => {
  const pago = JSON.stringify({ number: "F-1", recibo: { numero: "0042", total: 20.5 } });
  const csv = csvOf(
    [pago],
    [
      { field: "number", label: "Número" },
      { field: "recibo.numero", label: "Recibo" },
      { field: "recibo.total", label: "Total" },
    ],
    "es-BO",
  );
  assert.equal(csv, `${BOM}Número;Recibo;Total\nF-1;0042;20,5\n`);
});
