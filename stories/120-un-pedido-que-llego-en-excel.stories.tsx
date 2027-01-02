import type { Method } from "@sincpro/client-framework/server";
import type { AnyRecord } from "@sincpro/criteria";
import { dirtyOf, RecordField, useRecord } from "@sincpro/web-framework";
import { Record, Skeleton, ToastProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import {
  type LineaPedido,
  PEDIDO,
  pedidos,
  productos,
  servidorPedidos,
} from "./support/pedidos";

const meta: Meta = {
  title: "Casos de uso/120 · Un pedido que llegó en Excel",
  parameters: {
    docs: {
      description: {
        component:
          "Un cliente manda cuarenta líneas en una planilla y se escribían de a una. Se copia el rango y **se pega sobre las líneas**: cae desde la línea en la mano hacia abajo y lo que sobra son líneas nuevas. Cada celda se lee por **el tipo de su campo**: un número como se escribe en el idioma («1.450,50»), una opción por su nombre, una fecha, y **un producto por su nombre o su código**, que se le pregunta al servidor una vez por cada texto distinto. Lo que no se entiende **no se adivina**: queda sin escribir y se dice cuál fue. Los títulos copiados con el rango **dicen qué columna es cuál**, en el orden que las tenga el proveedor, y la que acá no existe se nombra; una celda vacía no borra nada, y «Deshacer» devuelve lo que había. **Ctrl+D** en una celda trae lo mismo que la línea de arriba.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

function Pedido() {
  const pedido = useRecord(pedidos.record, PEDIDO);
  const dirty = dirtyOf(pedido);
  if (pedido.status !== "ready") return <Skeleton rows={3} label="Cargando el pedido" />;
  return (
    <Record identity={{ title: pedido.record.number }} dirty={dirty}>
      <Record.Rail />
      <Record.Paper>
        <div className="grid gap-3 p-4">
          <RecordField record={pedido} name="lines" />
        </div>
      </Record.Paper>
    </Record>
  );
}

/** El pedido y sus productos en memoria, y lo que recibió el servidor al guardar. */
function Escena({ demora = 40 }: { demora?: number }) {
  const [guardado, setGuardado] = useState("—");
  const servidor = useMemo(() => {
    const propio = servidorPedidos();
    const handle = (method: Method, route: string, body: unknown) => {
      const lines = (body as { values?: { lines?: LineaPedido[] } } | null)?.values?.lines;
      if (lines !== undefined)
        queueMicrotask(() =>
          setGuardado(
            lines
              .map((una) => `${una.product_code}×${String(una.quantity)}${una.id ? "" : "*"}`)
              .join(", "),
          ),
        );
      return propio.handle(method, route, body);
    };
    return { tables: propio.tables, handle };
  }, []);
  return (
    <ToastProvider>
      <Escenario
        tables={
          servidor.tables as Readonly<Record<string, { meta: never; rows: AnyRecord[] }>>
        }
        handle={servidor.handle}
        latency={demora}
        entities={[pedidos, productos]}
      >
        <Pedido />
        <p
          aria-label="Lo que se guardó"
          className="px-4 pb-4 font-mono text-micro text-muted"
        >
          {guardado}
        </p>
      </Escenario>
    </ToastProvider>
  );
}

/** La línea del cemento, abierta en la tabla con el cursor en su producto. */
async function abrirLaPrimera(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole("cell", { name: "4" }));
  const producto = await canvas.findByRole("combobox", { name: "Producto" });
  await userEvent.click(producto);
  return canvas;
}

/** Lo que se lee en cada línea. */
const lineas = (canvasElement: HTMLElement) =>
  [...canvasElement.querySelectorAll<HTMLElement>("tbody tr[data-row-id]")].map((fila) =>
    fila.innerText.replace(/\s+/g, " ").trim(),
  );

export const PegarElRango: Story = {
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = await abrirLaPrimera(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    // Con sus títulos, un producto por su código, uno por su nombre sin acento, y uno que no
    // existe.
    await userEvent.paste(
      [
        "Producto\tCantidad",
        "CEM-50\t12",
        "fierro 12 MM\t1.200",
        "Pintura latex\t3",
        "Cemnto\t7",
        "Fierro 12 mm\tdoce",
      ].join("\n"),
    );
    await expect(await pagina.findByText("Se pegaron 5 líneas")).toBeVisible();
    await expect(
      pagina.getByText("2 celdas no se entendieron: Producto «Cemnto», Cantidad «doce»"),
    ).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    // El primero sigue siendo la misma línea; los demás van sin id. Lo que no se entendió quedó
    // como en una línea nueva: sin producto, con una unidad.
    await waitFor(() =>
      expect(canvas.getByLabelText("Lo que se guardó")).toHaveTextContent(
        /^CEM-50×12, FIE-12×1200\*, PIN-LX×3\*, .*×7\*, FIE-12×1\*$/,
      ),
    );
  },
};

/** La planilla del proveedor trae sus columnas en otro orden, y una que acá no existe. */
export const ConSusTitulosEnOtroOrden: Story = {
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = await abrirLaPrimera(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    await userEvent.paste("N°\tCantidad\tProducto\n1\t12\tCEM-50\n2\t30\tPintura látex\n");
    await expect(await pagina.findByText("Se pegaron 2 líneas")).toBeVisible();
    await expect(pagina.getByText("Acá no hay columna para: N°")).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(canvas.getByLabelText("Lo que se guardó")).toHaveTextContent(
        /^CEM-50×12, PIN-LX×30\*$/,
      ),
    );
  },
};

export const DeshacerLoPegado: Story = {
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = await abrirLaPrimera(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    await userEvent.paste("Pintura látex\t9\nFierro 12 mm\t2\n");
    await expect(await pagina.findByText("Se pegaron 2 líneas")).toBeVisible();
    await expect(canvas.getByText("2 líneas")).toBeVisible();
    await userEvent.click(pagina.getByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(canvas.getByText("1 línea")).toBeVisible());
    await waitFor(() => expect(lineas(canvasElement)[0]).not.toContain("látex"));
  },
};

/** Lo pegado es de la edición en que se pegó: guardada o descartada, ya no hay qué deshacer. */
export const DeshacerSeVaConLaEdicion: Story = {
  render: () => <Escena />,
  play: async ({ canvasElement, step }) => {
    const canvas = await abrirLaPrimera(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    const pegar = async () => {
      await userEvent.paste("Pintura látex\t9\nFierro 12 mm\t2\n");
      await expect(await pagina.findByRole("button", { name: "Deshacer" })).toBeVisible();
      await userEvent.keyboard("{Escape}");
    };
    const nadaQueDeshacer = () =>
      waitFor(() => expect(pagina.queryByRole("button", { name: "Deshacer" })).toBeNull());
    await step("descartada", async () => {
      await pegar();
      await userEvent.click(await canvas.findByRole("button", { name: "Descartar" }));
      await nadaQueDeshacer();
      await expect(canvas.getByText("1 línea")).toBeVisible();
    });
    await step("guardada", async () => {
      await abrirLaPrimera(canvasElement);
      await pegar();
      await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
      await nadaQueDeshacer();
      await expect(canvas.getByText("2 líneas")).toBeVisible();
    });
  },
};

/** El servidor tarda en decir qué productos son, y entre tanto se descartó: no se escribe. */
export const SeDescartaMientrasSeLee: Story = {
  render: () => <Escena demora={700} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("cell", { name: "4" }));
    const cantidad = await canvas.findByRole("textbox", { name: "Cantidad" });
    await userEvent.clear(cantidad);
    await userEvent.type(cantidad, "8");
    await userEvent.click(canvas.getByRole("combobox", { name: "Producto" }));
    await userEvent.paste("Pintura látex\t9\nFierro 12 mm\t2\n");
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await canvas.findByRole("button", { name: "Descartar" }));
    // Lo que tarda el servidor, y un poco más.
    await new Promise((listo) => setTimeout(listo, 2000));
    await expect(canvas.getByText("1 línea")).toBeVisible();
    await expect(pagina.queryByText(/Se pegaron/)).toBeNull();
    await expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull();
  },
};

export const LoMismoQueArriba: Story = {
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "Agregar una línea" }));
    const producto = await canvas.findByRole("combobox", { name: "Producto" });
    await waitFor(() => expect(producto).toHaveFocus());
    // Ya tenía otro producto: cambia entero, su clave y su nombre.
    await userEvent.keyboard("Fierro");
    await userEvent.click(
      await within(canvasElement.ownerDocument.body).findByRole("option", {
        name: /Fierro 12 mm/,
      }),
    );
    await waitFor(() => expect(producto).toHaveValue("Fierro 12 mm"));
    await userEvent.keyboard("{Control>}d{/Control}");
    await waitFor(() => expect(producto).toHaveValue("Cemento 50 kg"));
    await userEvent.tab();
    await userEvent.keyboard("{Control>}d{/Control}");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(lineas(canvasElement)[1]).toContain("Cemento 50 kg"));
    await expect(lineas(canvasElement)[1]).not.toContain("Fierro");
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(canvas.getByLabelText("Lo que se guardó")).toHaveTextContent(
        /^CEM-50×4, CEM-50×4\*$/,
      ),
    );
  },
};
