import { memoryTransport, restOperations } from "@sincpro/client-framework";
import { Composer, useWorkspace } from "@sincpro/web-composer";
import {
  defineAction,
  entityView,
  GlobalContext,
  PublishedActionsProvider,
  useWorkspaceViews,
  webUiSkin,
  WorkspaceShortcuts,
  WorkspaceViewsProvider,
} from "@sincpro/web-framework";
import { Button, ToastProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { enElPapel } from "./support/papel";
import { servidorVentas } from "./support/servidor";
import { clientes, type Factura, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/148 · Tu propio marco",
  parameters: {
    docs: {
      description: {
        component:
          "`UserWorkspace` es una comodidad, y está hecho de piezas públicas. Una aplicación con otro marco —su propio menú, el espacio de trabajo al lado de otra cosa— escribe las que quiere: `GlobalContext` dice quién contesta, `useWorkspaceViews` qué se puede abrir, `Composer` dónde se abre. Las pantallas hacen lo mismo que en `UserWorkspace`: ⌘K busca en el servidor de la aplicación y ofrece lo que ofrece la ficha que se mira, y Ctrl+P imprime esa ficha y no el marco.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const BORRADOR = "F-2026-0001";

/** What may be opened, and what may be done: written once, outside the shell. */
const VISTAS = [
  entityView(facturas, { name: "Facturas" }),
  entityView(clientes, { name: "Clientes" }),
];
const ACCIONES = [
  defineAction<Factura>(facturas, {
    id: "contabilidad.publicar",
    label: "Publicar",
    command: facturas.record.commands.confirmar,
    when: ["state", "=", "draft"],
    primary: true,
  }),
];

function MiMarco() {
  const { operations, metas } = useMemo(() => {
    const { tables, handle } = servidorVentas();
    return {
      operations: restOperations(memoryTransport(tables, { latency: 20, handle })),
      metas: metasOfTables(tables),
    };
  }, []);
  const workspace = useWorkspace();
  const registry = useWorkspaceViews(VISTAS);
  useEffect(() => workspace.start(facturas.ref(BORRADOR)), [workspace]);
  return (
    <GlobalContext
      operations={operations}
      entities={[facturas, clientes]}
      metas={metas}
      language="es"
    >
      <PublishedActionsProvider actions={ACCIONES}>
        <ToastProvider>
          <div className="flex h-dvh min-h-0 bg-ground">
            <nav aria-label="Mi aplicación" className="flex flex-col gap-2 p-3">
              <strong className="text-ink">Mi aplicación</strong>
              <Button role="ghost" onClick={() => workspace.push(facturas.ref())}>
                Facturas
              </Button>
              <Button role="ghost" onClick={() => workspace.push(clientes.ref())}>
                Clientes
              </Button>
            </nav>
            <WorkspaceViewsProvider value={registry}>
              <Composer workspace={workspace} registry={registry} skin={webUiSkin} />
            </WorkspaceViewsProvider>
          </div>
          <WorkspaceShortcuts workspace={workspace} />
        </ToastProvider>
      </PublishedActionsProvider>
    </GlobalContext>
  );
}

/** ⌘K, and what it offers. */
async function buscar(canvasElement: HTMLElement) {
  await userEvent.keyboard("{Meta>}k{/Meta}");
  const page = within(canvasElement.ownerDocument.body);
  return within(await page.findByRole("dialog", { name: "Paleta de comandos" }));
}

export const LaBusquedaOfreceLoDeLaFicha: Story = {
  render: () => <MiMarco />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("button", { name: "Publicar" });
    const paleta = await buscar(canvasElement);
    await userEvent.click(paleta.getByRole("option", { name: /^Publicar/ }));
    await waitFor(() => expect(canvas.getAllByText("Publicada").length).toBeGreaterThan(0));
  },
};

export const LaBusquedaEncuentraEnSuServidor: Story = {
  render: () => <MiMarco />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("button", { name: "Publicar" });
    const paleta = await buscar(canvasElement);
    await userEvent.type(paleta.getByRole("combobox"), "Globex");
    await userEvent.click(await paleta.findByRole("option", { name: /Globex Bolivia/ }));
    await expect(
      await canvas.findByRole("heading", { name: "Globex Bolivia" }),
    ).toBeInTheDocument();
  },
};

export const ElPapelLlevaLaFichaYNoElMarco: Story = {
  render: () => <MiMarco />,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByRole("button", { name: "Publicar" });
    const hoja = await enElPapel();
    await expect(hoja).toContain(BORRADOR);
    await expect(hoja).not.toContain("Mi aplicación");
  },
};
