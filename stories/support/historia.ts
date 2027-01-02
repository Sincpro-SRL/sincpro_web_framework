import { defineMeta, field } from "@sincpro/client-framework";
import type { MemoryTable, Method } from "@sincpro/client-framework/server";
import type { AnyRecord } from "@sincpro/criteria";

import { restEntity } from "./entidad";

/**
 * A history put in its order by hand: each milestone's `orden` is its position, marked with the
 * widget `handle`, and the model is ordered by it. A move is one `Edit` of the milestone moved.
 */

export type Hito = {
  id: string;
  titulo: string;
  anio: number;
  orden: number;
  version: number;
};

export const hitoMeta = defineMeta({
  aggregate: "Hito",
  identity: "id",
  display: "titulo",
  name: "Hitos",
  fields: {
    id: field.text({ label: "Hito", readonly: true }),
    titulo: field.text({ label: "Título" }),
    anio: field.integer({ label: "Año" }),
    orden: field.integer({ label: "Orden", widget: "handle" }),
    version: field.integer({ label: "Versión", readonly: true }),
  },
  defaultOrder: ["orden", "anio"],
});

export const hitos = restEntity<Hito>("historia:hito", {
  list: "/hitos",
  edit: "PUT /hitos/{id}/edit",
});

/** What an edit sent: the record and the values it changed. */
export type Escrito = { id: string; values: AnyRecord; changed: readonly string[] };

/** The service in memory: four milestones a thousand apart, and the edit that keeps what it was
 *  sent of them. */
export function servidorHistoria() {
  const filas: Hito[] = [
    { id: "H-1", titulo: "Fundación", anio: 1986, orden: 1000, version: 1 },
    { id: "H-2", titulo: "Primera Asamblea", anio: 1987, orden: 2000, version: 1 },
    { id: "H-3", titulo: "Sede propia", anio: 1999, orden: 3000, version: 1 },
    { id: "H-4", titulo: "Tribunal de Honor", anio: 1994, orden: 4000, version: 1 },
  ];
  const escritos: Escrito[] = [];
  const tables: Record<string, MemoryTable> = {
    "/hitos": { meta: hitoMeta, rows: filas as unknown as AnyRecord[] },
  };
  function handle(method: Method, route: string, body: unknown): unknown {
    const id = /^\/hitos\/([^/]+)\/edit$/.exec(route)?.[1];
    const hito = filas.find((one) => one.id === id);
    if (method !== "PUT" || hito === undefined) return undefined;
    const sent = body as Escrito;
    escritos.push({ id: hito.id, values: sent.values, changed: sent.changed });
    Object.assign(hito, sent.values, { version: hito.version + 1 });
    return { hito };
  }
  return { tables, handle, escritos };
}
