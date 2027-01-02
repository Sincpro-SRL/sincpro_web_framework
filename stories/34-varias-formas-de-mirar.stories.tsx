import { EntityList, useCollection } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { facturas, VENTAS } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/34 · Un conjunto, varias formas de mirarlo",
  parameters: {
    docs: {
      description: {
        component:
          "Una lista que no dice cómo mirarla ofrece **todas las caras que no piden configuración**: **tabla**, **filas**, **tablero** y **planilla** (la de web-ui, estilo Excel, virtualizada: cada celda un valor). Es el mismo conjunto en cada una —la misma búsqueda, el mismo orden, la misma página del servidor—; cambiar de cara no vuelve a preguntar. Una pantalla que quiere menos lo dice (`views`), y una lista adentro de un registro empieza con la tabla (o en filas, si no está en una página). El pivote se pide con `pivot`; las caras de catálogo (cola, comparar, mapa…) con sus campos — historia `102`. El calendario y la planificación pueden pedir el periodo visible con `range`.",
      },
    },
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS}>
        <Story />
      </Escenario>
    ),
  ],
};

export default meta;
type Story = StoryObj;

const COLUMNAS = ["number", "customer_name", "state", "amount_total"] as const;

export const TodasLasCaras: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 10 });
    return <EntityList entity={facturas} collection={collection} columns={COLUMNAS} />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const primera = (await canvas.findAllByText(/^F-2026-\d{4}$/))[0]!.textContent!;
    for (const cara of ["Tabla", "Filas", "Tablero", "Planilla"])
      await expect(canvas.getByLabelText(cara)).toBeVisible();

    // The spreadsheet: the table's columns, every cell a value — the same page.
    await userEvent.click(canvas.getByLabelText("Planilla"));
    const planilla = await canvas.findByRole("grid");
    await expect(planilla).toHaveAttribute("aria-colcount", String(COLUMNAS.length + 1));
    await waitFor(() => expect(within(planilla).getByText(primera)).toBeVisible());

    // The same set in each: the board shows the same first record.
    await userEvent.click(canvas.getByLabelText("Tablero"));
    await expect((await canvas.findAllByText(primera)).length).toBeGreaterThan(0);
  },
};

export const SoloLasQueLaPantallaDice: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 10 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={COLUMNAS}
        faces={["sheet", "table"]}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The first one asked is the one shown.
    await expect(await canvas.findByRole("grid")).toBeVisible();
    await expect(canvas.queryByLabelText("Tablero")).toBeNull();
  },
};

export const LaPlanillaMuestraLaPagina: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 40 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={COLUMNAS}
        faces={["sheet"]}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The page is the list's own (40 rows): the spreadsheet grows to hold it, as the table does —
    // no box of a fixed height with the rest of the page left empty below it.
    const planilla = await canvas.findByRole("grid");
    await waitFor(() =>
      expect(within(planilla).getByText("F-2026-0040")).toBeInTheDocument(),
    );
    await expect(planilla.scrollHeight).toBeLessThanOrEqual(planilla.clientHeight + 1);
  },
};

export const UnaCeldaVaciaNoEsUnaQueFalta: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 10 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={["number", "notes", "tags"]}
        faces={["sheet"]}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const planilla = await within(canvasElement).findByRole("grid");
    await within(planilla).findAllByText(/^F-2026-\d{4}$/);
    // No invoice has a note, and most have no tag: written so, not values that are missing.
    await expect(within(planilla).queryByText("falta")).toBeNull();
  },
};
