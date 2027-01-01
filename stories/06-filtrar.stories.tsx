import { EntityList, type NamedFilter, useCollection } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import {
  type Cliente,
  clientes,
  type Factura,
  FACTURAS,
  facturas,
  VENTAS,
} from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/06 · Buscar y filtrar con la barra",
  parameters: {
    docs: {
      description: {
        component:
          "La barra de web-ui, alimentada por la meta. **Buscar por nombre** es una faceta: los campos que la plantilla de búsqueda de la entidad nombra, y después los demás campos de texto. **Una pregunta escrita** («total > 5000») se arma con los operadores que cada campo acepta. **Un filtro con nombre** («sólo pagadas») es un clic. Y lo que nadie previó — un grupo O dentro de un Y, una negación — se escribe en el **constructor de criteria**. Todo termina en UN `where` que contesta el servidor: nada se filtra en la página.\n\nBuscar una factura por el **nombre del cliente** funciona porque la entidad publica `customer_name`: criteria compara los campos propios de un agregado, así que el nombre de otro tiene que estar en la factura (o en su plantilla de búsqueda). No se resuelve en el cliente.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

const FILTROS: NamedFilter<Factura>[] = [
  {
    id: "pagadas",
    label: "Sólo pagadas",
    selection: { field: "state", operator: "=", value: "paid" },
  },
  {
    id: "grandes",
    label: "Más de Bs. 5.000",
    selection: { field: "amount_total", operator: ">", value: 5000 },
  },
  {
    id: "abiertas",
    label: "Por cobrar",
    selection: {
      any: [
        { field: "state", operator: "=", value: "posted" },
        { field: "state", operator: "=", value: "draft" },
      ],
    },
  },
];

const POR_COBRAR = FACTURAS.filter((f) => f.state === "posted" || f.state === "draft");
const PAGADAS = FACTURAS.filter((f) => f.state === "paid");
const PAGADAS_GLOBEX = PAGADAS.filter((f) => f.customer_name.includes("Globex"));

function Facturas() {
  const collection = useCollection(facturas.collection, { paging: "more", pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      filters={FILTROS}
      columns={["number", "customer", "state", "invoice_date", "amount_total"]}
    />
  );
}

export const UnFiltroConNombreYElNombreDelCliente: Story = {
  render: () => (
    <Escenario tables={VENTAS}>
      <Facturas />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The cuts panel opens in the overlay layer (web-ui 2.2): it is looked for in the page.
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("20 de 64");

    await userEvent.click(await canvas.findByRole("button", { name: /Filtrar/ }));
    await userEvent.click(await page.findByRole("button", { name: "Sólo pagadas" }));
    const shown = Math.min(20, PAGADAS.length);
    await expect(await canvas.findByText(`${shown} de ${PAGADAS.length}`)).toBeVisible();

    // With a chip put, the bar keeps its names (web-ui 1.2): the panel button says how many
    // are put, and the input is still «Buscar» — a combobox whose suggestions are options (1.4).
    await expect(
      canvas.getByRole("button", { name: "Filtrar, agrupar y favoritos, 1 puesto" }),
    ).toBeVisible();
    await userEvent.type(canvas.getByRole("combobox", { name: "Buscar" }), "Globex");
    await userEvent.click(
      await canvas.findByRole("option", { name: /Nombre del cliente\s*:\s*contiene Globex/ }),
    );
    const total = PAGADAS_GLOBEX.length;
    await expect(await canvas.findByText(`${total} de ${total}`)).toBeVisible();
  },
};

export const UnaPreguntaEnElConstructor: Story = {
  render: () => (
    <Escenario tables={VENTAS}>
      <Facturas />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("20 de 64");
    await userEvent.click(await canvas.findByRole("button", { name: /Filtrar/ }));
    // The cuts panel opens in the overlay layer (web-ui 2.2): it is looked for in the page.
    await userEvent.click(await page.findByRole("button", { name: "Por cobrar" }));
    // The panel stays open after a pick: the builder is opened from it, with what was put.
    await userEvent.click(await page.findByRole("button", { name: /Búsqueda avanzada/ }));
    // The window fades in: it is in the document before it is visible.
    const dialog = await page.findByRole("dialog", { name: "Constructor de criteria" });
    await waitFor(() => expect(dialog).toBeVisible());
    // Applying what it opened with keeps the same question: the list stays on «por cobrar».
    await userEvent.click(within(dialog).getByRole("button", { name: "Aplicar" }));
    await expect(await canvas.findByText(`20 de ${POR_COBRAR.length}`)).toBeVisible();
  },
};

/* The same cuts, two of them marked `quick`: the ones the screen lives on. */
const FILTROS_RAPIDOS: NamedFilter<Factura>[] = FILTROS.map((one) =>
  one.id === "pagadas" || one.id === "abiertas" ? { ...one, quick: true } : one,
);

function FacturasConRapidos() {
  const collection = useCollection(facturas.collection, { paging: "more", pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      filters={FILTROS_RAPIDOS}
      columns={["number", "customer", "state", "invoice_date", "amount_total"]}
    />
  );
}

/**
 * **Filtros rápidos.** Un filtro marcado `quick` se dibuja además como píldora bajo la barra:
 * se pone y se saca con un toque, sin abrir el panel — los del panel los encuentra quien lo
 * abre, y la mayoría nunca lo abre. La ficha aparece en la barra igual que desde el panel.
 */
export const FiltrosRapidos: Story = {
  render: () => (
    <Escenario tables={VENTAS}>
      <FacturasConRapidos />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("20 de 64");
    const rapidos = await canvas.findByRole("group", { name: "Filtros rápidos" });
    await expect(
      within(rapidos).queryByRole("button", { name: "Más de Bs. 5.000" }),
    ).toBeNull();
    const pagadas = within(rapidos).getByRole("button", { name: "Sólo pagadas" });
    await userEvent.click(pagadas);
    await waitFor(() => expect(pagadas).toHaveAttribute("aria-pressed", "true"));
    const shown = Math.min(20, PAGADAS.length);
    await expect(await canvas.findByText(`${shown} de ${PAGADAS.length}`)).toBeVisible();
    await userEvent.click(pagadas);
    await expect(await canvas.findByText("20 de 64")).toBeVisible();
  },
};

const CLIENTES_FILTROS: NamedFilter<Cliente>[] = [
  {
    id: "activos",
    label: "Sólo activos",
    selection: { field: "active", operator: "=", value: true },
  },
];

export const ClientesPorNombreONit: Story = {
  render: function Render() {
    const collection = useCollection(clientes.collection, { paging: "more" });
    return (
      <EntityList entity={clientes} collection={collection} filters={CLIENTES_FILTROS} />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("8 de 8");
    await userEvent.type(await canvas.findByPlaceholderText(/Buscar, o #/), "Glob");
    await userEvent.click(
      await canvas.findByRole("option", { name: /^Nombre\s*:\s*contiene Glob/ }),
    );
    await expect(await canvas.findByText("1 de 1")).toBeVisible();
  },
};
