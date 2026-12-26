import { defineMeta, field, type MemoryTable } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { presented } from "@sincpro/web-framework";

import { restEntity } from "./entidad";

/** What another bounded context knows about an invoice: how its goods get to the customer. */
export type Entrega = {
  id: string;
  /** Whose invoice it delivers. */
  factura: string;
  destino: string;
  estado: "PROGRAMADA" | "ENTREGADA";
};

const entregaMeta = defineMeta({
  aggregate: "Entrega",
  identity: "id",
  display: "destino",
  name: "Entregas",
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    factura: field.text({ label: "Factura", readonly: true }),
    destino: field.text({ label: "Destino", readonly: true }),
    estado: {
      ...field.choice(["PROGRAMADA", "ENTREGADA"], { label: "Estado", readonly: true }),
      choice_labels: {
        PROGRAMADA: { default: "Programada" },
        ENTREGADA: { default: "Entregada" },
      },
    },
  },
});

export const entregas = presented(
  restEntity<Entrega>("logistica:entrega", {
    list: "/entregas",
    summary: { state: "estado" },
  }),
  { tones: { estado: { PROGRAMADA: "warn", ENTREGADA: "good" } } },
);

/** The invoice the stories open, with two deliveries. */
export const FACTURA = "F-2026-0001";

export function tablaDeEntregas(): Record<string, MemoryTable> {
  const rows: Entrega[] = [
    { id: "E-1", factura: FACTURA, destino: "Almacén norte", estado: "ENTREGADA" },
    { id: "E-2", factura: FACTURA, destino: "Obra de la avenida", estado: "PROGRAMADA" },
    { id: "E-3", factura: "F-2026-0002", destino: "Sucursal centro", estado: "PROGRAMADA" },
  ];
  return { "/entregas": { meta: entregaMeta, rows: rows as unknown as AnyRecord[] } };
}
