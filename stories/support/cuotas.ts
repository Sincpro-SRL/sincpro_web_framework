import {
  AnsweredByServer,
  apiOf,
  BoundedContext,
  defineMeta,
  field,
  memoryTransport,
  operation,
  type OperationTransport,
  restOperations,
} from "@sincpro/client-framework";
import { boundedContextOperations, type RemoteCommand } from "@sincpro/client-framework/core";
import type { AnyRecord } from "@sincpro/criteria";
import { presented } from "@sincpro/web-framework";

import { restEntity } from "./entidad";

/** What a member owes, and the only thing done with it: it is charged. */
export type Cuota = {
  id: string;
  concepto: string;
  pendiente: string;
  estado: "PENDIENTE" | "PAGADA";
  vence: string;
  nota: string;
  version: number;
};

export const cuotaMeta = defineMeta({
  aggregate: "Cuota",
  identity: "id",
  display: "concepto",
  name: "Cuota",
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    concepto: field.text({ label: "Concepto", readonly: true }),
    pendiente: field.number({ label: "Pendiente", readonly: true, widget: "money" }),
    estado: field.choice(["PENDIENTE", "PAGADA"], {
      label: "Estado",
      readonly: true,
      labels: { PENDIENTE: "Pendiente", PAGADA: "Pagada" },
    }),
    vence: field.date({ label: "Vence" }),
    nota: field.text({ label: "Nota" }),
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

export const cuotas = presented(
  restEntity<Cuota, "cobrar">("pagos:cuota", {
    list: "/cuotas",
    edit: "PUT /cuotas/{id}",
    commands: { cobrar: "POST /cuotas/{id}/cobrar" },
    summary: { state: "estado" },
  }),
  { tones: { estado: { PENDIENTE: "warn", PAGADA: "good" } } },
);

/** What the generator writes of the contract of «pagos». */
export const operations = {
  QueryListarCuotas: cuotas.collection.search,
  QueryLeerCuota: operation<{ id: string }, Cuota>({ ...cuotas.record.get, query: true }),
  CommandEditarCuota: cuotas.record.save,
  CommandCobrarCuota: operation<{ id: string }, { recibo: string }>({
    ...cuotas.record.commands.cobrar,
    query: false,
  }),
};

/** The due every level of the story charges, and one that was charged already. */
export const OCTUBRE = "CUOTA-10";
export const AGOSTO = "CUOTA-08";

/** The area's one rule, whoever asks: a screen of any level, a ready-made form, a job. */
class CajaCerrada extends Error {
  static readonly failureKind = "domain";
}

/** «pagos»: its server in memory, its bounded context, its rule and its client. */
export function nuevosPagos() {
  const caja = { abierta: false };
  const cobradas: string[] = [];
  const filas: Cuota[] = [
    ["CUOTA-09", "Septiembre"],
    [OCTUBRE, "Octubre"],
    ["CUOTA-11", "Noviembre"],
  ].map(([id, concepto]) => ({
    id: id!,
    concepto: concepto!,
    pendiente: "60.00",
    estado: "PENDIENTE",
    vence: "2026-12-31",
    nota: "",
    version: 1,
  }));
  filas.push({
    id: AGOSTO,
    concepto: "Agosto",
    pendiente: "0.00",
    estado: "PAGADA",
    vence: "2026-08-31",
    nota: "Pagada en ventanilla",
    version: 2,
  });
  const transport = memoryTransport(
    { "/cuotas": { meta: cuotaMeta, rows: filas as unknown as AnyRecord[] } },
    {
      latency: 20,
      handle: (method, route, body) => {
        const [, , id, gesto] = route.split("/");
        const cuota = filas.find((una) => una.id === id);
        if (cuota === undefined) return undefined;
        if (method === "PUT") {
          const { values } = body as { values?: Partial<Cuota> };
          return Object.assign(cuota, values, { version: cuota.version + 1 });
        }
        if (gesto !== "cobrar") return undefined;
        cobradas.push(cuota.id);
        Object.assign(cuota, { estado: "PAGADA", pendiente: "0.00", version: 2 });
        return { recibo: `R-${cobradas.length}` };
      },
    },
  );

  const pagosBoundedContext = new BoundedContext<{ server: OperationTransport }>("pagos")
    .addDependency("server", restOperations(transport))
    .extend(AnsweredByServer.of(operations));
  pagosBoundedContext.feature(
    operations.CommandCobrarCuota,
    class CobrarCuota extends AnsweredByServer<{ id: string }, { recibo: string }> {
      async execute(command: RemoteCommand<{ id: string }>) {
        if (!caja.abierta) throw new CajaCerrada("Abre la caja primero");
        return super.execute(command);
      }
    },
  );
  const operaciones = boundedContextOperations(pagosBoundedContext);
  const pagosClient = apiOf(
    { cuota: { leer: operations.QueryLeerCuota, cobrar: operations.CommandCobrarCuota } },
    operaciones,
  );
  return { caja, cobradas, pagosBoundedContext, pagosClient, operaciones };
}

export type Pagos = ReturnType<typeof nuevosPagos>;
