import type { Criteria } from "@sincpro/criteria";
import { EntityList, useCollection } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { FACTURAS, facturas, VENTAS } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/20 · Ordenar",
  parameters: {
    docs: {
      description: {
        component:
          "Ordenar es una pregunta al **servidor**, nunca a la página: una página ordenada en el navegador miente sobre la página dos. Un clic en el encabezado de una columna que la meta marca `sortable` manda `order` en el criteria y la lista vuelve a la primera página; otro clic invierte el sentido. Sin orden pedido manda el `default_order` de la entidad. Con **Mayús + clic** en otro encabezado se suma un campo al orden (web-ui 1.7): la tabla muestra los dos y viajan los dos, en ese orden — la misma lista que arma el constructor.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

const pedidos: Criteria[] = [];
const observar = (_route: string, criteria: Criteria) => pedidos.push(criteria);

/** The invoice numbers by total, over ALL 64 — what the first row must be, whichever page. */
const porTotal = [...FACTURAS].sort(
  (a, b) => Number(a.amount_total) - Number(b.amount_total),
);

export const PorUnaColumna: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 20 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={["number", "state", "amount_total"]}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS} observe={observar}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    const total = () =>
      within(canvas.getByRole("columnheader", { name: /Total/ })).getByRole("button");
    const primera = () =>
      canvasElement.querySelector("tbody tr:not([aria-hidden]) td")?.textContent ?? "";

    await userEvent.click(total());
    // The ORDER travelled, and the smallest of all 64 — not of the page — comes first.
    await waitFor(() =>
      expect(pedidos.at(-1)?.order).toEqual([{ field: "amount_total", descending: false }]),
    );
    await waitFor(() => expect(primera()).toContain(porTotal[0]!.number));
    await expect(canvas.getByRole("columnheader", { name: /Total/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );

    await userEvent.click(total());
    await waitFor(() =>
      expect(pedidos.at(-1)?.order).toEqual([{ field: "amount_total", descending: true }]),
    );
    await waitFor(() => expect(primera()).toContain(porTotal.at(-1)!.number));
    // A new order starts on the first page: a cursor belongs to one order.
    await expect(canvas.getByText("1–20")).toBeVisible();
  },
};

/** All 64 by state, then by total: what the server answers to a two-field order. */
const porEstadoYTotal = [...FACTURAS].sort(
  (a, b) => a.state.localeCompare(b.state) || Number(a.amount_total) - Number(b.amount_total),
);

export const VariosDesdeLosEncabezados: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 20 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={["number", "state", "amount_total"]}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS} observe={observar}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–20");
    const encabezado = (name: RegExp) =>
      within(canvas.getByRole("columnheader", { name })).getByRole("button");
    const primera = () =>
      canvasElement.querySelector("tbody tr:not([aria-hidden]) td")?.textContent ?? "";

    await userEvent.click(encabezado(/Estado/));
    await waitFor(() =>
      expect(pedidos.at(-1)?.order).toEqual([{ field: "state", descending: false }]),
    );
    // ⇧ + click ADDS a field: the state first, then the total within each state. One session
    // of user-event, so the key held reaches the click.
    const user = userEvent.setup();
    await user.keyboard("{Shift>}");
    await user.click(encabezado(/Total/));
    await user.keyboard("{/Shift}");
    await waitFor(() =>
      expect(pedidos.at(-1)?.order).toEqual([
        { field: "state", descending: false },
        { field: "amount_total", descending: false },
      ]),
    );
    await waitFor(() => expect(primera()).toContain(porEstadoYTotal[0]!.number));
    // The table says both, not only the first.
    await expect(canvas.getByRole("columnheader", { name: /Estado/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await expect(
      canvas.getByRole("columnheader", { name: /Total/ }).textContent ?? "",
    ).toMatch(/2/);
  },
};

/** The paid ones by state, then by total — over ALL 64, as the server filters and sorts. */
const pagadasPorEstadoYTotal = FACTURAS.filter((f) => f.state === "paid").sort(
  (a, b) => a.state.localeCompare(b.state) || Number(a.amount_total) - Number(b.amount_total),
);

export const PorVariosCampos: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 20 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={["number", "state", "amount_total"]}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS} observe={observar}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("1–20");
    const builder = async () => {
      await userEvent.click(await canvas.findByRole("button", { name: /Filtrar/ }));
      // The cuts panel opens in the overlay layer (web-ui 2.2): it is looked for in the page.
      await userEvent.click(await page.findByRole("button", { name: /Búsqueda avanzada/ }));
      const dialog = await page.findByRole("dialog", { name: "Constructor de criteria" });
      await waitFor(() => expect(dialog).toBeVisible());
      return within(dialog);
    };
    // The builder filters (state = paid) and orders by as many fields as asked: state, then
    // total — one gesture, both must stand.
    let dialog = await builder();
    // web-ui 1.11: the field is a path picker (it walks relations) — open it, pick «Estado».
    await userEvent.click(dialog.getByRole("button", { name: /^Campo/ }));
    await userEvent.click(await page.findByRole("option", { name: /^Estado/ }));
    // web-ui 2.7: an enum's value is chosen by its WORD, the model's own («Pagada»); `paid`
    // is what travels. web-ui 2.25: found by typing — the word or the value.
    await userEvent.type(dialog.getByRole("combobox", { name: "Valor" }), "paid");
    await userEvent.click(await page.findByRole("option", { name: /Pagada/ }));
    // «ordenar por…» opens the fields that may order, searched and named as the model says
    // them (web-ui 2.25): type, and pick it by its word.
    const ordenarPor = async (label: string) => {
      await userEvent.click(dialog.getByRole("button", { name: "ordenar por…" }));
      await waitFor(() =>
        expect(page.getByRole("searchbox", { name: "Buscar un campo" })).toHaveFocus(),
      );
      await userEvent.keyboard(label.slice(0, 3));
      await userEvent.click(await page.findByRole("option", { name: label }));
      // Chosen, the list closes — and the focus goes back to «ordenar por…» before the next.
      await waitFor(() =>
        expect(page.queryByRole("searchbox", { name: "Buscar un campo" })).toBeNull(),
      );
      // React Aria gives the focus back once the closed list is gone — a frame later. A person
      // never presses the next «ordenar por…» inside that frame; the test waits it out.
      await new Promise((settle) => setTimeout(settle, 100));
    };
    await ordenarPor("Estado");
    await ordenarPor("Total");
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    // Both travel to the server, in that order — and the first row is the first of all 64.
    await waitFor(() =>
      expect(pedidos.at(-1)?.order).toEqual([{ field: "state" }, { field: "amount_total" }]),
    );
    await expect(JSON.stringify(pedidos.at(-1)?.selection)).toContain("paid");
    const primera = () =>
      canvasElement.querySelector("tbody tr:not([aria-hidden]) td")?.textContent ?? "";
    await waitFor(() => expect(primera()).toContain(pagadasPorEstadoYTotal[0]!.number));
    // The table shows the first; the builder, reopened, keeps both.
    await expect(canvas.getByRole("columnheader", { name: /Estado/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await userEvent.keyboard("{Escape}");
    dialog = await builder();
    // The chips read the model's words, not the fields' names.
    await expect(dialog.getByLabelText("quitar el orden por Estado")).toBeVisible();
    await expect(dialog.getByLabelText("quitar el orden por Total")).toBeVisible();
  },
};
