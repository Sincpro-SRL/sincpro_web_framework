import { memoryTransport, restOperations } from "@sincpro/client-framework";
import { entityView, UserWorkspace } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { productoMeta } from "./support/contactos";
import { PEDIDO, pedidoMeta, pedidos, productos, servidorPedidos } from "./support/pedidos";

const meta: Meta = {
  title: "Casos de uso/84 · Agregar varios como líneas",
  parameters: {
    docs: {
      description: {
        component:
          "«Agregar 3 productos» eran 3 líneas escritas de a una. «Agregar varios…», bajo las líneas de un pedido, abre la lista de productos **para elegir varios** (la misma que usa un many2many) y agrega **una línea nueva por cada uno elegido**, con su producto puesto y lo demás como lo pone «Agregar una línea». Es el many2one de la línea que una persona escribe — o el que la pantalla nombre (`look.addMany`).",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

function App() {
  const transport = useMemo(() => {
    const servidor = servidorPedidos();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(pedidos, { operations, name: "Pedidos" }),
      entityView(productos, { operations, name: "Productos" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[pedidos, productos]}
        start={pedidos.ref(PEDIDO)}
        metas={{ [pedidos.key]: pedidoMeta, [productos.key]: productoMeta }}
      />
    </div>
  );
}

export const UnaLineaPorCadaUnoElegido: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("1 línea")).toBeVisible();
    await userEvent.click(await canvas.findByRole("button", { name: "Agregar varios…" }));
    const elegir = within(await canvas.findByRole("dialog", { name: /Productos/ }));
    // A row press ticks: several are chosen before anything is added.
    await userEvent.click(await elegir.findByText("Fierro 12 mm"));
    await userEvent.click(elegir.getByText("Pintura látex"));
    await userEvent.click(await elegir.findByRole("button", { name: "Agregar (2)" }));
    // One new line per product, after the one that was there, each naming its product.
    await expect(await canvas.findByText("3 líneas")).toBeVisible();
    await expect(
      (await canvas.findAllByRole("cell", { name: "Fierro 12 mm" }))[0],
    ).toBeVisible();
    await expect(canvas.getAllByRole("cell", { name: "Pintura látex" })[0]).toBeVisible();
    // Unsaved work, like any line added by hand.
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Guardar" })).toBeVisible(),
    );
  },
};
