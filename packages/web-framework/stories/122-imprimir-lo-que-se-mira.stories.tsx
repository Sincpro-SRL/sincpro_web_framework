import { memoryTransport, type ResourceRef, restOperations } from "@sincpro/client-framework";
import { useWorkspace, type ViewSpec } from "@sincpro/web-composer";
import { entityView, UserWorkspace } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo } from "react";
import { expect, userEvent, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import { clientes, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/122 · Imprimir lo que se está mirando",
  parameters: {
    docs: {
      description: {
        component:
          "Ctrl+P en un espacio de trabajo sacaba una hoja en blanco: la página son cajas puestas una al lado de la otra y el papel no tiene cajas. Ahora sale **lo que la persona tiene en la mano** —el registro del panel que tocó último, no la lista de atrás—, entero, por más que haya que bajar para verlo. Vale para toda vista que abre la aplicación (`UserWorkspace`), también las que no son de una entidad, sin que la pantalla haga nada. Un botón propio imprime lo que quiera con `printElement` de web-ui.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** Una vista de la aplicación que no es de una entidad. */
const RESUMEN: ResourceRef = { domain: "ventas", kind: "resumen" };
const resumen: ViewSpec = {
  domain: RESUMEN.domain,
  kind: RESUMEN.kind,
  title: () => "Resumen",
  load: async () =>
    function Resumen() {
      return <h1 className="p-4 text-title">El resumen del día</h1>;
    },
};

function App({ inicio, alLado }: { inicio: ResourceRef; alLado: ResourceRef }) {
  const servidor = useMemo(servidorVentas, []);
  const operations = useMemo(
    () => restOperations(memoryTransport(servidor.tables, { handle: servidor.handle })),
    [servidor],
  );
  const views = useMemo(
    () => [
      entityView(facturas, { operations, name: "Facturas" }),
      entityView(clientes, { operations, name: "Clientes" }),
      resumen,
    ],
    [operations],
  );
  const workspace = useWorkspace();
  useEffect(() => {
    workspace.push(inicio);
    workspace.openPanel(alLado);
  }, [workspace, inicio, alLado]);
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        workspace={workspace}
        operations={operations}
        views={views}
        entities={[facturas, clientes]}
        metas={metasOfTables(servidor.tables)}
      />
    </div>
  );
}

/** Lo que llega al papel si se imprime ahora. No va adentro de un `waitFor`: marca la página, y
 *  la espera se repite con cada marca. */
async function enElPapel(): Promise<string> {
  await new Promise((listo) => setTimeout(listo, 50));
  window.dispatchEvent(new Event("beforeprint"));
  try {
    const [unico, ...otros] = document.querySelectorAll<HTMLElement>('[data-print="only"]');
    return otros.length > 0 ? "más de una" : (unico?.innerText ?? "todo");
  } finally {
    window.dispatchEvent(new Event("afterprint"));
  }
}

const FACTURA = facturas.ref("F-2026-0001");
const LISTA = facturas.ref();

export const SaleLaVistaEnLaMano: Story = {
  render: () => <App inicio={LISTA} alLado={FACTURA} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const registro = await canvas.findByRole("heading", { name: "F-2026-0001" });
    const lista = await canvas.findByRole("combobox", { name: "Buscar" });
    // Una que está en la lista y no en el panel.
    const otra = (await canvas.findAllByText(/^F-2026-\d{4}$/))
      .map((una) => una.textContent)
      .find((una) => una !== "F-2026-0001")!;
    await step("el registro del panel, que es lo último que se tocó", async () => {
      await userEvent.click(registro);
      const papel = await enElPapel();
      await expect(papel).toContain("F-2026-0001");
      await expect(papel).not.toContain(otra);
    });
    await step("la lista, cuando se vuelve a ella", async () => {
      await userEvent.click(lista);
      await expect(await enElPapel()).toContain(otra);
    });
    // Nada queda marcado en la página después de imprimir.
    await expect(
      document.querySelector('[data-print="only"], [data-print="path"]'),
    ).toBeNull();
  },
};

export const TambienLasQueNoSonDeUnaEntidad: Story = {
  render: () => <App inicio={RESUMEN} alLado={FACTURA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "F-2026-0001" });
    await userEvent.click(canvas.getByText("El resumen del día"));
    await expect((await enElPapel()).trim()).toBe("El resumen del día");
  },
};
