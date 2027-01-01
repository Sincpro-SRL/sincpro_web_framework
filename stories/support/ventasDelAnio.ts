import { defineMeta, field, type RecordOf } from "@sincpro/client-framework";

/** A year of sales, as a report's file would bring them: made here, the same ones every time. */
export const ventaMeta = defineMeta({
  identity: "id",
  display: "producto",
  name: "Ventas del año",
  search: ["producto", "region"],
  defaultOrder: "id",
  fields: {
    id: field.integer({ label: "Nº", readonly: true }),
    fecha: field.date({ label: "Fecha" }),
    region: field.choice(["La Paz", "Cochabamba", "Santa Cruz", "Oruro"], {
      label: "Región",
    }),
    producto: field.text({ label: "Producto" }),
    unidades: field.integer({ label: "Unidades", total: "sum" }),
    monto: field.number({ label: "Monto", total: "sum" }),
  },
});
export type Venta = RecordOf<typeof ventaMeta>;

/** What one of each product costs: in another place, and by its name. */
export const COSTOS = [
  { producto: "Cemento", costo: 42 },
  { producto: "Fierro", costo: 61 },
  { producto: "Pintura", costo: 88 },
] as const;
const PRECIOS: Readonly<Record<string, number>> = { Cemento: 58, Fierro: 79, Pintura: 120 };
const REGIONES = ["La Paz", "Cochabamba", "Santa Cruz", "Oruro"] as const;

export function ventasDelAnio(cuantas: number): readonly Venta[] {
  const enero = Date.UTC(2026, 0, 1);
  return Array.from({ length: cuantas }, (_, lugar): Venta => {
    const { producto } = COSTOS[lugar % COSTOS.length]!;
    const unidades = (lugar % 9) + 1;
    const dia = new Date(enero + (lugar % 365) * 86_400_000);
    return {
      id: lugar + 1,
      fecha: dia.toISOString().slice(0, 10),
      region: REGIONES[(lugar * 7) % REGIONES.length]!,
      producto,
      unidades,
      monto: unidades * PRECIOS[producto]!,
    };
  });
}
