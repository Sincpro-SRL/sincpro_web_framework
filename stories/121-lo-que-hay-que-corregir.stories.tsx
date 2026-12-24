import {
  defineMeta,
  field,
  memoryTransport,
  type Method,
  restOperations,
  TransportError,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import {
  entityView,
  RecordField,
  RecordScreen,
  SincproApp,
  useScreenRecord,
} from "@sincpro/web-framework";
import { Record } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables, restEntity } from "./support/entidad";

const meta: Meta = {
  title: "Casos de uso/121 · Lo que hay que corregir, junto",
  parameters: {
    docs: {
      description: {
        component:
          "Se guarda una compra larga y el servidor la rechaza: la fecha, la línea 34 y el banco, que está en otra pestaña. Cada campo ya queda marcado **donde está**, pero ninguno está a la vista: «no se pudo guardar» sin nada en rojo es un callejón sin salida. El registro dice **todo lo que hay que corregir, junto y arriba** (`RecordScreen.Problems`, en la pantalla de siempre), con el nombre que ve la persona —«Líneas 34 · Cantidad»—, y cada frase **lleva a su campo**: abre su pestaña, despliega su sección y deja el cursor. Con un solo campo, y a la vista, no dice nada dos veces. Lo que la pantalla no dibuja se dice igual, sin prometer adónde ir.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

type Linea = { id: string; detalle: string; cantidad: number };
type Compra = {
  id: string;
  numero: string;
  proveedor: string;
  fecha: string;
  observacion: string;
  banco: string;
  lineas: { items: Linea[]; count: { value: number; exact: boolean }; cursor: null };
  version: number;
};

const compraMeta = defineMeta({
  aggregate: "Compra",
  identity: "id",
  display: "numero",
  name: "Compras",
  fields: {
    id: field.text({ label: "Id", readonly: true }),
    numero: field.text({ label: "Número", readonly: true }),
    proveedor: field.text({ label: "Proveedor" }),
    fecha: field.date({ label: "Fecha de entrega" }),
    observacion: field.text({ label: "Observación" }),
    banco: field.text({ label: "Banco" }),
    lineas: field.one2many(
      "Linea",
      {
        identifiedBy: "compra_id",
        definition: defineMeta({
          aggregate: "Linea",
          identity: "id",
          display: "detalle",
          name: "Líneas",
          fields: {
            id: field.text({ label: "Id", readonly: true }),
            detalle: field.text({ label: "Detalle" }),
            cantidad: field.integer({ label: "Cantidad" }),
          },
        }),
      },
      { label: "Líneas" },
    ),
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

const compras = restEntity<Compra>("compras:compra", {
  list: "/compras",
  edit: "PUT /compras/{id}/edit",
});

/** Otro registro de la misma pantalla, con un campo que se llama igual. */
const proveedorMeta = defineMeta({
  aggregate: "Proveedor",
  identity: "id",
  display: "nombre",
  name: "Proveedores",
  fields: {
    id: field.text({ label: "Id", readonly: true }),
    nombre: field.text({ label: "Nombre" }),
    banco: field.text({ label: "Banco" }),
  },
});
type Proveedor = { id: string; nombre: string; banco: string };
const proveedores = restEntity<Proveedor>("compras:proveedor", {
  list: "/proveedores",
  edit: "PUT /proveedores/{id}/edit",
});
const FERRETERIA: Proveedor = { id: "P-1", nombre: "Ferretería del Norte", banco: "" };

const items = Array.from({ length: 40 }, (_, at) => ({
  id: `L-${String(at + 1)}`,
  detalle: `Insumo ${String(at + 1)}`,
  cantidad: at + 1,
}));
const COMPRA: Compra = {
  id: "C-1",
  numero: "OC-0107",
  proveedor: "Ferretería del Norte",
  fecha: "2026-12-24",
  observacion: "",
  banco: "",
  lineas: { items, count: { value: items.length, exact: true }, cursor: null },
  version: 1,
};

type Rechazo = { pointer: string; detail: string };
const FECHA = { pointer: "#/values/fecha", detail: "Es anterior al pedido." };
const LINEA = { pointer: "#/values/lineas/L-34/cantidad", detail: "No hay tantas." };
const BANCO = { pointer: "#/values/banco", detail: "Falta el banco del proveedor." };
const AJENO = { pointer: "#/values/periodo", detail: "El mes está cerrado." };

const rechazar =
  (errors: readonly Rechazo[]) =>
  (_method: Method, route: string): unknown => {
    if (!route.endsWith("/edit")) return undefined;
    throw new TransportError(route, 422, {
      kind: "invalid",
      reason: "VALIDATION",
      detail: "Revisa la compra.",
      errors,
      extensions: {},
      retryable: false,
      next_step: "fix_request",
    } as never);
  };

function Banco() {
  return <RecordField record={useScreenRecord(compras)} name="banco" />;
}

/** The lines as the first page and the payment as another, as a long purchase is written. */
function FichaDeCompra(): ReactNode {
  return (
    <RecordScreen entity={compras}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Notices />
        <RecordScreen.Problems />
        <RecordScreen.Fields names={["proveedor", "fecha"]} />
        <RecordScreen.Aggregate
          entity={proveedores}
          id={() => FERRETERIA.id}
          title="Proveedor"
        >
          <RecordScreen.Fields names={["nombre", "banco"]} />
        </RecordScreen.Aggregate>
        <RecordScreen.Pages>
          <Record.Page id="lineas" label="Líneas">
            <Lineas />
          </Record.Page>
          <Record.Page id="pago" label="Pago">
            <Banco />
          </Record.Page>
        </RecordScreen.Pages>
      </RecordScreen.Paper>
    </RecordScreen>
  );
}
function Lineas() {
  return <RecordField record={useScreenRecord(compras)} name="lineas" bare />;
}

function App({ errores, ficha }: { errores: readonly Rechazo[]; ficha?: () => ReactNode }) {
  const operations = useMemo(
    () =>
      restOperations(
        memoryTransport(
          {
            "/compras": { meta: compraMeta, rows: [COMPRA] as unknown as AnyRecord[] },
            "/proveedores": { meta: proveedorMeta, rows: [FERRETERIA] },
          },
          { latency: 20, handle: rechazar(errores) },
        ),
      ),
    [errores],
  );
  const views = useMemo(
    () => [entityView(compras, { operations, name: "Compras", record: ficha })],
    [operations, ficha],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
        operations={operations}
        views={views}
        entities={[compras, proveedores]}
        start={compras.ref("C-1")}
        metas={metasOfTables({
          "/compras": { meta: compraMeta },
          "/proveedores": { meta: proveedorMeta },
        })}
      />
    </div>
  );
}

/** Se cambia el proveedor y se guarda: el servidor lo rechaza. */
async function guardar(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.type(await canvas.findByRole("textbox", { name: "Proveedor" }), " SRL");
  await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
  return canvas;
}

/** La lista de arriba, por lo que dice que falta. */
async function loPorCorregir(canvas: ReturnType<typeof within>, dice: string) {
  const titulo = await canvas.findByText(dice);
  await waitFor(() => expect(titulo).toBeVisible());
  return within(titulo.closest("[role=alert]") as HTMLElement);
}

const linea = (canvasElement: HTMLElement, id: string) =>
  canvasElement.querySelector<HTMLElement>(`tr[data-row-id="${id}"]`)!;

const VARIOS = [FECHA, LINEA, BANCO, AJENO];
export const CadaFraseLlevaASuCampo: Story = {
  render: () => <App errores={VARIOS} ficha={FichaDeCompra} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    // La pestaña del pago se abrió una vez: su campo ya existe, fuera de la vista.
    await userEvent.click(await canvas.findByRole("tab", { name: "Pago" }));
    await userEvent.click(canvas.getByRole("tab", { name: "Líneas" }));
    await guardar(canvasElement);
    const lista = await loPorCorregir(canvas, "4 cosas por corregir");

    await step("la línea 34, por su número y su columna", async () => {
      await userEvent.click(lista.getByRole("button", { name: /Líneas 34 · Cantidad/ }));
      const fila = linea(canvasElement, "L-34");
      await waitFor(() => expect(fila.contains(document.activeElement)).toBe(true));
      await expect(within(fila).getByText("No hay tantas.")).toBeVisible();
    });
    await step("el banco, en la otra pestaña", async () => {
      await userEvent.click(lista.getByRole("button", { name: /Banco/ }));
      await waitFor(() =>
        expect(canvas.getByRole("textbox", { name: "Banco" })).toHaveFocus(),
      );
    });
    await step("lo que esta pantalla no dibuja, dicho y sin adónde ir", async () => {
      await expect(lista.getByText("El mes está cerrado.")).toBeVisible();
      await expect(lista.queryByRole("button", { name: /El mes está cerrado/ })).toBeNull();
    });
    await step("corregido uno, quedan los demás", async () => {
      await userEvent.keyboard("Banco Unión");
      await waitFor(() => expect(lista.getByText("3 cosas por corregir")).toBeVisible());
    });
  },
};

const UNO = [FECHA];
export const UnoALaVistaNoSeDiceDosVeces: Story = {
  render: () => <App errores={UNO} />,
  play: async ({ canvasElement }) => {
    const canvas = await guardar(canvasElement);
    await waitFor(() => expect(canvas.getByText("Es anterior al pedido.")).toBeVisible());
    // Lo que se demora en mirar dónde está cada campo.
    await new Promise((listo) => setTimeout(listo, 300));
    await expect(canvas.getAllByText("Es anterior al pedido.")).toHaveLength(1);
    await expect(canvas.queryByText("Una cosa por corregir")).toBeNull();
  },
};

const LEJOS = [LINEA];
export const UnoLejosSiSeDice: Story = {
  render: () => <App errores={LEJOS} />,
  play: async ({ canvasElement }) => {
    const canvas = await guardar(canvasElement);
    const lista = await loPorCorregir(canvas, "Una cosa por corregir");
    await userEvent.click(lista.getByRole("button", { name: /Líneas 34 · Cantidad/ }));
    await waitFor(() => {
      const box = linea(canvasElement, "L-34").getBoundingClientRect();
      return expect(box.top > 0 && box.bottom < window.innerHeight).toBe(true);
    });
    // El cursor quedó en la línea: Intro la abre, con su motivo en el campo.
    await userEvent.keyboard("{Enter}");
    const ventana = await within(canvasElement.ownerDocument.body).findByRole("dialog");
    await expect(within(ventana).getByText("No hay tantas.")).toBeInTheDocument();
  },
};
