import { memoryTransport, restOperations } from "@sincpro/client-framework";
import { openedBy } from "@sincpro/client-framework/entities";
import { useCrumbs, useWorkspace, type ViewProps } from "@sincpro/web-composer";
import {
  entityView,
  factsOf,
  ListScreen,
  Refused,
  useCollection,
  useRecord,
  useRecordInWorkspace,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Button, Record, Skeleton } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/11 · Una aplicación entera",
  parameters: {
    docs: {
      description: {
        component:
          "`UserWorkspace` es el contexto de la aplicación en un solo lugar: el transporte, el idioma de las tres tablas de textos (web-ui, composer y framework), las metas ya conocidas, los avisos y el workspace con sus vistas, ⌘K y atajos. La aplicación sólo declara sus entidades (`entityView`) y escribe sus pantallas. Es una comodidad, no la única puerta: todo lo que monta se exporta.\n\n**La barra es de la aplicación** (`bar`): se dibuja arriba del workspace, dentro de los proveedores, y sus menús abren vistas por el workspace que la aplicación tiene en la mano (`workspace`, el `useWorkspace()` de composer).",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

const servidor = servidorVentas();
const transport = memoryTransport(servidor.tables, {
  latency: 120,
  handle: servidor.handle,
  draft: servidor.draft,
});
const operations = restOperations(transport);

function Facturas() {
  const collection = useCollection(facturas.collection, { paging: "more", pageSize: 20 });
  return (
    <ListScreen
      entity={facturas}
      collection={collection}
      selectable
      columns={["number", "customer", "state", "amount_total"]}
    />
  );
}

function Factura({ api, resource }: ViewProps) {
  const factura = useRecord(facturas.record, openedBy(resource));
  const crumbs = useCrumbs(api);
  useRecordInWorkspace(api, facturas, factura);
  if (factura.status === "loading") return <Skeleton rows={4} label="Cargando" />;
  if (factura.status === "failed")
    return <Refused error={factura.error} onRetry={factura.reload} />;
  return (
    <Record
      identity={{ title: factura.record.number, subtitle: factura.record.customer.name }}
    >
      <Record.Rail>
        {crumbs.length === 0 ? null : <Record.Crumbs crumbs={crumbs} />}
      </Record.Rail>
      <Record.Paper layout="horizontal">
        <Record.Facts
          fields={factsOf(
            factura.record,
            factura.meta,
            ["state", "invoice_date", "amount_total"],
            {
              locale: "es",
            },
          )}
        />
      </Record.Paper>
    </Record>
  );
}

function Clientes() {
  const collection = useCollection(clientes.collection);
  return <ListScreen entity={clientes} collection={collection} />;
}

function Cliente({ api, resource }: ViewProps) {
  const cliente = useRecord(clientes.record, openedBy(resource));
  useRecordInWorkspace(api, clientes, cliente);
  if (cliente.status !== "ready") return <Skeleton rows={3} label="Cargando" />;
  return (
    <Record identity={{ title: cliente.record.name, subtitle: cliente.record.tax_id }}>
      <Record.Paper layout="horizontal">
        <Record.Facts
          fields={factsOf(cliente.record, cliente.meta, ["city", "credit_limit"], {
            locale: "es",
          })}
        />
      </Record.Paper>
    </Record>
  );
}

const VIEWS = [
  entityView(facturas, {
    operations,
    name: "Facturas",
    meta: facturaMeta,
    list: Facturas,
    record: Factura,
  }),
  entityView(clientes, {
    operations,
    name: "Clientes",
    meta: clienteMeta,
    list: Clientes,
    record: Cliente,
  }),
];

export const FacturasYClientes: Story = {
  render: () => (
    <UserWorkspace
      operations={operations}
      transport={transport}
      views={VIEWS}
      start={facturas.ref()}
      metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("20 de 64");
    const [first] = await canvas.findAllByText(/^F-2026-\d{4}$/);
    const number = first?.textContent ?? "";
    await userEvent.click(first!);
    const heading = await canvas.findByRole("heading", { name: number });
    await waitFor(() => expect(heading).toBeVisible());
  },
};

export const ConLaBarraDeLaAplicacion: Story = {
  render: function Render() {
    const workspace = useWorkspace();
    return (
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={VIEWS}
        start={facturas.ref()}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
        workspace={workspace}
        bar={
          <nav aria-label="Aplicación" className="flex gap-2 p-2">
            <Button size="sm" role="ghost" onClick={() => workspace.push(clientes.ref())}>
              Ver clientes
            </Button>
          </nav>
        }
      />
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("20 de 64");
    await expect(canvas.queryByRole("columnheader", { name: /NIT/ })).toBeNull();
    // A menu of the app's own bar opens a view of the workspace.
    await userEvent.click(canvas.getByRole("button", { name: "Ver clientes" }));
    await expect(await canvas.findByRole("columnheader", { name: /NIT/ })).toBeVisible();
  },
};
