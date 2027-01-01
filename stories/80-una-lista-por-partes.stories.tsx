import {
  Action,
  EntityList,
  useCollection,
  useScreenCollection,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Mail } from "lucide-react";
import { expect, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { facturas, VENTAS } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/80 · Una lista por partes",
  parameters: {
    docs: {
      description: {
        component:
          "Una lista propia se escribe con **las partes** de `EntityList`: `Bar` (migas, nombre, búsqueda, acciones, paginador) y las caras — `Table`, `Rows`, `Sheet`, `Pivot`, `Board`, `Tiles`. Las caras que se ofrecen son las que se escriben, en ese orden; un bloque de la aplicación lee el mismo conjunto con `useScreenCollection`. Sin hijos — o si lo único escrito está bajo una condición que no se cumple —, la lista es la de siempre.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The application's own block inside the list: it reads the page the list holds. */
function Resumen() {
  const listado = useScreenCollection(facturas);
  return <p className="text-meta">En pantalla: {listado.rows.length} facturas</p>;
}

/** Cards first, then the table, and a block of its own: no sheet, since it was not written. */
function FacturasPorPartes() {
  const listado = useCollection(facturas.collection);
  return (
    <EntityList entity={facturas} collection={listado}>
      <EntityList.Bar />
      <EntityList.Board />
      <EntityList.Table />
      <Resumen />
    </EntityList>
  );
}

export const LaListaSeEscribePorPartes: Story = {
  render: () => (
    <Escenario tables={VENTAS} latency={40}>
      <FacturasPorPartes />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The block reads the page the list holds.
    await expect(await canvas.findByText("En pantalla: 50 facturas")).toBeVisible();
    // The bar written empty is the framework's: the model's name and the way through the set.
    await expect(await canvas.findByRole("heading", { name: "Facturas" })).toBeVisible();
    await expect(await canvas.findByText("1–50")).toBeVisible();
    // The faces offered are the ones written, the first one shown; the sheet was not written.
    await expect(canvas.getByLabelText("Tablero")).toHaveAttribute("aria-pressed", "true");
    await expect(canvas.getByLabelText("Tabla")).toBeInTheDocument();
    await expect(canvas.queryByLabelText("Planilla")).toBeNull();
  },
};

/** A bar of the screen's choosing: the search and the pager, no name. */
function FacturasSinNombre() {
  const listado = useCollection(facturas.collection);
  return (
    <EntityList entity={facturas} collection={listado}>
      <EntityList.Bar>
        <EntityList.Search />
        <EntityList.Pager />
      </EntityList.Bar>
      <EntityList.Table />
    </EntityList>
  );
}

export const LoQueNoSeEscribeNoEsta: Story = {
  render: () => (
    <Escenario tables={VENTAS} latency={40}>
      <FacturasSinNombre />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("1–50")).toBeVisible();
    await expect(await canvas.findByRole("combobox", { name: "Buscar" })).toBeVisible();
    // Its name was not written: there is none.
    await expect(canvas.queryByRole("heading", { name: "Facturas" })).toBeNull();
  },
};

/** A list that adds an action of its rows only where the application sends mail. */
function FacturasQueSeAvisan({ conCorreo }: { conCorreo: boolean }) {
  const listado = useCollection(facturas.collection);
  return (
    <EntityList entity={facturas} collection={listado}>
      {conCorreo && (
        <EntityList.RowActions>
          <Action id="avisar" label="Avisar" icon={Mail} run={() => Promise.resolve()} />
        </EntityList.RowActions>
      )}
    </EntityList>
  );
}

/** **Una condición que no se cumple no vacía la lista.** Lo único que escribe la pantalla suma a la
 *  lista de siempre: donde no va, la lista sigue entera. */
export const UnaCondicionQueNoSeCumple: Story = {
  render: () => (
    <Escenario tables={VENTAS} latency={40}>
      <FacturasQueSeAvisan conCorreo={false} />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("heading", { name: "Facturas" })).toBeVisible();
    await expect(await canvas.findByText("1–50")).toBeVisible();
    await expect(
      await canvas.findByRole("columnheader", { name: /Número/ }),
    ).toBeInTheDocument();
    await expect(canvas.queryByRole("button", { name: "Avisar" })).toBeNull();
  },
};
