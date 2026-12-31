import {
  EntityList,
  type EntityListProps,
  type FieldControl,
  RecordOpeningProvider,
  useListing,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { servidorVentas } from "./support/servidor";
import { clientes, type Factura, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/111 · Editar en la lista",
  parameters: {
    docs: {
      description: {
        component:
          "Corregir el vencimiento de diez facturas no debería ser abrir diez fichas. `EntityList editable` dice qué columnas se cambian ahí mismo: la celda abre **el campo de la ficha**, con sus reglas, su versión y sus rechazos —no hay una segunda forma de guardar—. La fila que el modelo declara de sólo lectura no se ofrece, y lo que el cambio vuelve obligatorio se pide al lado. El control puede ser el de la aplicación.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const COLUMNAS = ["number", "customer_id", "state", "due_date", "payment", "notes"] as const;

function Facturas({ editable }: { editable: EntityListProps<Factura>["editable"] }) {
  return <EntityList listing={useListing(facturas)} columns={COLUMNAS} editable={editable} />;
}

function Ventas({
  editable = ["due_date", "payment", "notes"],
  otraPersona,
}: {
  editable?: EntityListProps<Factura>["editable"];
  /** Se corre justo antes del primer guardado: otra persona guardó antes. */
  otraPersona?: Partial<Factura>;
}) {
  const servidor = useMemo(servidorVentas, []);
  const [handle] = useState(() => {
    let primera = true;
    const propio: typeof servidor.handle = (method, route, body) => {
      if (primera && method === "PUT" && otraPersona !== undefined) {
        primera = false;
        servidor.alguienGuarda(route.split("/")[2] ?? "", otraPersona);
      }
      return servidor.handle(method, route, body);
    };
    return propio;
  });
  return (
    <Escenario
      tables={servidor.tables}
      handle={handle}
      draft={servidor.draft}
      latency={40}
      entities={[facturas, clientes]}
    >
      <Facturas editable={editable} />
    </Escenario>
  );
}

/** La primera fila que dice todas estas palabras: su estado, su forma de pago. */
async function filaEn(canvasElement: HTMLElement, ...palabras: string[]) {
  const canvas = within(canvasElement);
  const celdas = await canvas.findAllByText(palabras[0]!, { selector: "td *" });
  const filas = celdas.map((celda) => within(celda.closest("tr")!));
  return filas.find((fila) => palabras.every((una) => fila.queryByText(una) !== null))!;
}
const enLaPagina = (canvasElement: HTMLElement) => within(canvasElement.ownerDocument.body);

export const UnaNota: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const fila = await filaEn(canvasElement, "Borrador");
    const page = enLaPagina(canvasElement);
    await userEvent.click(fila.getByRole("button", { name: /editar nota/i }));
    const editor = within(await page.findByRole("dialog", { name: /editar nota/i }));
    const nota = await editor.findByRole("textbox", { name: "Nota" });
    // El foco ya está en el campo, y Enter guarda.
    await waitFor(() => expect(nota).toHaveFocus());
    await userEvent.clear(nota);
    await userEvent.type(nota, "Llamar el lunes{Enter}");
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    await expect(
      await within(canvasElement).findByText("Llamar el lunes"),
    ).toBeInTheDocument();
  },
};

export const LoQueElCambioPide: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const fila = await filaEn(canvasElement, "Borrador", "Efectivo");
    const page = enLaPagina(canvasElement);
    await userEvent.click(fila.getByRole("button", { name: /editar forma de pago/i }));
    const editor = within(await page.findByRole("dialog", { name: /forma de pago/i }));
    const forma = await editor.findByRole("button", {
      name: /^(?!Copiar).*Forma de pago/,
    });
    await waitFor(() => expect(forma).toHaveFocus());
    await userEvent.click(forma);
    await userEvent.click(await page.findByRole("option", { name: "Tarjeta" }));
    // Tarjeta vuelve obligatoria la referencia: se pide al lado, y sin ella no se guarda.
    const referencia = await editor.findByRole("textbox", { name: /referencia/i });
    await expect(editor.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.type(referencia, "VISA-1");
    await expect(referencia).toBeInTheDocument();
    await userEvent.click(editor.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(fila.getByText("Tarjeta")).toBeInTheDocument());
  },
};

export const SoloDondeElModeloDeja: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    // Publicada: la forma de pago ya no se cambia, la nota sí.
    const fila = await filaEn(canvasElement, "Publicada");
    await expect(fila.queryByRole("button", { name: /editar forma de pago/i })).toBeNull();
    await expect(fila.getByRole("button", { name: /editar nota/i })).toBeInTheDocument();
  },
};

export const AlguienGuardoAntes: Story = {
  render: () => <Ventas otraPersona={{ notes: "La cambió otra persona" }} />,
  play: async ({ canvasElement }) => {
    const fila = await filaEn(canvasElement, "Borrador");
    const page = enLaPagina(canvasElement);
    await userEvent.click(fila.getByRole("button", { name: /editar nota/i }));
    const editor = within(await page.findByRole("dialog", { name: /editar nota/i }));
    const nota = await editor.findByRole("textbox", { name: "Nota" });
    await userEvent.clear(nota);
    await userEvent.type(nota, "la mía{Enter}");
    await expect(await editor.findByText(/no se pisó nada/i)).toBeInTheDocument();
    await userEvent.click(editor.getByRole("button", { name: "Volver a leer" }));
    await waitFor(() =>
      expect(editor.getByRole("textbox", { name: "Nota" })).toHaveValue(
        "La cambió otra persona",
      ),
    );
  },
};

/** El control de la aplicación: dos plazos a un toque. */
function Plazos({ set }: FieldControl) {
  return (
    <div role="group" aria-label="Plazo">
      <button type="button" onClick={() => set("2026-12-31")}>
        Fin de año
      </button>
    </div>
  );
}
const CON_PLAZOS = { due_date: (control: FieldControl) => <Plazos {...control} /> };

export const ConElControlDeLaAplicacion: Story = {
  render: () => <Ventas editable={CON_PLAZOS} />,
  play: async ({ canvasElement }) => {
    const fila = await filaEn(canvasElement, "Borrador");
    const page = enLaPagina(canvasElement);
    await userEvent.click(fila.getByRole("button", { name: /editar vence/i }));
    await userEvent.click(await page.findByRole("button", { name: "Fin de año" }));
    await userEvent.click(page.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(fila.getByText("31/12/2026")).toBeInTheDocument());
  },
};

/** Un espacio de trabajo alrededor: su elegidor se abre por fuera de la celda. */
const ABIERTOS: string[] = [];
const DEL_ESPACIO = {
  targets: ["page"] as const,
  open: () => undefined,
  choose: () => void ABIERTOS.push("el del espacio de trabajo"),
};

export const BuscarMasDesdeLaCelda: Story = {
  beforeEach: () => void (ABIERTOS.length = 0),
  render: () => (
    <RecordOpeningProvider value={DEL_ESPACIO}>
      <Ventas editable={["customer_id"]} />
    </RecordOpeningProvider>
  ),
  play: async ({ canvasElement }) => {
    const fila = await filaEn(canvasElement, "Borrador");
    const page = enLaPagina(canvasElement);
    await userEvent.click(fila.getByRole("button", { name: /editar cliente/i }));
    const editor = within(await page.findByRole("dialog", { name: /editar cliente/i }));
    // El foco cae en el campo, y el buscador se abre solo.
    await waitFor(() => expect(editor.getByRole("combobox")).toHaveFocus());
    await userEvent.click(await page.findByRole("option", { name: /^Buscar más…/ }));
    // El elegidor es el del propio campo, y lo elegido vuelve a la celda.
    await expect(ABIERTOS).toEqual([]);
    await waitFor(() =>
      expect(within(document.body).getAllByRole("dialog", { hidden: true })).toHaveLength(2),
    );
    const elegidor = within(page.getAllByRole("dialog").at(-1)!);
    await userEvent.click(await elegidor.findByText("Farmacorp Norte"));
    const guardar = await editor.findByRole("button", { name: "Guardar" });
    await waitFor(() => expect(guardar).toBeEnabled());
    await userEvent.click(guardar);
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(fila.getAllByText("Farmacorp Norte")).not.toHaveLength(0));
  },
};
