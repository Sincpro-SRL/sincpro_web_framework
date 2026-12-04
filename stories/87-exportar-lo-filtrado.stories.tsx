import { memoryTransport, restOperations, type Transport } from "@sincpro/client-framework";
import type { ViewProps } from "@sincpro/web-composer";
import { EntityList, entityView, SincproApp, useListing } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/87 · Exportar lo filtrado",
  parameters: {
    docs: {
      description: {
        component:
          "«Exportar» baja **la pregunta de la lista** — su filtro y su orden, todas las páginas — como una **planilla**: el servidor exporta (JSON Lines, sin que la página traiga ni una fila) y el framework escribe el CSV que abre una hoja de cálculo, con las palabras del modelo de encabezado, y el separador y el decimal de la región. Aparece cuando la entidad declara su exportación (`entity(…, { export })`), guardado entre las acciones de la lista.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The invoices, with their export declared. */
const facturas = restEntity<Factura>("ventas:factura", {
  list: "/facturas",
  export: "/facturas/export",
});

/** What was asked to export, and what the browser saved. */
const pedido: string[] = [];
const guardado: Blob[] = [];

function ListaDeFacturas(props: ViewProps) {
  return <EntityList listing={useListing(facturas)} api={props.api} />;
}

function App() {
  const transport = useMemo((): Transport => {
    const servidor = servidorVentas();
    const base = memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
    const filas = servidor.tables["/facturas"]!.rows.slice(0, 3);
    // The server's export: JSON Lines of the question it was asked.
    return Object.assign(Object.create(Object.getPrototypeOf(base)), base, {
      download: async (route: string) => {
        pedido.push(decodeURIComponent(route));
        const cuerpo = filas.map((fila) => JSON.stringify(fila)).join("\n");
        return {
          mediaType: "application/jsonl",
          filename: "",
          body: null,
          blob: async () => new Blob([cuerpo]),
        };
      },
    }) as Transport;
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, {
        operations,
        name: "Facturas",
        list: (props) => <ListaDeFacturas {...props} />,
      }),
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

export const UnaPlanillaDeLoQueSeVe: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    // What the browser saves, kept to read it.
    const crear = URL.createObjectURL;
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      guardado.push(blob as Blob);
      return "blob:exportado";
    };
    try {
      await canvas.findByText("1–50");
      const mas = canvas.queryByRole("button", { name: "Exportar" })
        ? null
        : await canvas.findByRole("button", { name: /más|More/i });
      if (mas !== null) await userEvent.click(mas);
      await userEvent.click(
        await page.findByRole(mas === null ? "button" : "menuitem", { name: "Exportar" }),
      );
      await waitFor(() => expect(guardado).toHaveLength(1));
      // The question on screen, without its page: every record it keeps.
      await expect(pedido[0]).toMatch(/^\/facturas\/export\?criteria=/);
      await expect(pedido[0]).not.toMatch(/"pagination"/);
      await expect(pedido[0]).toMatch(/format=jsonl/);
      // A spreadsheet in the model's words.
      const csv = await guardado[0]!.text();
      await expect(csv.split("\n")[0]).toMatch(/Número/);
      await expect(csv.split("\n")).toHaveLength(5);
    } finally {
      URL.createObjectURL = crear;
    }
  },
};
