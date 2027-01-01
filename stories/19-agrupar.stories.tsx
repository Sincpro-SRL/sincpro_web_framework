import { memoryTransport, restOperations, type Transport } from "@sincpro/client-framework";
import type { Criteria } from "@sincpro/criteria";
import {
  defineList,
  EntityList,
  GlobalContext,
  textOf,
  useCollection,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { Escenario, EscenarioRest } from "./support/escenario";
import { facturaMeta, FACTURAS, facturas, VENTAS } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/19 · Agrupar",
  parameters: {
    docs: {
      description: {
        component:
          "«Agrupar por», en el mismo panel que los filtros, ofrece los campos que la meta marca `groupable`: un escalar, un registro relacionado (un cliente) y un nivel de los suyos («Cliente › Ciudad») — una fecha, con sus cortes (año, trimestre, mes, semana, día). Una lista de líneas no se ofrece. Los grupos los **cuenta el servidor** sobre todo el conjunto, no sobre la página: «Pagada · 22» es el total real aunque la página tenga veinte filas. Un grupo empieza cerrado y **sus filas se piden al abrirlo**, con el criteria que el propio grupo trae. Lo que se busca o filtra acota los grupos igual que acota la lista.\n\nAgrupada, la lista se ve en filas: la tabla de web-ui agrupa las filas que tiene en la mano — la página — y eso no es un conteo (`docs/ROADMAP.md`).",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

/** Every list request that reached the server, as it arrived. */
const pedidos: { route: string; criteria: Criteria }[] = [];
const observar = (route: string, criteria: Criteria) => pedidos.push({ route, criteria });

function Facturas() {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "customer", "state", "amount_total"]}
    />
  );
}

const escenario = [
  (Story: () => React.JSX.Element) => (
    <Escenario tables={VENTAS} observe={observar}>
      <Story />
    </Escenario>
  ),
];

async function agruparPor(canvasElement: HTMLElement, ...campos: string[]) {
  const canvas = within(canvasElement);
  const page = within(canvasElement.ownerDocument.body);
  await canvas.findByText("1–20");
  await userEvent.click(canvas.getByRole("button", { name: /agrupar/i }));
  // A field of «Group by» is a toggle (`aria-pressed`); a column header has the same name.
  for (const campo of campos)
    await userEvent.click(await page.findByRole("button", { name: campo, pressed: false }));
  await userEvent.keyboard("{Escape}");
}

/** The last grouped question the server got. */
const agrupado = () =>
  [...pedidos].reverse().find((one) => one.criteria.grouping?.group_by?.length)?.criteria
    .grouping?.group_by;

export const PorEstado: Story = {
  render: () => <Facturas />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await agruparPor(canvasElement, "Estado");
    // Counted by the server over all 64 invoices: 22 paid, though the page held 20 rows.
    const pagadas = await canvas.findByRole("button", { name: /Pagada.*22/ });
    await expect(canvas.getByRole("button", { name: /Borrador.*11/ })).toBeVisible();
    await expect(canvas.getByText(/4 grupos · 64 registros/)).toBeVisible();
    await expect(agrupado()).toEqual([{ field: "state" }]);
    // A group starts closed: its rows are read when it is opened, with its own criteria.
    await expect(canvas.queryByText("F-2026-0003")).toBeNull();
    await userEvent.click(pagadas);
    await expect(await canvas.findByText("F-2026-0003")).toBeVisible();
    const leido = pedidos.at(-1)!.criteria;
    await expect(JSON.stringify(leido.selection)).toContain('"paid"');
    await expect(leido.grouping).toBeUndefined();
  },
};

/**
 * The same grouping over HTTP — `restTransport` against sincpro_framework's REST wire, whose
 * `Search` answers a grouping criteria on the SAME route with `groups` beside the records
 * (3.37.1; client-framework 2.2 reads them by name). Against the fake alone, «group by» once
 * passed every story and worked on no real screen.
 */
export const PorEstadoSobreRest: Story = {
  render: () => (
    <EscenarioRest>
      {({ calls }) => (
        <>
          <Facturas />
          <output data-testid="pedidos" hidden>
            {JSON.stringify(calls.map((call) => call.url))}
          </output>
        </>
      )}
    </EscenarioRest>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await agruparPor(canvasElement, "Estado");
    // The groups the server counted over all 64 — not the records it answered beside them.
    const pagadas = await canvas.findByRole("button", { name: /Pagada.*22/ });
    await expect(canvas.getByRole("button", { name: /Borrador.*11/ })).toBeVisible();
    await expect(canvas.getByText(/4 grupos · 64 registros/)).toBeVisible();
    // Asked on the list's own route, the grouping in its criteria.
    const urls = (): string[] =>
      JSON.parse(canvas.getByTestId("pedidos").textContent ?? "[]");
    await expect(
      urls().some((url) => url.startsWith("/v1/facturas?") && url.includes("group_by")),
    ).toBe(true);
    // A group opens with its own criteria, as on any wire.
    await userEvent.click(pagadas);
    await expect(await canvas.findByText("F-2026-0003")).toBeVisible();
  },
};

/** A backend that does not group: it answers a grouped question with its records. */
function SinAgrupar() {
  const transport = useMemo((): Transport => {
    const memory = memoryTransport(VENTAS, { latency: 30 });
    return {
      ...memory,
      read: (route, signal, options) => {
        const [path = route, query = ""] = route.split("?");
        const params = new URLSearchParams(query);
        const written = params.get("criteria");
        if (written !== null) {
          const { grouping: _, ...plain } = JSON.parse(written) as Criteria;
          params.set("criteria", JSON.stringify(plain));
        }
        return memory.read!(`${path}?${params.toString()}`, signal, options);
      },
    };
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  return (
    <GlobalContext operations={operations} metas={metasOfTables(VENTAS)} language="es">
      <Facturas />
    </GlobalContext>
  );
}

/**
 * Records answered to a grouped question are not groups: the list says it in its failed state,
 * never a table that falls over drawing piles without a count (web-ui left it to this package,
 * Sincpro-SRL/sincpro_web_ui#33).
 */
export const UnServidorQueNoAgrupa: Story = {
  render: () => <SinAgrupar />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await agruparPor(canvasElement, "Estado");
    await expect(await canvas.findByText(/no contestó con grupos/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /Pagada.*\d/ })).toBeNull();
  },
};

export const PorEstadoYMes: Story = {
  render: () => <Facturas />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("1–20");
    await userEvent.click(canvas.getByRole("button", { name: /agrupar/i }));
    await userEvent.click(
      await page.findByRole("button", { name: "Estado", pressed: false }),
    );
    // A date unfolds into its cuts.
    await userEvent.click(await page.findByRole("button", { name: "Fecha" }));
    await userEvent.click(await page.findByRole("button", { name: /^Mes$/, pressed: false }));
    await userEvent.keyboard("{Escape}");
    // Each level is the first level of its own question (sincpro_framework#391): the states
    // first, a page of them; the months of a state when it opens.
    await expect(await canvas.findByRole("button", { name: /Pagada.*22/ })).toBeVisible();
    await expect(agrupado()).toEqual([{ field: "state" }]);
    await expect(canvas.queryAllByRole("button", { name: /2026/ })).toHaveLength(0);
    // Opening a state asks its months — with the state's own criteria — each with its count.
    await userEvent.click(canvas.getByRole("button", { name: /Pagada.*22/ }));
    const meses = await canvas.findAllByRole("button", { name: /2026/ });
    await expect(meses.length).toBeGreaterThan(0);
    await expect(agrupado()).toEqual([{ field: "invoice_date", grain: "month" }]);
    const mesesDePagadas = [...pedidos]
      .reverse()
      .find((one) => one.criteria.grouping?.group_by?.length)!.criteria;
    await expect(JSON.stringify(mesesDePagadas.selection)).toContain('"paid"');
  },
};

const pagadas = FACTURAS.filter((one) => one.state === "paid");
/** As the server adds up exact numbers: with the decimals they have. */
const totalPagadas = pagadas
  .reduce((sum, one) => sum + Number(one.amount_total), 0)
  .toFixed(2);

function FacturasPorEstado() {
  return (
    <EntityList
      entity={porEstado}
      pageSize={20}
      columns={["number", "customer", "state", "amount_total"]}
    />
  );
}

const porEstado = defineList(facturas, {
  id: "por-estado",
  title: "Facturas por estado",
  groupBy: [{ field: "state" }],
});

/** A group says how MUCH, not only how many: «Pagada · 22 · Total …», summed by the server over
 *  every invoice of the state — the figure the model computes (`amount_total`, read-only). */
export const CadaGrupoConSuTotal: Story = {
  render: () => <FacturasPorEstado />,
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const total = `Total ${textOf(facturaMeta, "amount_total", totalPagadas, "es")}`;
    await expect(await canvas.findByText(total)).toBeVisible();
    // The count beside it is every paid invoice too, not the page.
    await expect(canvas.getByText(String(pagadas.length))).toBeVisible();
  },
};

/** The same invoices; this screen offers «Group by» the payment and the state, in that order. */
function FacturasPorPagoYEstado() {
  const collection = useCollection(facturas.collection, { pageSize: 20 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "customer", "state", "amount_total"]}
      // @ts-expect-error — the model has no «correlation»: it does not compile, nor is it offered
      groupable={["payment", "state", "correlation"]}
    />
  );
}

/** A to-one and one step into it are offered; a to-many is not. The group itself is not opened
 *  here: the in-memory store refuses a relation, and the database is what answers it. */
export const PorClienteYPorSuCiudad: Story = {
  render: () => <Facturas />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("1–20");
    await userEvent.click(canvas.getByRole("button", { name: /agrupar/i }));
    const named = (label: string) => (accessible: string) => accessible === label;
    await waitFor(() =>
      expect(page.getByRole("button", { name: named("Cliente") })).toBeVisible(),
    );
    await expect(page.getByRole("button", { name: named("Cliente › Ciudad") })).toBeVisible();
    await expect(page.queryByRole("button", { name: named("Líneas") })).toBeNull();
  },
};

export const SoloLosCamposQueLaPantallaNombra: Story = {
  render: () => <FacturasPorPagoYEstado />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("1–20");
    await userEvent.click(canvas.getByRole("button", { name: /agrupar/i }));
    const pago = await page.findByRole("button", { name: "Forma de pago", pressed: false });
    const estado = page.getByRole("button", { name: "Estado", pressed: false });
    // In the screen's order; a field it did not name — the date — is not offered, and a name
    // the model does not have is not either.
    await expect(
      pago.compareDocumentPosition(estado) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await expect(page.queryByRole("button", { name: "Fecha", pressed: false })).toBeNull();
    await expect(page.queryByRole("button", { name: "correlation" })).toBeNull();
  },
};

/** How the set is grouped is a facet of the bar (#86): «⧉ Estado» on its left, as the filters
 *  are on its right — a grouped list never looks ungrouped. Removing the chain ungroups it. */
export const ElAgrupadoSeVeEnLaBarra: Story = {
  render: () => <FacturasPorEstado />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cadena = await canvas.findByRole("group", { name: /agrupado por Estado/i });
    await expect(cadena).toBeVisible();
    // The piles are there, then the × of the chain takes them away.
    await canvas.findAllByText(/^Total /);
    await userEvent.click(within(cadena).getByRole("button", { name: "Dejar de agrupar" }));
    await waitFor(() =>
      expect(canvas.queryByRole("group", { name: /agrupado por/i })).toBeNull(),
    );
    await waitFor(() => expect(canvas.queryAllByText(/^Total /)).toHaveLength(0));
  },
};

const conFiltrosDeEstado = defineList(facturas, {
  id: "con-filtros-de-estado",
  title: "Facturas",
  filters: [
    {
      id: "borradores",
      label: "Borradores",
      group: "state",
      selection: { field: "state", operator: "=", value: "draft" },
    },
    {
      id: "publicadas",
      label: "Publicadas",
      group: "state",
      selection: { field: "state", operator: "=", value: "posted" },
    },
  ],
});

const pedidosDeFiltros: { route: string; criteria: Criteria }[] = [];

/** Two named filters of one `group` ADD UP (#86, web-ui #82): one chip «Borradores o
 *  Publicadas», and the server is asked for either — not for an invoice that is both. */
export const LosFiltrosDeUnGrupoSeSuman: Story = {
  render: function Render() {
    return (
      <EntityList
        entity={conFiltrosDeEstado}
        pageSize={20}
        columns={["number", "customer", "state", "amount_total"]}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario
        tables={VENTAS}
        observe={(route, criteria) => pedidosDeFiltros.push({ route, criteria })}
      >
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("1–20");
    await userEvent.click(canvas.getByRole("button", { name: /agrupar/i }));
    await userEvent.click(await page.findByRole("button", { name: "Borradores" }));
    await userEvent.click(await page.findByRole("button", { name: "Publicadas" }));
    await expect(await canvas.findByText("Borradores o Publicadas")).toBeVisible();
    await waitFor(() => {
      const ultimo = pedidosDeFiltros.at(-1)?.criteria.selection as { any?: unknown[] };
      return expect(ultimo?.any).toHaveLength(2);
    });
  },
};

/** Grouped from the bar, the builder opens WITH the grouping — not blank of it — and the levels
 *  it is applied with are the list's: taken out there, the list is no longer grouped. */
export const ElConstructorAbreConLoAgrupado: Story = {
  render: () => <Facturas />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await agruparPor(canvasElement, "Estado");
    await canvas.findByRole("button", { name: /Pagada.*22/ });
    await userEvent.click(await canvas.findByRole("button", { name: /Filtrar/ }));
    await userEvent.click(await page.findByRole("button", { name: /Búsqueda avanzada/ }));
    const dialog = within(
      await page.findByRole("dialog", { name: "Constructor de criteria" }),
    );
    // The dialog animates in: the × is in the document before it is shown.
    const quitar = await dialog.findByLabelText("quitar el nivel Estado");
    await waitFor(() => expect(quitar).toBeVisible());
    await userEvent.click(quitar);
    await userEvent.click(dialog.getByRole("button", { name: "Aplicar" }));
    await waitFor(() =>
      expect(canvas.queryByRole("button", { name: /Pagada.*22/ })).toBeNull(),
    );
    await expect(await canvas.findByText("1–20")).toBeVisible();
  },
};
