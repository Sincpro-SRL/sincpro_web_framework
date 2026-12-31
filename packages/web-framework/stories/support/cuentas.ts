import { defineMeta, field } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";

import { restEntity } from "./entidad";

/** Una cuenta del plan: cuelga de otra (`padre_id`) y el servidor sabe cuántas tiene debajo. */
export type Cuenta = {
  id: string;
  codigo: string;
  nombre: string;
  padre_id: string | null;
  debajo: number;
  estado: "activa" | "inactiva";
  saldo: string;
};

export const cuentaMeta = defineMeta({
  aggregate: "Cuenta",
  identity: "id",
  display: "nombre",
  name: { default: "Plan de cuentas" },
  search: ["codigo", "nombre"],
  defaultOrder: "codigo",
  fields: {
    id: field.text({ label: "Clave", readonly: true }),
    codigo: field.text({ label: "Código" }),
    nombre: field.text({ label: "Cuenta" }),
    // Una clave que puede estar vacía: el servidor deja preguntar por las que no cuelgan de nadie.
    padre_id: {
      ...field.text({ label: "Cuelga de" }),
      nullable: true,
      ops: ["=", "in", "is null"],
    },
    debajo: field.integer({ label: "Cuentas debajo", readonly: true }),
    estado: field.choice(["activa", "inactiva"], {
      label: "Estado",
      labels: { activa: "Activa", inactiva: "Inactiva" },
    }),
    saldo: field.number({ label: "Saldo", exact: true }),
  },
});

const RAMAS: readonly (readonly [string, string])[] = [
  ["1", "Activo"],
  ["1.1", "Activo corriente"],
  ["1.1.01", "Caja"],
  ["1.1.02", "Bancos"],
  ["1.1.03", "Clientes"],
  ["1.2", "Activo no corriente"],
  ["1.2.01", "Muebles"],
  ["2", "Pasivo"],
  ["2.1", "Proveedores"],
  ["3", "Patrimonio"],
];

const saldos = (index: number) => ((index * 7919 + 1200) % 90_000).toFixed(2);

/** El plan entero, con ciento veinte clientes en una sola cuenta. */
export function planDeCuentas(): Cuenta[] {
  const codigos: [string, string][] = [
    ...RAMAS.map(([codigo, nombre]): [string, string] => [codigo, nombre]),
    ...Array.from({ length: 120 }, (_, i): [string, string] => [
      `1.1.03.${String(i + 1).padStart(3, "0")}`,
      `Cliente ${String(i + 1).padStart(3, "0")}`,
    ]),
  ];
  const arriba = (codigo: string) =>
    codigo.includes(".") ? codigo.slice(0, codigo.lastIndexOf(".")) : null;
  return codigos.map(([codigo, nombre], index) => ({
    id: codigo,
    codigo,
    nombre,
    padre_id: arriba(codigo),
    debajo: codigos.filter(([una]) => arriba(una) === codigo).length,
    estado: "activa",
    saldo: saldos(index),
  }));
}

export const cuentas = restEntity<Cuenta, "desactivar">("contabilidad:cuenta", {
  list: "/cuentas",
  export: "/cuentas/export",
  commands: { desactivar: "POST /cuentas/{id}/desactivar" },
});

/** El servicio en memoria: las cuentas y el Comando que desactiva una. */
export function servidorCuentas() {
  const rows = planDeCuentas();
  return {
    tables: { "/cuentas": { meta: cuentaMeta, rows: rows as AnyRecord[] } },
    handle: (_method: string, route: string) => {
      const id = /^\/cuentas\/([^/]+)\/desactivar$/.exec(route)?.[1];
      const una = rows.find((row) => row.id === decodeURIComponent(id ?? ""));
      if (una === undefined) return undefined;
      una.estado = "inactiva";
      return { ...una };
    },
  };
}
