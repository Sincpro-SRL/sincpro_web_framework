import { EntityList, useCollection } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { movimientos, TABLAS } from "./support/movimientos";

const meta: Meta = {
  title: "Casos de uso/15 · Un conjunto grande sin congelar",
  parameters: {
    docs: {
      description: {
        component:
          "Doscientos mil movimientos. Por **páginas** (el modo por defecto) la pantalla tiene UNA página — cuántas filas, se elige tocando el rango — y camina el cursor del servidor — keyset, sin `offset`: la página mil cuesta lo que la primera —, y el total lo cuenta el servidor con techo (`10000+`) en vez de contar todo. Con **«cargar más»** la lista deja de crecer en su techo y pide refinar la búsqueda: una tabla que no virtualiza y no para de crecer es una pantalla que se congela. Buscar, filtrar y ordenar son siempre preguntas al servidor. Y el mismo conjunto se mira como **tabla, filas o tablero**.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

/** The rows the table DRAWS, header excluded — the spacers of the window are not rows. */
const drawnRows = (root: HTMLElement) => within(root).getAllByRole("row").length - 1;

/**
 * The rows the table HAS, header excluded. From 200 rows web-ui (1.2) draws only those in view
 * and says the real count in `aria-rowcount`; under that, every row is drawn and counted.
 */
const bodyRows = (root: HTMLElement) => {
  const declared = within(root).getByRole("table").getAttribute("aria-rowcount");
  return declared === null ? drawnRows(root) : Number(declared) - 1;
};

/**
 * Scroll to the end of the table, as a person would: from 200 rows only those in view are drawn,
 * and a group's foot — its «Ver N más» — is drawn when it comes into view.
 */
const toTheEnd = (root: HTMLElement) => {
  for (
    let at: HTMLElement | null = within(root).getByRole("table");
    at;
    at = at.parentElement
  )
    if (at.scrollHeight > at.clientHeight + 1) {
      at.scrollTop = at.scrollHeight;
      at.dispatchEvent(new Event("scroll"));
    }
  window.scrollTo(0, document.documentElement.scrollHeight);
  window.dispatchEvent(new Event("scroll"));
};

export const PorPaginas: Story = {
  render: function Render() {
    const collection = useCollection(movimientos.collection, { pageSize: 50 });
    return (
      <EntityList
        entity={movimientos}
        collection={collection}
        search="box"
        columns={["id", "concept", "account", "amount", "posted_on"]}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={TABLAS} latency={50}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("M-0200000");
    await expect(bodyRows(canvasElement)).toBe(50);
    await expect(canvas.getByRole("button", { name: "Página anterior" })).toBeDisabled();

    await userEvent.click(canvas.getByRole("button", { name: "Página siguiente" }));
    await expect(await canvas.findByText("M-0199950")).toBeVisible();
    await expect(canvas.getByText("51–100")).toBeVisible();
    await expect(bodyRows(canvasElement)).toBe(50);

    await userEvent.click(canvas.getByRole("button", { name: "Página anterior" }));
    await expect(await canvas.findByText("M-0200000")).toBeVisible();

    // The range is the size control: touched, typed, Enter — another question, on its first
    // page, asked to the server with the new limit.
    await userEvent.click(canvas.getByRole("button", { name: /1–50/ }));
    const size = canvas.getByRole("spinbutton", { name: "Filas por página" });
    await userEvent.clear(size);
    await userEvent.type(size, "100{Enter}");
    await waitFor(() => expect(bodyRows(canvasElement)).toBe(100));
    await expect(canvas.getByRole("button", { name: /1–100/ })).toBeVisible();

    // A search is a question to the server, and starts on its first page.
    await userEvent.type(
      canvas.getByRole("searchbox", { name: "Buscar" }),
      "Ajuste 199995{Enter}",
    );
    await expect(await canvas.findByText("M-0199995")).toBeVisible();
    await waitFor(() => expect(bodyRows(canvasElement)).toBe(1));
  },
};

export const CargarMasTieneTecho: Story = {
  render: function Render() {
    const collection = useCollection(movimientos.collection, {
      paging: "more",
      pageSize: 100,
      maxRows: 300,
    });
    return (
      <EntityList
        entity={movimientos}
        collection={collection}
        search={false}
        columns={["id", "concept", "amount"]}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={TABLAS} latency={50}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("M-0200000");
    await userEvent.click(canvas.getByRole("button", { name: "Cargar más" }));
    await waitFor(() => expect(bodyRows(canvasElement)).toBe(200));
    await userEvent.click(canvas.getByRole("button", { name: "Cargar más" }));
    await expect(await canvas.findByText(/Se muestran los primeros 300/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Cargar más" })).toBeNull();
    await expect(bodyRows(canvasElement)).toBe(300);
    // The ceiling no longer has to save the page from freezing: of 300, only those in view are drawn.
    await expect(drawnRows(canvasElement)).toBeLessThan(300);
  },
};

export const ElMismoConjuntoEnVariasVistas: Story = {
  render: function Render() {
    const collection = useCollection(movimientos.collection, { pageSize: 12 });
    return (
      <EntityList
        entity={movimientos}
        collection={collection}
        views={["rows", "table", "board"]}
        columns={["id", "concept", "account", "amount"]}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={TABLAS} latency={50}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Rows first: the record by its display, its key and facts beside it.
    await expect(await canvas.findByText("Ajuste 200000")).toBeVisible();
    await expect(canvas.queryByRole("columnheader", { name: /Concepto/ })).toBeNull();
    await userEvent.click(canvas.getByLabelText("Tabla"));
    await expect(await canvas.findByRole("columnheader", { name: /Concepto/ })).toBeVisible();
  },
};

export const AgruparDoscientosMil: Story = {
  render: function Render() {
    const collection = useCollection(movimientos.collection, { pageSize: 50 });
    return (
      <EntityList
        entity={movimientos}
        collection={collection}
        columns={["id", "concept", "account", "amount"]}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={TABLAS} latency={50}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("M-0200000");
    await userEvent.click(canvas.getByRole("button", { name: /agrupar/i }));
    await userEvent.click(
      await page.findByRole("button", { name: "Cuenta", pressed: false }),
    );
    await userEvent.keyboard("{Escape}");
    // Four groups counted over the 200 000 rows by the server — never the page's fifty.
    const banco = await canvas.findByRole("button", { name: /Banco.*50[.,]?000/ });
    await expect(canvas.getByText(/4 grupos · 200[.,]?000 registros/)).toBeVisible();
    await expect(canvas.queryAllByText(/M-\d{7}/)).toHaveLength(0);
    // Opening one reads ITS first page: fifty rows, not fifty thousand.
    await userEvent.click(banco);
    await waitFor(() => expect(canvas.queryAllByText(/M-\d{7}/)).toHaveLength(50));
    // Grouped, the list keeps its face: the table draws the piles the server counted (web-ui
    // 1.4) — it used to fall back to rows, because the table grouped only the page it held.
    await expect(canvas.getByRole("table")).toBeVisible();
    // And inside it, the next fifty — on the server's cursor, appended (web-ui 1.4 `onMore`).
    // The button says what ONE press brings, not what is missing (web-ui 1.5 `Pile.more`).
    await userEvent.click(
      await canvas.findByRole("button", { name: /^Ver 50 más de 49[.,]?950$/ }),
    );
    await waitFor(() => expect(canvas.queryAllByText(/M-\d{7}/)).toHaveLength(100));
    await expect(
      canvas.getByRole("button", { name: /^Ver 50 más de 49[.,]?900$/ }),
    ).toBeVisible();
    // Up to the ceiling of a group (500, the list's), and there the button goes: the group says
    // what it shows and the search is what narrows it.
    // From 200 rows the table draws only those in view: the button's count is what is followed.
    const left = (shown: number) =>
      new RegExp(`^Ver 50 más de 49[.,]?${50_000 - shown - 49_000}$`);
    for (let shown = 100; shown < 450; shown += 50) {
      await userEvent.click(canvas.getByRole("button", { name: left(shown) }));
      await waitFor(async () => {
        toTheEnd(canvasElement);
        await expect(canvas.getByRole("button", { name: left(shown + 50) })).toBeVisible();
      });
    }
    await userEvent.click(canvas.getByRole("button", { name: left(450) }));
    await waitFor(async () => {
      toTheEnd(canvasElement);
      await expect(canvas.getByText(/^Se muestran 500 de 50[.,]?000$/)).toBeVisible();
    });
    await expect(canvas.queryByRole("button", { name: /^Ver \d+ más/ })).toBeNull();
  },
};

export const CuantosEnCadaEtapa: Story = {
  render: function Render() {
    const collection = useCollection(movimientos.collection, { pageSize: 50 });
    return (
      <EntityList
        entity={movimientos}
        collection={collection}
        columns={["id", "concept", "account", "amount"]}
      >
        <EntityList.Metrics>
          <EntityList.Stages field="account" />
        </EntityList.Metrics>
      </EntityList>
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={TABLAS} latency={50}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cuentas = within(await canvas.findByRole("group", { name: "Cuenta" }));
    // Four figures over the 200 000, counted by the server in one question: never the fifty rows.
    await waitFor(() =>
      expect(cuentas.getAllByRole("button", { name: /50[.,]?000/ })).toHaveLength(4),
    );
    await userEvent.click(cuentas.getByRole("button", { name: /Banco/ }));
    await waitFor(() => expect(canvas.queryAllByText("Banco").length).toBeGreaterThan(50));
    await expect(bodyRows(canvasElement)).toBe(50);
  },
};
