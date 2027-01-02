import {
  defineMeta,
  field,
  memoryTransport,
  type OperationTransport,
  restOperations,
  TransportError,
} from "@sincpro/client-framework";
import type { Draft } from "@sincpro/client-framework/contracts";
import type { Method } from "@sincpro/client-framework/server";
import type { AnyRecord } from "@sincpro/criteria";

import { compuerta } from "./compuerta";
import { restEntity } from "./entidad";

/**
 * A purchasing service whose answers are held back until the play lets them go: what a screen
 * does with one that arrives late is what story 118 shows.
 *
 * Context: it speaks sincpro_framework's contract. `Edit` puts what it is sent over the stored
 * record, refuses a version that is not the one stored, and answers the record it left; a draft
 * has a version of its own. `Preview` computes only what `changed` reaches, over the values sent,
 * and answers what differs from them.
 */
export type Compra = {
  id: string;
  proveedor: string;
  producto: string;
  cantidad: string;
  precio: string;
  total: string;
  nota: string;
  version: number;
};

export const compraMeta = defineMeta({
  aggregate: "Compra",
  identity: "id",
  display: "proveedor",
  fields: {
    id: field.text({ label: "Número", readonly: true }),
    proveedor: field.text({ label: "Proveedor" }),
    producto: { ...field.text({ label: "Producto" }), affects: ["precio", "total"] },
    cantidad: { ...field.text({ label: "Cantidad" }), affects: ["total"] },
    precio: { ...field.text({ label: "Precio" }), affects: ["total"] },
    total: field.text({ label: "Total", readonly: true }),
    nota: { ...field.text({ label: "Nota" }), judged_by: ["la_nota_es_corta"] },
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

export const compras = restEntity<Compra>("compras:compra", {
  list: "/compras",
  edit: "PUT /compras/{id}/edit",
  preview: "POST /compras/preview",
  drafts: true,
});
/** Another entity of the same service, whose records are numbered from 1 too. */
export const presupuestos = restEntity<Compra>("compras:presupuesto", {
  list: "/presupuestos",
  edit: "PUT /presupuestos/{id}/edit",
});

const PRECIOS: Readonly<Record<string, string>> = { Tóner: "10", Resma: "4" };

const compra = (id: string, proveedor: string): Compra => ({
  id,
  proveedor,
  producto: "",
  cantidad: "1",
  precio: "1",
  total: "1",
  nota: "",
  version: 1,
});

const refuse = (route: string, status: number, problem: AnyRecord) =>
  new TransportError(route, status, { errors: [], extensions: {}, ...problem } as never);

/** The record after `changed`: a product proposes its price, and both move the total. */
function computed(record: AnyRecord, changed: readonly string[]): AnyRecord {
  const next = { ...record };
  const moved = new Set(changed);
  if (moved.has("producto")) {
    next["precio"] = PRECIOS[String(next["producto"])] ?? next["precio"];
    moved.add("precio");
  }
  // A price written by hand is the person's: the product does not propose over it.
  if (changed.includes("precio")) next["precio"] = record["precio"];
  if (moved.has("precio") || moved.has("cantidad"))
    next["total"] = String(Number(next["cantidad"]) * Number(next["precio"]));
  return next;
}

export function servicioDeCompras() {
  const filas = {
    "/compras": [compra("1", "Papelera Andina"), compra("2", "Tecnología del Sur")],
    "/presupuestos": [compra("1", "Imprenta Illimani")],
  } as Record<string, Compra[]>;
  const borradores = new Map<string, Draft>();
  const guardados = compuerta();
  const lecturas = compuerta();
  let caido = false;
  let sinRed = false;

  const tables = {
    "/compras": { meta: compraMeta, rows: filas["/compras"]! },
    "/presupuestos": { meta: compraMeta, rows: filas["/presupuestos"]! },
  };

  function edit(route: string, sent: AnyRecord): unknown {
    const [, coleccion, id] = route.split("/") as [string, string, string];
    const rows = filas[`/${coleccion}`]!;
    const stored = rows.find((one) => one.id === id);
    const kept = borradores.get(route);
    const isStale =
      (kept?.version ?? 0) !== sent["version"] ||
      (stored !== undefined && sent["origin_version"] !== stored.version);
    if (isStale)
      throw refuse(route, 409, {
        kind: "conflict",
        reason: "STALE_AGGREGATE",
        detail: "Otra persona la guardó antes.",
      });
    const values = sent["values"] as AnyRecord;
    if (sent["action"] === "save_draft") {
      const draft = {
        version: (kept?.version ?? 0) + 1,
        origin_version: stored?.version ?? 0,
      };
      borradores.set(route, draft as Draft);
      return { compra: { ...stored, ...values }, draft };
    }
    if (values["cantidad"] === "0")
      throw refuse(route, 422, {
        kind: "invalid",
        reason: "VALIDATION",
        errors: [{ pointer: "#/values/cantidad", detail: "Pide al menos uno." }],
      });
    borradores.delete(route);
    const next = computed(
      { ...(stored ?? compra(id, "")), ...values },
      sent["changed"] as string[],
    ) as Compra;
    next.version = (stored?.version ?? 0) + 1;
    if (stored === undefined) rows.push(next);
    else Object.assign(stored, next);
    return { compra: { ...next }, draft: null };
  }

  function preview(sent: AnyRecord): unknown {
    const stored = filas["/compras"]!.find((one) => one.id === sent["id"]);
    const form = { ...(stored ?? compra("", "")), ...(sent["values"] as AnyRecord) };
    const next = computed(form, sent["changed"] as string[]) as AnyRecord;
    const values = Object.fromEntries(
      Object.entries(next).filter(([name, value]) => (form as AnyRecord)[name] !== value),
    );
    return { values, states: {}, warnings: [] };
  }

  const transport = memoryTransport(tables, {
    latency: 20,
    refuse: (route) =>
      caido && !route.endsWith("/edit")
        ? {
            status: 503,
            kind: "unavailable",
            reason: "DOWN",
            detail: "Compras no responde.",
            errors: [],
            extensions: {},
            retryable: true,
            next_step: "retry_later",
          }
        : undefined,
    handle: (_method: Method, route: string, body: unknown) => {
      const sent = (body ?? {}) as AnyRecord;
      if (route === "/compras/preview") return preview(sent);
      return route.endsWith("/edit") ? edit(route, sent) : undefined;
    },
  });
  const wire = restOperations(transport);
  /** The service does its work when it is asked; what waits is the answer on its way back. */
  const operations = {
    ...wire,
    call: async (called: never, input: never, options: never) => {
      const role = (called as { role?: string }).role;
      // Nobody answers: whether it ran, nobody can say.
      if (sinRed) throw new TransportError(`/${role}`, null, null);
      const answer = wire.call(called, input, options);
      // Held whatever it says: a refusal arrives late too.
      await Promise.allSettled([answer]);
      await (role === "edit" ? guardados : lecturas).pasar();
      return answer;
    },
  } as unknown as OperationTransport;

  return {
    operations,
    tables,
    guardados,
    lecturas,
    caer: (si: boolean) => void (caido = si),
    cortarLaRed: (si: boolean) => void (sinRed = si),
    /** Somebody else stores the record, from another screen. */
    otraPersona: (id: string, next: Partial<Compra>) => {
      const row = filas["/compras"]!.find((one) => one.id === id)!;
      Object.assign(row, next, { version: row.version + 1 });
    },
    guardada: (id: string) => filas["/compras"]!.find((one) => one.id === id),
  };
}
