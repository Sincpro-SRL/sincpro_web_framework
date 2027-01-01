import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  entityView,
  type NoProps,
  part,
  resolveParts,
  screenView,
  useChangeMany,
  useCollection,
  useListExport,
  UserWorkspace,
  useSelection,
} from "@sincpro/web-framework";
import { Button, Checkbox, Metric } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables, restEntity } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import type { Factura } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/142 · Tu pantalla, por partes",
  parameters: {
    docs: {
      description: {
        component:
          "Una ficha del framework se abre por partes: se escribe una y el resto queda. **Una pantalla tuya también**, con las mismas dos piezas: `part` dice una parte y `resolveParts` la dibuja con lo que su raíz sabe. Y lo que una lista hecha hace por sí sola —cambiar un campo de varios, exportar— se pone en la tuya con `useChangeMany` y `useListExport`.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/* ── El cierre del día: una pantalla de la aplicación, que otros abren por partes ──────────── */

const facturas = restEntity<Factura>("ventas:factura", {
  list: "/facturas",
  edit: "PUT /facturas/{id}/draft",
  drafts: true,
  export: "/facturas/export",
});
const DEL_DIA = {
  field: "number",
  operator: "in",
  value: ["F-2026-0001", "F-2026-0002", "F-2026-0003"],
} as const;

function useCierre() {
  const collection = useCollection(facturas.collection, {
    criteria: { selection: { ...DEL_DIA, value: [...DEL_DIA.value] } },
  });
  const chosen = useSelection(collection);
  const changing = useChangeMany(collection, facturas.record, chosen, ["notes"]);
  const exporting = useListExport(collection);
  return { collection, chosen, changing, exporting };
}
type Cierre = ReturnType<typeof useCierre>;

const Totales = part<{ titulo?: string }, Cierre>(
  "CierreDelDia.Totales",
  ({ titulo = "Facturado" }, { collection }) => (
    <Metric
      label={titulo}
      value={collection.rows.reduce((sum, one) => sum + Number(one.amount_total), 0)}
    />
  ),
);
const Filas = part<NoProps, Cierre>(
  "CierreDelDia.Filas",
  (_props, { collection, chosen }) => (
    <ul>
      {collection.rows.map((one) => (
        <li key={one.number}>
          <Checkbox
            checked={chosen.isChosen(one.number)}
            onChange={() => chosen.toggle(one.number)}
            label={`${one.number} · ${one.notes === "" ? "sin nota" : one.notes}`}
          />
        </li>
      ))}
    </ul>
  ),
);
const Gestos = part<NoProps, Cierre>("CierreDelDia.Gestos", (_props, cierre) => (
  <div className="flex gap-2">
    {[...cierre.changing.dock, ...(cierre.exporting === null ? [] : [cierre.exporting])].map(
      (one) => (
        <Button key={one.id} size="sm" onClick={one.onSelect}>
          {one.label}
        </Button>
      ),
    )}
  </div>
));

function CierreRoot({ children }: { children?: ReactNode }) {
  const cierre = useCierre();
  const partes = children ?? (
    <>
      <Totales />
      <Filas />
      <Gestos />
    </>
  );
  return (
    <div className="flex flex-col gap-4 p-6">
      {resolveParts(partes, cierre)}
      {cierre.changing.window}
    </div>
  );
}
const CierreDelDia = Object.assign(CierreRoot, { Totales, Filas, Gestos });

/** Another area takes the screen, says one part its way and puts a block of its own beside it. */
const CierreDeLaSucursal = () => (
  <CierreDelDia>
    <p>Sucursal centro</p>
    <CierreDelDia.Totales titulo="Facturado en la sucursal" />
    <CierreDelDia.Filas />
  </CierreDelDia>
);

const vista = (kind: string, Screen: () => ReactNode) =>
  screenView({ domain: "ventas", kind, title: () => "Cierre", load: async () => Screen });
const entero = vista("cierre", () => <CierreDelDia />);
const sucursal = vista("cierre_sucursal", CierreDeLaSucursal);

function Aplicacion({ kind }: { kind: string }) {
  const { operations, metas } = useMemo(() => {
    const { tables, handle } = servidorVentas();
    return {
      operations: restOperations(memoryTransport(tables, { latency: 20, handle })),
      metas: metasOfTables(tables),
    };
  }, []);
  const views = useMemo(
    () => [entityView(facturas, { name: "Facturas" }), entero, sucursal],
    [],
  );
  return (
    <UserWorkspace
      operations={operations}
      views={views}
      entities={[facturas]}
      metas={metas}
      start={{ domain: "ventas", kind }}
    />
  );
}

export const LaPantallaEntera: Story = {
  render: () => <Aplicacion kind="cierre" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await expect(await canvas.findByText("Facturado")).toBeVisible();
    await expect(await canvas.findByRole("button", { name: /Exportar/ })).toBeVisible();

    // What a built-in list does to many, in this one: the same window, and what became of each.
    await userEvent.click(await canvas.findByRole("checkbox", { name: /F-2026-0001/ }));
    await userEvent.click(canvas.getByRole("button", { name: /Cambiar/ }));
    const ventana = within(await page.findByRole("dialog"));
    await userEvent.type(ventana.getByRole("textbox", { name: /Nota/ }), "Revisada");
    await userEvent.click(ventana.getByRole("button", { name: /Cambiar|Aplicar/ }));
    await waitFor(() =>
      expect(canvas.getByRole("checkbox", { name: "F-2026-0001 · Revisada" })).toBeVisible(),
    );
  },
};

export const OtraAreaLaAbrePorPartes: Story = {
  render: () => <Aplicacion kind="cierre_sucursal" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Facturado en la sucursal")).toBeVisible();
    await expect(canvas.getByText("Sucursal centro")).toBeVisible();
    await expect(await canvas.findByRole("checkbox", { name: /F-2026-0001/ })).toBeVisible();
    // What was not written is not there.
    await expect(canvas.queryByRole("button", { name: /Exportar/ })).toBeNull();
  },
};
