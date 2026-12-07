import { memoryTransport, restOperations } from "@sincpro/client-framework";
import { entityView, ListScreen, SincproApp, useListing } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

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

function App() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, { operations, name: "Facturas", list: Facturas }),
      entityView(clientes, { operations, name: "Clientes" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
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
