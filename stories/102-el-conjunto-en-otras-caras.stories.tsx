import { defineCollection, field } from "@sincpro/client-framework";
import { comparisonOf } from "@sincpro/client-framework/collections";
import { GlobalContext } from "@sincpro/client-framework/react";
import type { Meta as ModelMeta } from "@sincpro/criteria";
import {
  CollectionList,
  EntityList,
  numberTextOf,
  useCollection,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";
import {
  type Cliente,
  clienteMeta,
  CLIENTES,
  type Factura,
  facturaMeta,
  FACTURAS,
  facturas,
  VENTAS,
} from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/102 · El conjunto en otras caras",
  parameters: {
    docs: {
      description: {
        component:
          'Las caras de catálogo de web-ui —cola, comparar, revisar, calendario, Gantt, planificación, mapa, plano— se ofrecen sobre **el mismo conjunto**: la misma búsqueda, el mismo orden, la misma página, la misma selección. El framework nombra campos (`queue={{ category: "state" }}`) y web-ui recibe las funciones. En una cola, el primero de cada carril es el primero que mandó el servidor. El calendario y la planificación consultan el periodo visible con `range`. El Gantt dibuja la página. El mapa carga Leaflet sólo si se mira y si está instalado.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

const COLUMNAS = ["number", "customer_name", "state", "amount_total"] as const;

export const ColaPorEstado: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 12 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={COLUMNAS}
        views={["table", "queue"]}
        queue={{ category: "state", numbered: true }}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS} latency={40}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText(/^F-2026-\d{4}$/);
    await userEvent.click(canvas.getByLabelText("Cola"));
    const cola = await canvas.findByRole("heading", { name: "Borrador" });
    const carril = cola.closest("[data-ui='record-queue.lane']")!;
    await expect(within(carril as HTMLElement).getByText(/en esta página/)).toBeVisible();
    // The first of the lane is the first the list holds: numbered 1, in the server's order.
    await expect(within(carril as HTMLElement).getByText("1")).toBeVisible();
    await expect(
      within(carril as HTMLElement).getAllByText(/^F-2026-\d{4}$/).length,
    ).toBeGreaterThan(0);
  },
};

export const CompararLasElegidas: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 8 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={COLUMNAS}
        views={["table", "compare"]}
        compare={{
          delta: ["amount_total"],
          widgets: {
            amount_total: {
              summary: (items) => {
                const stats = comparisonOf(items.map((item) => item.amount_total));
                return stats && `Promedio · ${numberTextOf(stats.avg.toString(), "es")}`;
              },
            },
          },
          best: { amount_total: "max" },
        }}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS} latency={40}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText(/^F-2026-\d{4}$/);
    const boxes = await canvas.findAllByRole("checkbox");
    await userEvent.click(boxes[1]!);
    await userEvent.click(boxes[2]!);
    await userEvent.click(canvas.getByLabelText("Comparar"));
    await expect(await canvas.findByText("Campo")).toBeVisible();
    await expect(canvas.getByText("Promedio · 1454,00")).toBeVisible();
    await expect(canvas.getByText(/−?34,96%/)).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /Fija/ }));
    await expect(canvas.getByText(/53,75%/)).toBeVisible();
    await expect(canvas.getAllByText(/^F-2026-\d{4}$/).length).toBe(2);
  },
};

export const SeleccionFueraDePagina: Story = {
  ...CompararLasElegidas,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText(/^F-2026-\d{4}$/);
    const boxes = await canvas.findAllByRole("checkbox");
    await userEvent.click(boxes[1]!);
    await userEvent.click(boxes[2]!);
    await userEvent.click(canvas.getByLabelText("Comparar"));
    await userEvent.click(await canvas.findByText(/Elegir los 64/));
    await expect(await canvas.findByText(/64.*12/)).toBeVisible();
    await expect(canvas.queryByText("Mejor")).toBeNull();
  },
};

export const RevisarLaPagina: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 6 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={COLUMNAS}
        views={["table", "review"]}
        review
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS} latency={40}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const primera = (await canvas.findAllByText(/^F-2026-\d{4}$/))[0]!.textContent!;
    await userEvent.click(canvas.getByLabelText("Revisar"));
    await expect(await canvas.findByText(/1 de 6/)).toBeVisible();
    await expect(canvas.getAllByText(primera).length).toBe(1);
    await userEvent.click(canvas.getByRole("button", { name: "Saltar" }));
    await waitFor(() => expect(canvas.getByText(/2 de 6/)).toBeVisible());
    await userEvent.click(canvas.getByRole("button", { name: "Deshacer salto" }));
    await expect(canvas.getByText(/1 de 6/)).toBeVisible();
  },
};

export const EnElTiempo: Story = {
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 8 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={COLUMNAS}
        views={["table", "timeline", "calendar", "gantt"]}
        timeline={{
          range: true,
          options: { defaultDate: new Date(2026, 1, 12), defaultScale: "month" },
          start: "invoice_date",
          end: "due_date",
          row: "customer_name",
        }}
        calendar={{
          range: true,
          options: { date: new Date(2026, 1, 12) },
          start: "invoice_date",
          end: "due_date",
        }}
        gantt={{ start: "invoice_date", end: "due_date" }}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS} latency={40}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText(/^F-2026-\d{4}$/);
    await userEvent.click(canvas.getByLabelText("Planificación"));
    // February is outside the first page. Leaving the timeline removes only the period.
    await expect(await canvas.findByRole("button", { name: /F-2026-0014/ })).toBeVisible();
    await userEvent.click(canvas.getByLabelText("Tabla"));
    await expect(await canvas.findByText("F-2026-0064")).toBeVisible();
  },
};

/** The list says which fields place a record in time; the face written, how it opens. */
function EnFebrero() {
  const collection = useCollection(facturas.collection, { pageSize: 8 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      timeline={{
        range: true,
        start: "invoice_date",
        end: "due_date",
        row: "customer_name",
      }}
    >
      <EntityList.Bar />
      <EntityList.Timeline
        options={{ defaultDate: new Date(2026, 1, 12), defaultScale: "month" }}
      />
    </EntityList>
  );
}

/** **Lo que dice la cara se suma a lo que dice la lista.** Una cara escrita como parte completa lo
 *  que la lista ya pidió de ella, y donde las dos hablan gana la parte. */
export const LoQueDiceLaCara: Story = {
  render: () => <EnFebrero />,
  decorators: [
    (Story) => (
      <Escenario tables={VENTAS} latency={40}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // It opens in February, where the part said: this month has no invoice.
    await expect(await canvas.findByRole("button", { name: /F-2026-0014/ })).toBeVisible();
  },
};

/** Three of February: two customers' and one of nobody yet. */
const DE_FEBRERO: Partial<Factura>[] = [
  { number: "F-2026-9001", customer_id: "c1", customer: { id: "c1", name: "Globex" } },
  { number: "F-2026-9002", customer_id: "c2", customer: { id: "c2", name: "Umbrella" } },
  { number: "F-2026-9003", customer_id: "", customer: undefined },
].map((factura) => ({
  ...FACTURAS[0]!,
  ...factura,
  invoice_date: "2026-02-10",
  due_date: "2026-02-14",
}));

function PorCliente() {
  const collection = useCollection(facturas.collection, { pageSize: 8 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={COLUMNAS}
      views={["table", "queue", "timeline"]}
      queue={{ category: "customer" }}
      timeline={{
        options: { defaultDate: new Date(2026, 1, 12), defaultScale: "month" },
        start: "invoice_date",
        end: "due_date",
        row: "customer_id",
      }}
    />
  );
}

export const PorQuienEs: Story = {
  render: () => <PorCliente />,
  decorators: [
    (Story) => (
      <Escenario
        tables={{ "/facturas": { meta: facturaMeta, rows: DE_FEBRERO } }}
        latency={40}
      >
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("F-2026-9001");
    // By either name of the relation, a lane is the customer: its name, never its key.
    await userEvent.click(canvas.getByLabelText("Cola"));
    await expect(await canvas.findByRole("heading", { name: "Globex" })).toBeVisible();
    await expect(canvas.getByRole("heading", { name: "Umbrella" })).toBeVisible();
    // The one of nobody waits in a lane of its own.
    const sinCliente = canvas
      .getByRole("heading", { name: "Sin valor" })
      .closest<HTMLElement>("[data-ui='record-queue.lane']")!;
    await expect(within(sinCliente).getByText("F-2026-9003")).toBeVisible();
    // The timeline draws the rows it is given: that one used to be nowhere.
    await userEvent.click(canvas.getByLabelText("Planificación"));
    await expect(await canvas.findByText("Globex")).toBeVisible();
    await expect(canvas.queryByText("c1")).toBeNull();
    await expect(canvas.getByRole("button", { name: /F-2026-9003/ })).toBeVisible();
  },
};

type Sede = Cliente & { lat: number; lng: number; x: number; y: number };

const sedeMeta: ModelMeta = {
  ...clienteMeta,
  name: { default: "Sedes" },
  fields: {
    ...clienteMeta.fields,
    lat: field.number({ label: "Latitud" }),
    lng: field.number({ label: "Longitud" }),
    x: field.number({ label: "X" }),
    y: field.number({ label: "Y" }),
  },
};

const SEDES: Sede[] = CLIENTES.map((cliente, i) => ({
  ...cliente,
  lat: -17.78 + i * 0.02,
  lng: -63.18 + i * 0.02,
  x: 10 + i * 10,
  y: 20 + (i % 3) * 15,
}));

const sedes = defineCollection<Sede>({ meta: sedeMeta, rows: SEDES });
const sedesDelServidor = restEntity<Sede>("ventas:sede", { list: "/sedes" });

const PLANO =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#e8eef4"/><rect x="40" y="40" width="240" height="160" fill="#fff" stroke="#334"/><rect x="320" y="80" width="260" height="200" fill="#fff" stroke="#334"/></svg>',
  );

export const EnElMapaYElPlano: Story = {
  render: function Render() {
    const collection = useCollection(sedesDelServidor.collection, { pageSize: 8 });
    return (
      <EntityList
        entity={sedesDelServidor}
        collection={collection}
        columns={["name", "city"]}
        views={["table", "map", "plan"]}
        map={{ lat: "lat", lng: "lng" }}
        plan={{ image: PLANO, label: "Planta", x: "x", y: "y" }}
      />
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={{ "/sedes": { meta: sedeMeta, rows: SEDES } }} latency={40}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const sede = "Agroindustrial Chiquitano";
    await canvas.findByText(sede);
    await userEvent.click(canvas.getByLabelText("Mapa"));
    // Pins name the record on the marker, not as text in the page. lat/lng placed every
    // record of the page: none waits in the unplaced list.
    await expect(await canvas.findByRole("application", { name: "Mapa" })).toBeVisible();
    await expect(canvas.queryByText(/Arrastr/)).toBeNull();
    await userEvent.click(canvas.getByLabelText("Plano"));
    await expect(await canvas.findByRole("button", { name: sede })).toBeVisible();
  },
};

/** **Mover el mapa pide lo que queda a la vista**, y no solo lo que trajo la página. */
export const ElMapaPideLoQueMuestra: Story = {
  render: function Render() {
    const collection = useCollection(sedes, { pageSize: 8 });
    return (
      <>
        <CollectionList
          collection={collection}
          columns={["name", "city"]}
          views={["map", "table"]}
          map={{
            lat: "lat",
            lng: "lng",
            bounds: ({ south, north, west, east }) => ({
              all: [
                ["lat", "between", [south, north]],
                ["lng", "between", [west, east]],
              ],
            }),
          }}
        />
        <output aria-label="Sedes">{collection.count?.value ?? 0} a la vista</output>
      </>
    );
  },
  decorators: [
    (Story) => (
      <GlobalContext language="es">
        <Story />
      </GlobalContext>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("application", { name: "Mapa" })).toBeVisible();
    const acercar = await canvas.findByRole("button", { name: "Zoom in" });
    const aLaVista = () =>
      Number.parseInt(canvas.getByRole("status", { name: "Sedes" }).textContent);
    const antes = aLaVista();
    await userEvent.click(acercar);
    await waitFor(() => expect(aLaVista()).toBeLessThan(antes));
    await expect(aLaVista()).toBeGreaterThan(0);
  },
};

export const Vencimientos: Story = {
  decorators: EnElTiempo.decorators,
  render: function Render() {
    const collection = useCollection(facturas.collection, { pageSize: 8 });
    return (
      <EntityList
        entity={facturas}
        collection={collection}
        columns={COLUMNAS}
        cells={{
          customer_name: (invoice) => <strong>Cliente · {invoice.customer_name}</strong>,
        }}
        views={["table", "gantt"]}
        gantt={{
          start: "invoice_date",
          end: "due_date",
          detail: "customer_name",
          options: {
            zoom: "week",
            preview: (invoice) => (
              <strong>
                {invoice.number} · {invoice.customer_name}
              </strong>
            ),
          },
        }}
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText(/^F-2026-/);
    await expect(canvas.getByText("Cliente · Lácteos del Valle")).toBeVisible();
    await userEvent.click(canvas.getByLabelText("Gantt"));
    await expect(await canvas.findByText("Lácteos del Valle")).toBeVisible();
    await userEvent.hover(canvas.getAllByText("F-2026-0064")[0]!);
    const preview = await within(document.body).findByRole("dialog", { name: "F-2026-0064" });
    await waitFor(() => expect(preview).toBeVisible());
    await expect(preview).toHaveTextContent("F-2026-0064 · Lácteos del Valle");
    await userEvent.keyboard("{Escape}");
  },
};
