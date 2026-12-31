import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  Action,
  entityView,
  ListScreen,
  useActionWindow,
  useListing,
  UserWorkspace,
  useScreenListing,
} from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { colegiados, PADRON } from "./support/colegiados";
import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/96 · La lista es la vista",
  parameters: {
    docs: {
      description: {
        component:
          "`ListScreen` es a una lista lo que `RecordScreen` es a una ficha: la lista que **es** la vista. Lee el espacio de trabajo de la vista en que se dibuja, así que la pantalla escribe solo lo suyo —qué lista, qué celdas, qué dice vacía—. Sus filas abren la ficha en el espacio de trabajo y su barra lleva las migas. `EntityList` sigue siendo la lista dentro de algo (las líneas de una factura), que no se vuelve la de la vista sin decirlo.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The whole list screen: no props, no `api` handed down. */
function Facturas() {
  return <ListScreen listing={useListing(facturas)} empty="Todavía no hay facturas." />;
}

/** The import's own window: it hands the file to the service and ends as done. */
function Importar() {
  const ventana = useActionWindow();
  return (
    <Button role="primary" size="sm" onClick={() => ventana.done()}>
      Importar la planilla
    </Button>
  );
}

/** How many times the list asked the server — a block of the application, by the list. */
function Lecturas() {
  const { status } = useScreenListing(facturas);
  const [veces, setVeces] = useState(0);
  useEffect(() => {
    if (status === "loading") setVeces((n) => n + 1);
  }, [status]);
  return <p data-testid="lecturas">Leída {veces} veces</p>;
}

/** The list with an action of its own: what its window did, the list reads again by itself. */
function FacturasConImportar() {
  return (
    <ListScreen listing={useListing(facturas)}>
      <ListScreen.Bar />
      <ListScreen.Table />
      <Lecturas />
      <ListScreen.Actions>
        <Action id="importar" label="Importar…">
          <Importar />
        </Action>
      </ListScreen.Actions>
    </ListScreen>
  );
}

function App({ conImportar = false }: { conImportar?: boolean }) {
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
        list: conImportar ? FacturasConImportar : Facturas,
      }),
      entityView(clientes, { operations, name: "Clientes" }),
    ],
    [operations, conImportar],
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

export const UnaListaSinProps: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // A row's name is the workspace's `RecordLink` — only a list that knows its view draws it.
    const nombre = await waitFor(() => {
      const enlace = canvasElement.querySelector<HTMLButtonElement>("tbody .sc-link-name");
      expect(enlace).not.toBeNull();
      return enlace!;
    });
    const numero = nombre.textContent ?? "";
    await userEvent.click(nombre);
    // The record opens in the workspace, where the list said.
    await expect(await canvas.findByRole("heading", { name: numero })).toBeVisible();
  },
};

export const LoQueHizoSuVentanaSeVuelveALeer: Story = {
  render: () => <App conImportar />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(document.body);
    const lecturas = await canvas.findByTestId("lecturas");
    await waitFor(() => expect(lecturas).toHaveTextContent("Leída 1 veces"));
    await userEvent.click(await canvas.findByRole("button", { name: "Importar…" }));
    await userEvent.click(await page.findByRole("button", { name: "Importar la planilla" }));
    // Done in its own window: the list asks the server again — what the window changed is read.
    await waitFor(() => expect(lecturas).toHaveTextContent("Leída 2 veces"));
    await expect(page.queryByRole("dialog")).toBeNull();
  },
};

/** A register created through a Command of its own name: the screen says it creates. */
function Padron() {
  return <ListScreen listing={useListing(colegiados)} create="Registrar colegiado" />;
}

function AppDelPadron() {
  const transport = useMemo(() => memoryTransport(PADRON, { latency: 20 }), []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [entityView(colegiados, { operations, name: "Colegiados", list: Padron })],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[colegiados]}
        start={colegiados.ref()}
      />
    </div>
  );
}

export const CreaQuienLoNombra: Story = {
  render: () => <AppDelPadron />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The entity declares no `create`: «Registrar colegiado» is there because the screen named it.
    await expect(
      await canvas.findByRole("button", { name: "Registrar colegiado" }),
    ).toBeVisible();
  },
};
