import { defineMeta, field, type MemoryTable, type Method } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { presented } from "@sincpro/web-framework";

import { restEntity } from "./entidad";
import { SOCIA } from "./personas";

/** A payment covers N dues, and approving it settles them: two aggregates of one context. */
export type Cobro = {
  id: string;
  /** Whose payment it is. */
  socio_id: string;
  detalle: string;
  estado: "EN_REVISION" | "APROBADO";
  total: string;
  version: number;
};

export type Mensualidad = {
  id: string;
  mes: string;
  cobro_id: string | null;
  estado: "PENDIENTE" | "EN_REVISION" | "PAGADA";
  monto: string;
  version: number;
};

export const cobroMeta = defineMeta({
  aggregate: "Cobro",
  identity: "id",
  display: "detalle",
  name: "Pago",
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    detalle: field.text({ label: "Detalle", readonly: true }),
    socio_id: field.text({ label: "Socio", readonly: true }),
    estado: {
      ...field.choice(["EN_REVISION", "APROBADO"], { label: "Estado", readonly: true }),
      choice_labels: {
        EN_REVISION: { default: "En revisión" },
        APROBADO: { default: "Aprobado" },
      },
    },
    total: field.number({ label: "Total", readonly: true }),
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

export const mensualidadMeta = defineMeta({
  aggregate: "Mensualidad",
  identity: "id",
  display: "mes",
  name: "Cuota",
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    mes: field.text({ label: "Mes", readonly: true }),
    cobro_id: field.text({ label: "Pago", readonly: true }),
    estado: {
      ...field.choice(["PENDIENTE", "EN_REVISION", "PAGADA"], {
        label: "Estado",
        readonly: true,
      }),
      choice_labels: {
        PENDIENTE: { default: "Pendiente" },
        EN_REVISION: { default: "En revisión" },
        PAGADA: { default: "Pagada" },
      },
    },
    monto: field.number({ label: "Monto", readonly: true }),
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

export const cobros = presented(
  restEntity<Cobro, "aprobar">("cobranza:cobro", {
    list: "/cobros",
    commands: {
      aprobar: { route: "POST /cobros/{id}/aprobar", changes: ["Cobro", "Mensualidad"] },
    },
    summary: { state: "estado" },
  }),
  { tones: { estado: { EN_REVISION: "warn", APROBADO: "good" } } },
);

export const mensualidades = presented(
  restEntity<Mensualidad, "quitar">("cobranza:mensualidad", {
    list: "/mensualidades",
    commands: {
      quitar: { route: "POST /mensualidades/{id}/quitar", changes: ["Cobro", "Mensualidad"] },
    },
    summary: { state: "estado" },
  }),
  { tones: { estado: { PENDIENTE: "warn", EN_REVISION: "info", PAGADA: "good" } } },
);

export const COBRO = "PAGO-1";
export const OCTUBRE = "2026-10";

export function servidorCobros() {
  const cobro: Cobro = {
    id: COBRO,
    socio_id: SOCIA,
    detalle: "Transferencia del 3 de diciembre",
    estado: "EN_REVISION",
    total: "75.00",
    version: 1,
  };
  const deMeses: Mensualidad[] = [
    ["2026-09", "Septiembre de 2026"],
    [OCTUBRE, "Octubre de 2026"],
    ["2026-11", "Noviembre de 2026"],
  ].map(([id, mes]) => ({
    id: id!,
    mes: mes!,
    cobro_id: COBRO,
    estado: "EN_REVISION",
    monto: "25.00",
    version: 1,
  }));
  const tables: Record<string, MemoryTable> = {
    "/cobros": { meta: cobroMeta, rows: [cobro] as unknown as AnyRecord[] },
    "/mensualidades": { meta: mensualidadMeta, rows: deMeses as unknown as AnyRecord[] },
  };
  function handle(_method: Method, route: string): unknown {
    const [, , id, gesture] = route.split("/");
    if (gesture === "aprobar") {
      Object.assign(cobro, { estado: "APROBADO", version: cobro.version + 1 });
      for (const one of deMeses)
        if (one.cobro_id === id) Object.assign(one, { estado: "PAGADA", version: 2 });
      return { id };
    }
    const mes = deMeses.find((one) => one.id === id);
    if (gesture !== "quitar" || mes === undefined) return undefined;
    Object.assign(mes, { estado: "PENDIENTE", cobro_id: null, version: mes.version + 1 });
    const total = deMeses.filter((one) => one.cobro_id !== null).length * 25;
    Object.assign(cobro, { total: total.toFixed(2), version: cobro.version + 1 });
    return { id };
  }
  return { tables, handle };
}
