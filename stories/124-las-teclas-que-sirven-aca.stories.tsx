import { memoryTransport, type ResourceRef, restOperations } from "@sincpro/client-framework";
import { useWorkspace } from "@sincpro/web-composer";
import { entityView, SincproApp } from "@sincpro/web-framework";
import type { ShortcutGroup } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import { clientes, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/124 · Las teclas que sirven acá",
  parameters: {
    docs: {
      description: {
        component:
          "Quien carga cuarenta facturas por día trabaja con el teclado, y las teclas se descubrían por casualidad. **«?» las dice** en cualquier pantalla de la aplicación (`SincproApp`): las de esa pantalla —se leen de lo que está puesto, así que nunca se ofrece una que no hace nada—, las del espacio de trabajo y las propias de la aplicación (`shortcuts`). «Cerrar el panel» aparece cuando hay un panel que cerrar. Con el cursor en un campo, «?» es una letra más: ahí es Ctrl+/ (⌘/ en Mac).",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const PROPIAS: readonly ShortcutGroup[] = [
  { title: "Ventas", shortcuts: [{ label: "Facturar el pedido", keys: "Alt+F" }] },
];

function App({
  alLado,
  shortcuts,
}: {
  alLado?: ResourceRef;
  shortcuts?: readonly ShortcutGroup[] | false;
}) {
  const servidor = useMemo(servidorVentas, []);
  const operations = useMemo(
    () => restOperations(memoryTransport(servidor.tables, { handle: servidor.handle })),
    [servidor],
  );
  const views = useMemo(
    () => [
      entityView(facturas, { operations, name: "Facturas" }),
      entityView(clientes, { operations, name: "Clientes" }),
    ],
    [operations],
  );
  const workspace = useWorkspace();
  useEffect(() => {
    workspace.push(LISTA);
    if (alLado !== undefined) workspace.openPanel(alLado);
  }, [workspace, alLado]);
  return (
    <SincproApp
      workspace={workspace}
      operations={operations}
      views={views}
      entities={[facturas, clientes]}
      metas={metasOfTables(servidor.tables)}
      shortcuts={shortcuts}
    />
  );
}

const LISTA = facturas.ref();
const FACTURA = facturas.ref("F-2026-0001");

/** Las teclas de un grupo de la ventana, por lo que hacen. */
const delGrupo = (ventana: HTMLElement, titulo: string) =>
  within(within(ventana).getByRole("region", { name: titulo }))
    .getAllByRole("term")
    .map((una) => una.textContent);

export const LasDeEstaPantalla: Story = {
  render: () => <App alLado={FACTURA} shortcuts={PROPIAS} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("heading", { name: "F-2026-0001" }));
    await step("con el panel en la mano, se puede cerrar", async () => {
      await userEvent.keyboard("?");
      const ventana = await pagina.findByRole("dialog");
      await expect(delGrupo(ventana, "En el espacio de trabajo")).toEqual([
        "Buscar y abrir",
        "Darle toda la ventana al panel",
        "Cerrar el panel",
        "Imprimir lo que se está mirando",
      ]);
      await expect(delGrupo(ventana, "Ventas")).toEqual(["Facturar el pedido"]);
    });
    await step("Escape cierra la ventana y no el panel", async () => {
      await userEvent.keyboard("{Escape}");
      await waitFor(() => expect(pagina.queryByRole("dialog")).toBeNull());
      await expect(canvas.getByRole("heading", { name: "F-2026-0001" })).toBeVisible();
    });
    await step("cerrado con su tecla, ya no se ofrece", async () => {
      await userEvent.keyboard("{Control>}{Shift>}{Backspace}{/Shift}{/Control}");
      await waitFor(() =>
        expect(canvas.queryByRole("heading", { name: "F-2026-0001" })).toBeNull(),
      );
      await userEvent.keyboard("?");
      const ventana = await pagina.findByRole("dialog");
      await expect(delGrupo(ventana, "En el espacio de trabajo")).toEqual([
        "Buscar y abrir",
        "Imprimir lo que se está mirando",
      ]);
    });
  },
};

/** Una aplicación que tiene su propia ayuda no la pide. */
export const SinLaVentana: Story = {
  render: () => <App shortcuts={false} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText(/^F-2026-/);
    await userEvent.keyboard("?");
    await new Promise((listo) => setTimeout(listo, 300));
    await expect(within(canvasElement.ownerDocument.body).queryByRole("dialog")).toBeNull();
  },
};
