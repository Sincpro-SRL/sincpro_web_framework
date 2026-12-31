import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  type DockedAction,
  entityView,
  ListScreen,
  RecordScreen,
  useListing,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Button, Dialog } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Users } from "lucide-react";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/85 · Una ficha sin fábrica",
  parameters: {
    docs: {
      description: {
        component:
          "Lo que una aplicación escribía con una fábrica de pantallas — diecisiete opciones y hooks pasados como datos — se escribe con `RecordScreen` y valores: su **etiqueta** (`tag`), cómo se llama uno **nuevo** (`creating`), lo que **cuelga** de él (`links`, los botones inteligentes de la barra), sus **acciones con su propio diálogo** (un `DockedAction`: el hook lo llama la pantalla, la raíz dibuja el diálogo) y **secciones** con su ayuda y un campo dibujado a su manera (`Fields hint controls`).",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The screen's own action, with its dialog: the screen calls the hook, never passes it. */
function useAvisarAlCliente(): DockedAction {
  const [abierto, setAbierto] = useState(false);
  return {
    action: { id: "avisar", label: "Avisar al cliente", onSelect: () => setAbierto(true) },
    dialog: (
      <Dialog open={abierto} title="Avisar al cliente" onClose={() => setAbierto(false)}>
        <p>Se enviará un aviso al cliente.</p>
        <Button role="primary" onClick={() => setAbierto(false)}>
          Enviar
        </Button>
      </Dialog>
    ),
  };
}

function FichaDeFactura() {
  const avisar = useAvisarAlCliente();
  return (
    <RecordScreen<Factura>
      entity={facturas}
      tag={(f) => (f.state === "draft" ? { label: "Por emitir", tone: "warn" } : null)}
      links={(f) => [
        { icon: Users, label: `Cliente ${f.customer.name}` },
        // Declared: the screen counts it and opens it — no hook of the application.
        {
          icon: FileText,
          label: "Facturas del cliente",
          list: facturas,
          where: { field: "customer_id", operator: "=", value: f.customer_id },
          title: f.customer.name,
        },
      ]}
      actions={() => [avisar]}
    >
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Notices />
        <RecordScreen.Fields
          title="El cobro"
          hint="Cuándo vence y qué se anotó."
          names={["due_date", "notes"]}
          controls={{
            notes: (control) => <p>Nota propia: {String(control.value ?? "—")}</p>,
          }}
        />
        {/* One field that bears the section's name: said once. */}
        <RecordScreen.Fields title="Forma de pago" names={["payment"]} />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

function App({ start }: { start: ReturnType<typeof facturas.ref> }) {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, {
        operations,
        name: "Facturas",
        record: FichaDeFactura,
      }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={start}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

/** A draft invoice (i = 6: draft, cash). */
const BORRADOR = "F-2026-0007";

export const LoQueLaFabricaPedia: Story = {
  render: () => <App start={facturas.ref(BORRADOR)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Its tag, the screen's way.
    await expect(await canvas.findByText("Por emitir")).toBeVisible();
    // What hangs off it, in the rail.
    await expect(await canvas.findByText(/^Cliente /)).toBeVisible();
    // A related list declared: counted by the screen.
    const relacionadas = await canvas.findByRole("button", { name: /Facturas del cliente/ });
    await waitFor(() => expect(relacionadas.textContent).toMatch(/\d/));
    // A section with its words, and a field drawn the screen's way.
    // The section's words are web-ui's hint (read with the section, drawn on demand).
    await expect(canvas.getByText("Cuándo vence y qué se anotó.")).toBeInTheDocument();
    await expect(canvas.getByText(/^Nota propia:/)).toBeVisible();
    // A section of one field that bears its name does not name it twice.
    await expect(canvas.getAllByText("Forma de pago")).toHaveLength(1);
    // Its own action opens its own dialog, drawn by the root.
    await userEvent.click(await canvas.findByRole("button", { name: "Avisar al cliente" }));
    await waitFor(() =>
      expect(
        within(document.body).getByRole("dialog", { name: "Avisar al cliente" }),
      ).toBeVisible(),
    );
  },
};

function FichaNueva() {
  return <RecordScreen<Factura> entity={facturas} creating="Nueva factura" />;
}

function AppNueva() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, {
        operations,
        name: "Facturas",
        record: FichaNueva,
      }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.newRef()}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const UnaNuevaConSuNombre: Story = {
  render: () => <AppNueva />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Its heading and its tab — the crumb — say the screen's word, never «Factura · nuevo».
    await waitFor(() =>
      expect(canvas.getAllByText("Nueva factura").length).toBeGreaterThan(1),
    );
    await expect(canvas.queryByText(/· nuevo/)).toBeNull();
  },
};

/** The list says «new» in the business's words, with no action written by hand. */
function ListaDeFacturas() {
  return <ListScreen listing={useListing(facturas)} create="Nueva factura" />;
}

function AppLista() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, {
        operations,
        name: "Facturas",
        list: ListaDeFacturas,
      }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref()}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const UnaListaConSusPalabras: Story = {
  render: () => <AppLista />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("button", { name: /Nueva factura/ })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /^Nuevo$/ })).toBeNull();
  },
};

/** Customers served by sincpro_framework's `Edit` alone: no `create` route — a new one is created
 *  under the id the client mints. */
const clientesPorEdit = restEntity("ventas:cliente", {
  list: "/clientes",
  edit: "PUT /clientes/{id}/edit",
});

function ListaDeClientes() {
  return <ListScreen listing={useListing(clientesPorEdit)} create="Nuevo cliente" />;
}

function AppClientes() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(clientesPorEdit, {
        operations,
        name: "Clientes",
        list: ListaDeClientes,
      }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[clientesPorEdit]}
        start={clientesPorEdit.ref()}
        metas={{ [clientesPorEdit.key]: clienteMeta }}
      />
    </div>
  );
}

export const UnaListaQueCreaPorEdit: Story = {
  render: () => <AppClientes />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // No `create` route: the list offers «new» all the same — its record creates through `Edit`.
    await expect(await canvas.findByRole("button", { name: /Nuevo cliente/ })).toBeVisible();
  },
};
