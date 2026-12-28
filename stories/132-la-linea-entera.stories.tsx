import { defineMeta, field } from "@sincpro/client-framework";
import { RecordField, useRecord } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/132 · La línea entera, en su ficha",
  parameters: {
    docs: {
      description: {
        component:
          "Una línea guarda más que una cantidad y un precio: la **foto** de lo que llegó dañado, unas **condiciones** con formato, un **descuento** con su porcentaje y su motivo. En la tabla se leen; en la **ficha** de la línea cada campo se dibuja por lo que es, con las mismas piezas que la ficha de un registro: un valor compuesto es una sección con sus campos, un texto con formato tiene su editor, un archivo se mira y no se escribe encima. Lo que se pide «sólo si es una devolución» aparece **al elegirla**, sin aceptar la línea antes.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

const archivoMeta = defineMeta({
  aggregate: "StoredFile",
  identity: "key",
  fields: {
    key: field.text({ label: "Clave" }),
    name: field.text({ label: "Nombre" }),
    content_type: field.text({ label: "Tipo" }),
    size: field.integer({ label: "Tamaño" }),
  },
});

const dineroMeta = defineMeta({
  aggregate: "Money",
  identity: "",
  fields: {
    amount: field.number({ label: "Importe", exact: true }),
    currency: field.text({ label: "Moneda" }),
  },
});

const descuentoMeta = defineMeta({
  aggregate: "Descuento",
  identity: "",
  fields: {
    porcentaje: field.number({ label: "Porcentaje" }),
    motivo: field.text({ label: "Por qué" }),
  },
});

const esDevolucion = { field: "tipo", operator: "=", value: "devolucion" } as const;

const lineaMeta = defineMeta({
  aggregate: "LineaCompra",
  identity: "id",
  display: "producto",
  name: "Líneas",
  fields: {
    id: field.text({ label: "Línea", readonly: true }),
    producto: field.text({ label: "Producto", help: "Como lo llama el proveedor" }),
    tipo: field.choice(["compra", "devolucion"], {
      label: "Tipo",
      labels: { compra: "Compra", devolucion: "Devolución" },
    }),
    motivo: {
      ...field.text({ label: "Motivo de la devolución" }),
      visible_when: esDevolucion,
      required_when: esDevolucion,
    },
    precio: field.embedded(dineroMeta, { label: "Precio" }),
    foto: { ...field.embedded(archivoMeta, { label: "Foto" }), widget: "image" },
    condiciones: { ...field.text({ label: "Condiciones" }), widget: "html" },
    descuento: field.embedded(descuentoMeta, { label: "Descuento" }),
  },
});

const compraMeta = defineMeta({
  aggregate: "Compra",
  identity: "id",
  display: "numero",
  fields: {
    id: field.text({ label: "ID", readonly: true }),
    numero: field.text({ label: "Número" }),
    lineas: field.one2many(
      "LineaCompra",
      { identifiedBy: "compra_id", definition: lineaMeta },
      { label: "Líneas" },
    ),
  },
});

const compras = restEntity("compras:compra", {
  list: "/compras",
  edit: "PUT /compras/{id}",
});

const FOTO = {
  key: "compras/caja-rota.jpg",
  name: "caja-rota.jpg",
  content_type: "image/jpeg",
  size: 48_200,
};

const COMPRAS = [
  {
    id: "c1",
    numero: "OC-0148",
    lineas: {
      items: [
        {
          id: "l1",
          producto: "Cemento 50 kg",
          tipo: "compra",
          motivo: null,
          precio: null,
          foto: FOTO,
          condiciones: "<p>Entrega en <strong>obra</strong></p>",
          descuento: { porcentaje: 5, motivo: "Mayorista" },
        },
      ],
      count: { value: 1, exact: true },
      cursor: null,
    },
  },
];

type Linea = Record<string, unknown>;

function Compra() {
  const compra = useRecord(compras, "c1");
  if (compra.record === null) return <p className="text-meta text-muted">…</p>;
  const { edit } = compra;
  const [linea] = Array.isArray(edit.values["lineas"])
    ? (edit.values["lineas"] as Linea[])
    : [];
  return (
    // Wide enough for web-ui's table (640 px and up): narrower, the lines are cards.
    <div className="flex max-w-5xl flex-col gap-3 p-6">
      <RecordField
        record={compra}
        name="lineas"
        lines={{ columns: ["producto", "tipo", "precio", "foto", "descuento.porcentaje"] }}
      />
      <pre aria-label="Lo que guarda la línea" className="text-micro text-muted">
        {edit.dirty ? JSON.stringify(linea) : "sin cambios"}
      </pre>
    </div>
  );
}

const guardado = (canvasElement: HTMLElement): Linea => {
  const text = within(canvasElement).getByLabelText("Lo que guarda la línea").textContent;
  return text.startsWith("{") ? (JSON.parse(text) as Linea) : {};
};

/** The line's dialog, opened from its row. */
async function abrirLinea(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  const row = (await canvas.findAllByRole("cell", { name: "Cemento 50 kg" }))[0]!.closest(
    "tr",
  )!;
  await userEvent.click(within(row).getByRole("button", { name: /editar/i }));
  return within(await within(canvasElement.ownerDocument.body).findByRole("dialog"));
}

const enEscenario: Story["decorators"] = [
  (Story) => (
    <Escenario
      tables={{ "/compras": { meta: compraMeta, rows: COMPRAS } }}
      entities={[compras]}
      currency="BOB"
      region="es-BO"
    >
      <Story />
    </Escenario>
  ),
];

/** Cada campo por lo que es: ni «[object Object]» ni el código del texto con formato. */
export const CadaCampoPorLoQueEs: Story = {
  render: () => <Compra />,
  decorators: enEscenario,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // In the table: the photo by its name, and a part of the discount in a column of its own.
    await expect(await canvas.findByText("caja-rota.jpg")).toBeVisible();
    await expect(canvas.getByRole("columnheader", { name: "Porcentaje" })).toBeVisible();

    const ficha = await abrirLinea(canvasElement);
    await waitFor(() => expect(ficha.getByText("caja-rota.jpg")).toBeVisible());
    await expect(ficha.queryByDisplayValue("[object Object]")).toBeNull();
    // Formatted text: what it says, in its editor — never its tags in a text box.
    await expect(await ficha.findByText("obra")).toBeVisible();
    await expect(ficha.queryByDisplayValue(/<p>/)).toBeNull();
    // What the model says of a field is said here too.
    await expect(
      ficha.getByRole("textbox", { name: "Producto" }),
    ).toHaveAccessibleDescription("Como lo llama el proveedor");

    // The discount is a section of its own fields: one is written, the other stays.
    const porcentaje = ficha.getByRole("textbox", { name: "Porcentaje" });
    await userEvent.clear(porcentaje);
    await userEvent.type(porcentaje, "12");
    await userEvent.click(ficha.getByRole("button", { name: "Listo" }));
    await waitFor(() =>
      expect(guardado(canvasElement)["descuento"]).toEqual({
        porcentaje: 12,
        motivo: "Mayorista",
      }),
    );
    // Nobody typed over the photo.
    await expect(guardado(canvasElement)["foto"]).toMatchObject({ name: "caja-rota.jpg" });
  },
};

/** El motivo se pide al elegir «Devolución», con la ficha abierta. */
export const LoQueSePideAlElegir: Story = {
  render: () => <Compra />,
  decorators: enEscenario,
  play: async ({ canvasElement }) => {
    const ficha = await abrirLinea(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await waitFor(() =>
      expect(ficha.getByRole("textbox", { name: "Producto" })).toBeVisible(),
    );
    await expect(
      ficha.queryByRole("textbox", { name: /Motivo de la devolución/ }),
    ).toBeNull();
    await userEvent.click(ficha.getByRole("button", { name: /Tipo/, expanded: false }));
    await userEvent.click(await page.findByRole("option", { name: "Devolución" }));
    const motivo = await ficha.findByRole("textbox", { name: /Motivo de la devolución/ });
    await userEvent.type(motivo, "Llegó roto");
    await userEvent.click(ficha.getByRole("button", { name: "Listo" }));
    await waitFor(() =>
      expect(guardado(canvasElement)).toMatchObject({
        tipo: "devolucion",
        motivo: "Llegó roto",
      }),
    );
  },
};

/** Un precio donde no había ninguno se guarda en la moneda del negocio, no como un número suelto
 *  que el servidor rechaza. */
export const UnPrecioDondeNoHabia: Story = {
  render: () => <Compra />,
  decorators: enEscenario,
  play: async ({ canvasElement }) => {
    const ficha = await abrirLinea(canvasElement);
    const precio = await ficha.findByRole("textbox", { name: "Precio" });
    await userEvent.type(precio, "20,5");
    await userEvent.click(ficha.getByRole("button", { name: "Listo" }));
    await waitFor(() =>
      expect(guardado(canvasElement)["precio"]).toEqual({ amount: "20.5", currency: "BOB" }),
    );
    await expect((await within(canvasElement).findAllByText(/20,50/))[0]).toBeVisible();
  },
};
