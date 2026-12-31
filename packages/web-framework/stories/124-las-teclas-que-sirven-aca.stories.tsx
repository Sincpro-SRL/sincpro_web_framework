import { memoryTransport, type ResourceRef, restOperations } from "@sincpro/client-framework";
import { useWorkspace } from "@sincpro/web-composer";
import { PAGE } from "@sincpro/web-composer/domain";
import { entityView, UserWorkspace } from "@sincpro/web-framework";
import { Button, type ShortcutGroup } from "@sincpro/web-ui";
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
          "Quien carga cuarenta facturas por día trabaja con el teclado, y las teclas se descubrían por casualidad. **«?» las dice** en cualquier pantalla de la aplicación (`UserWorkspace`): las de esa pantalla —se leen de lo que está puesto, así que nunca se ofrece una que no hace nada—, las del espacio de trabajo y las propias de la aplicación (`shortcuts`). «Cerrar el panel» aparece cuando hay un panel que cerrar. Con el cursor en un campo, «?» es una letra más: ahí es Ctrl+/ (⌘/ en Mac). Y **la tecla es de donde se está escribiendo**: con dos registros a la vista respondía siempre el último que se abrió —⌘S en la factura guardaba la de al lado—, y con un registro abierto encima, sin tocar, ⌘S guardaba a medias el de abajo.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const PROPIAS: readonly ShortcutGroup[] = [
  { title: "Ventas", shortcuts: [{ label: "Facturar el pedido", keys: "Alt+F" }] },
];

/** Lo que se guardó: el registro de cada guardado. */
const guardados: string[] = [];

function App({
  abre = LISTA,
  alLado,
  encima,
  vistazo,
  shortcuts,
}: {
  abre?: ResourceRef;
  alLado?: ResourceRef;
  /** Se abre en una ventana sobre lo que se está mirando, con el botón de arriba. */
  encima?: ResourceRef;
  /** Se mira en un vistazo, sin dejar la página, con el botón de arriba. */
  vistazo?: ResourceRef;
  shortcuts?: readonly ShortcutGroup[] | false;
}) {
  const servidor = useMemo(servidorVentas, []);
  const operations = useMemo(
    () =>
      restOperations(
        memoryTransport(servidor.tables, {
          handle: (method, path, body) => {
            if (method === "PUT") guardados.push(path.split("/")[2] ?? "");
            return servidor.handle(method, path, body);
          },
        }),
      ),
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
    workspace.push(abre);
    if (alLado !== undefined) workspace.openPanel(alLado);
  }, [workspace, abre, alLado]);
  return (
    <>
      {encima === undefined ? null : (
        <Button onClick={() => workspace.openModal(PAGE, encima)}>Mirar la otra</Button>
      )}
      {vistazo === undefined ? null : (
        <Button onClick={() => workspace.peek(vistazo)}>Darle un vistazo</Button>
      )}
      <UserWorkspace
        workspace={workspace}
        operations={operations}
        views={views}
        entities={[facturas, clientes]}
        metas={metasOfTables(servidor.tables)}
        shortcuts={shortcuts}
      />
    </>
  );
}

const LISTA = facturas.ref();
const FACTURA = facturas.ref("F-2026-0001");
const OTRA = facturas.ref("F-2026-0004");

/** La tecla de mando de este teclado. */
const MANDO = /mac/i.test(navigator.platform) ? "Meta" : "Control";
const guardar = () => userEvent.keyboard(`{${MANDO}>}s{/${MANDO}}`);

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

/** Dos facturas a la vista, las dos con algo escrito: ⌘S guarda la que se está escribiendo. */
export const GuardaLaQueSeEstaEscribiendo: Story = {
  render: () => <App abre={FACTURA} alLado={OTRA} />,
  play: async ({ canvasElement }) => {
    guardados.length = 0;
    const canvas = within(canvasElement);
    const notaDe = async (factura: string) => {
      const titulo = await canvas.findByRole("heading", { level: 1, name: factura });
      return within(titulo.closest("article")!).findByRole("textbox", { name: /^Nota/ });
    };
    const deLaPagina = await notaDe("F-2026-0001");
    const deAlLado = await notaDe("F-2026-0004");
    await userEvent.type(deLaPagina, "la de la página");
    await userEvent.type(deAlLado, "la de al lado");
    await userEvent.click(deLaPagina);
    await guardar();
    await waitFor(() => expect(guardados).toEqual(["F-2026-0001"]));
    await userEvent.click(deAlLado);
    await guardar();
    await waitFor(() => expect(guardados).toEqual(["F-2026-0001", "F-2026-0004"]));
  },
};

/** Con el cursor en ningún lado, la tecla es del que se está mirando, no del último que se abrió. */
export const GuardaElQueSeEstaMirando: Story = {
  render: () => <App abre={FACTURA} alLado={OTRA} />,
  play: async ({ canvasElement }) => {
    guardados.length = 0;
    const canvas = within(canvasElement);
    const notaDe = async (factura: string) => {
      const titulo = await canvas.findByRole("heading", { level: 1, name: factura });
      return within(titulo.closest("article")!).findByRole("textbox", { name: /^Nota/ });
    };
    const deLaPagina = await notaDe("F-2026-0001");
    const deAlLado = await notaDe("F-2026-0004");
    await userEvent.type(deLaPagina, "la de la página");
    // La de al lado es la última en tener algo que guardar; se vuelve a mirar la página.
    await userEvent.type(deAlLado, "la de al lado");
    await userEvent.click(deLaPagina);
    deLaPagina.blur();
    await guardar();
    await waitFor(() => expect(guardados).toEqual(["F-2026-0001"]));
  },
};

/** Con otro registro encima, sin tocar, ⌘S no guarda el que quedó abajo a medio escribir. */
export const ElDeAbajoNoResponde: Story = {
  render: () => <App abre={FACTURA} encima={OTRA} />,
  play: async ({ canvasElement }) => {
    guardados.length = 0;
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: /^Nota/ }), "a medias");
    await userEvent.click(canvas.getByRole("button", { name: "Mirar la otra" }));
    const ventana = await canvas.findByRole("dialog");
    await within(ventana).findByRole("heading", { level: 1, name: "F-2026-0004" });
    await guardar();
    // Tampoco con el foco en ningún lado: se mira la ventana, no lo de abajo.
    (document.activeElement as HTMLElement).blur();
    await guardar();
    await new Promise((listo) => setTimeout(listo, 300));
    await expect(guardados).toEqual([]);
    await userEvent.click(within(ventana).getByRole("button", { name: /Cerrar/ }));
    await waitFor(() => expect(canvas.queryByRole("dialog")).toBeNull());
    await guardar();
    await waitFor(() => expect(guardados).toEqual(["F-2026-0001"]));
  },
};

/** Lo mismo con un vistazo: sus teclas son suyas, no de la página que quedó a medio escribir. */
export const ElVistazoNoGuardaLaPagina: Story = {
  render: () => <App abre={FACTURA} vistazo={OTRA} />,
  play: async ({ canvasElement }) => {
    guardados.length = 0;
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    await userEvent.type(await canvas.findByRole("textbox", { name: /^Nota/ }), "a medias");
    await userEvent.click(canvas.getByRole("button", { name: "Darle un vistazo" }));
    const vistazo = await pagina.findByRole("complementary", { name: "Vista previa" });
    await within(vistazo).findByRole("heading", { name: "F-2026-0004" });
    // En su marco, sin nada escrito en él.
    within(vistazo).getByRole("button", { name: "Abrir como página" }).focus();
    await guardar();
    await new Promise((listo) => setTimeout(listo, 300));
    await expect(guardados).toEqual([]);
  },
};
