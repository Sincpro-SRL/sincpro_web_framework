import { defineMeta, field } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";

import { restEntity } from "./entidad";

/**
 * A professional register — 2 329 people, 800 surnames, nine departments: the set that showed
 * a grouped list could not reach its 101st group (web-framework#95). Generated, so every story
 * counts on the same numbers: each surname holds two or three people, and a department holds
 * people of most surnames.
 */
const DEPARTAMENTOS = ["lp", "cb", "sc", "or", "pt", "ch", "tj", "be", "pd"];

export const colegiadoMeta = defineMeta({
  aggregate: "Colegiado",
  identity: "id",
  display: "nombre",
  name: { default: "Colegiados" },
  search: ["nombre", "apellido_paterno", "id"],
  defaultOrder: "id",
  fields: {
    id: field.text({ label: "Matrícula", readonly: true }),
    nombre: field.text({ label: "Nombre" }),
    apellido_paterno: field.text({ label: "Apellido paterno" }),
    departamento: field.choice(DEPARTAMENTOS, {
      label: "Departamento",
      labels: {
        lp: "La Paz",
        cb: "Cochabamba",
        sc: "Santa Cruz",
        or: "Oruro",
        pt: "Potosí",
        ch: "Chuquisaca",
        tj: "Tarija",
        be: "Beni",
        pd: "Pando",
      },
    }),
  },
});

const INICIOS = [
  "Al",
  "Ba",
  "Ca",
  "Da",
  "Es",
  "Fe",
  "Ga",
  "He",
  "Ib",
  "Ja",
  "La",
  "Ma",
  "Na",
  "Or",
  "Pa",
  "Qu",
  "Ro",
  "Sa",
  "Te",
  "Va",
];
const FINALES = [
  "bar",
  "ces",
  "dia",
  "fas",
  "gor",
  "huz",
  "lan",
  "mos",
  "nez",
  "pio",
  "quiz",
  "ras",
  "sio",
  "tez",
  "uva",
  "vez",
  "xar",
  "yen",
  "zal",
  "zon",
  "bes",
  "cor",
  "dez",
  "fil",
  "gas",
  "hor",
  "jas",
  "lez",
  "mar",
  "nos",
  "pez",
  "rez",
  "sal",
  "tos",
  "ura",
  "vas",
  "yar",
  "zas",
  "zur",
  "zia",
];

/** 800 surnames, in no order — the server sorts the groups by their value. */
export const APELLIDOS: readonly string[] = INICIOS.flatMap((inicio) =>
  FINALES.map((final) => `${inicio}${final}`),
);

export const COLEGIADOS: AnyRecord[] = Array.from({ length: 2_329 }, (_, i) => ({
  id: `C-${String(i + 1).padStart(5, "0")}`,
  nombre: `Persona ${i + 1}`,
  apellido_paterno: APELLIDOS[(i * 7) % APELLIDOS.length],
  departamento: DEPARTAMENTOS[i % DEPARTAMENTOS.length],
}));

export const colegiados = restEntity("registro:colegiado", { list: "/colegiados" });
export const PADRON = { "/colegiados": { meta: colegiadoMeta, rows: COLEGIADOS } };
