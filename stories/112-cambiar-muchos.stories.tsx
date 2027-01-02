import { defineMeta, field } from "@sincpro/client-framework";
import type { FieldName } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import {
  type AskField,
  EntityList,
  type FieldControl,
  useCollection,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";
import { applied, servidorVentas } from "./support/servidor";
import { clientes, type Factura, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/112 · Cambiar un dato en muchos",
  parameters: {
    docs: {
      description: {
        component:
          "Doce facturas pasan a otro vencimiento: se eligen, «Cambiar un dato…», y listo. `EntityList changeMany` dice **qué campos** se pueden cambiar así. Cada registro se lee y se guarda **como lo guarda su ficha** (`useBatchEdit`): con su versión, para no pisar a nadie, y con sus reglas. El que no se puede cambiar se nombra con su motivo y los demás siguen. Un registro del que se guarda un borrador no se toca, y nada se vacía sin decirlo.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const COLUMNAS = [
  "number",
  "customer_name",
  "state",
  "due_date",
  "payment",
  "notes",
] as const;
type Campos = readonly AskField<FieldName<Factura>>[];
const CAMPOS: Campos = ["notes", "due_date", "payment", "urgent"];

function Facturas({ campos }: { campos: Campos }) {
  return <EntityList entity={facturas} columns={COLUMNAS} changeMany={campos} />;
}

function Ventas({
  campos = CAMPOS,
  conBorrador,
}: {
  campos?: Campos;
  /** Una factura con un borrador guardado antes. */
  conBorrador?: string;
}) {
  const servidor = useMemo(() => {
    const uno = servidorVentas();
    if (conBorrador !== undefined) uno.keepDraft(conBorrador, { discount: "10" });
    return uno;
  }, [conBorrador]);
  return (
    <Escenario
      tables={servidor.tables}
      handle={servidor.handle}
      draft={servidor.draft}
      latency={20}
      entities={[facturas, clientes]}
    >
      <Facturas campos={campos} />
    </Escenario>
  );
}

/** Marca las primeras y abre la ventana. */
async function cambiar(canvasElement: HTMLElement, cuantas: number) {
  const canvas = within(canvasElement);
  await canvas.findByText("F-2026-0064");
  const casillas = await canvas.findAllByRole("checkbox");
  for (const casilla of casillas.slice(1, cuantas + 1)) await userEvent.click(casilla);
  await userEvent.click(await canvas.findByRole("button", { name: "Cambiar un dato…" }));
  const page = within(canvasElement.ownerDocument.body);
  const ventana = within(await page.findByRole("dialog", { name: "Cambiar un dato" }));
  const elegir = async (campo: string) => {
    await userEvent.click(ventana.getByRole("button", { name: /^(?!Copiar).*Dato/ }));
    await userEvent.click(await page.findByRole("option", { name: campo }));
  };
  return { canvas, page, ventana, elegir };
}

export const UnaNotaEnTres: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const { canvas, page, ventana } = await cambiar(canvasElement, 3);
    const aplicar = ventana.getByRole("button", { name: "Cambiar en 3" });
    await expect(aplicar).toBeDisabled();
    // Several may be changed: which one is the first thing it asks.
    await waitFor(() =>
      expect(ventana.getByRole("button", { name: /^(?!Copiar).*Dato/ })).toHaveFocus(),
    );
    await userEvent.type(ventana.getByRole("textbox", { name: "Nota" }), "Revisar");
    await userEvent.click(aplicar);
    await expect(await ventana.findByText("3 hechos")).toBeInTheDocument();
    await userEvent.click(ventana.getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(canvas.getAllByText("Revisar")).toHaveLength(3));
    // Hecho: ya no queda nada elegido.
    await expect(canvas.queryByRole("button", { name: "Cambiar un dato…" })).toBeNull();
  },
};

export const LasQueNoSePueden: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    // Las cuatro primeras: dos pagadas, una publicada, un borrador que ya es con tarjeta.
    const { page, ventana, elegir } = await cambiar(canvasElement, 4);
    await elegir("Forma de pago");
    await userEvent.click(
      ventana.getAllByRole("button", { name: /^(?!Copiar).*Forma de pago/ }).at(-1)!,
    );
    await userEvent.click(await page.findByRole("option", { name: "Tarjeta" }));
    await userEvent.click(ventana.getByRole("button", { name: "Cambiar en 4" }));
    await expect(await ventana.findByText("1 hecho · 3 fallaron")).toBeInTheDocument();
    await expect(ventana.getAllByText(/Acá no se puede cambiar: Forma de pago/)).toHaveLength(
      3,
    );
  },
};

export const UnBorradorNoSeToca: Story = {
  render: () => <Ventas conBorrador="F-2026-0064" />,
  play: async ({ canvasElement }) => {
    const { ventana } = await cambiar(canvasElement, 2);
    await userEvent.type(ventana.getByRole("textbox", { name: "Nota" }), "Revisar");
    await userEvent.click(ventana.getByRole("button", { name: "Cambiar en 2" }));
    await expect(await ventana.findByText("1 hecho · 1 falló")).toBeInTheDocument();
    await expect(ventana.getByText(/Tenés un borrador/)).toBeInTheDocument();
    await expect(ventana.getByText("F-2026-0064")).toBeInTheDocument();
  },
};

export const VaciarloADrede: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const { canvas, page, ventana, elegir } = await cambiar(canvasElement, 1);
    const fila = within(canvas.getByText("F-2026-0064").closest("tr")!);
    await expect(fila.getByText("15/11/2026")).toBeInTheDocument();
    await elegir("Vence");
    await userEvent.click(ventana.getByRole("checkbox", { name: "Dejarlo vacío" }));
    await userEvent.click(ventana.getByRole("button", { name: "Cambiar en 1" }));
    await ventana.findByText("1 hecho");
    await userEvent.click(ventana.getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(fila.queryByText("15/11/2026")).toBeNull());
  },
};

const reciboMeta = defineMeta({
  aggregate: "Recibo",
  identity: "",
  fields: {
    numero: field.text({
      label: "Número",
      readonlyWhen: ["banco", "=", "Unión"],
    }),
    banco: field.text({ label: "Banco" }),
  },
});
const cobroMeta = defineMeta({
  aggregate: "Cobro",
  identity: "id",
  display: "id",
  fields: {
    id: field.text({ label: "Cobro", readonly: true }),
    recibo: field.embedded(reciboMeta, { label: "Recibo" }),
  },
});
const cobros = restEntity("caja:cobro", { list: "/cobros", edit: "PUT /cobros/{id}" });

function Cobros() {
  const collection = useCollection(cobros.collection);
  return (
    <EntityList
      entity={cobros}
      collection={collection}
      columns={["id", "recibo.numero", "recibo.banco"]}
      changeMany={["recibo.numero"]}
    />
  );
}

function Caja() {
  const guardados: AnyRecord[] = useMemo(
    () => [
      { id: "C-1", recibo: { numero: "0041", banco: "Ganadero" } },
      { id: "C-2", recibo: { numero: "0042", banco: "Mercantil" } },
      { id: "C-3", recibo: { numero: "0043", banco: "Unión" } },
    ],
    [],
  );
  return (
    <Escenario
      tables={{ "/cobros": { meta: cobroMeta, rows: guardados } }}
      handle={(method, route, body) => {
        if (method !== "PUT") return undefined;
        const { id, values } = body as { id: string; values: AnyRecord };
        const guardado = guardados.find((one) => one["id"] === id)!;
        return Object.assign(guardado, applied(route, values, ["id", "recibo"], ["id"]));
      }}
      latency={20}
      entities={[cobros]}
    >
      <Cobros />
    </Escenario>
  );
}

/** El número del recibo, sobre el banco que cada uno ya tiene. */
export const UnaParteDeUnValor: Story = {
  render: () => <Caja />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("0041");
    const casillas = await canvas.findAllByRole("checkbox");
    for (const casilla of casillas.slice(1)) await userEvent.click(casilla);
    await userEvent.click(await canvas.findByRole("button", { name: "Cambiar un dato…" }));
    const page = within(canvasElement.ownerDocument.body);
    const ventana = within(await page.findByRole("dialog", { name: "Cambiar un dato" }));
    await waitFor(() =>
      expect(ventana.getByRole("textbox", { name: /Número/ })).toHaveFocus(),
    );
    await userEvent.keyboard("0099");
    await userEvent.click(ventana.getByRole("button", { name: "Cambiar en 3" }));
    // El del Unión lo escribe el banco: su regla es la del recibo, y se nombra.
    await expect(await ventana.findByText("2 hechos · 1 falló")).toBeInTheDocument();
    await expect(
      ventana.getByText(/Acá no se puede cambiar: Recibo · Número/),
    ).toBeInTheDocument();
    await userEvent.click(ventana.getByRole("button", { name: "Listo" }));
    await waitFor(() => expect(canvas.getAllByText("0099")).toHaveLength(2));
    for (const seguido of ["Ganadero", "Mercantil", "0043"])
      await expect(canvas.getByText(seguido)).toBeInTheDocument();
  },
};

const FRASES: Campos = [
  {
    name: "notes",
    hint: "Lo ve quien cobra",
    as: ({ set }: FieldControl) => (
      <button type="button" onClick={() => set("Llamar antes")}>
        Llamar antes
      </button>
    ),
  },
];

export const ConElControlDeLaAplicacion: Story = {
  render: () => <Ventas campos={FRASES} />,
  play: async ({ canvasElement }) => {
    const { ventana } = await cambiar(canvasElement, 2);
    await expect(ventana.getByText("Lo ve quien cobra")).toBeInTheDocument();
    await userEvent.click(ventana.getByRole("button", { name: "Llamar antes" }));
    await userEvent.click(ventana.getByRole("button", { name: "Cambiar en 2" }));
    await expect(await ventana.findByText("2 hechos")).toBeInTheDocument();
  },
};
