import type { ResourceRef } from "@sincpro/web-composer";
import {
  type ApplicationModule,
  defineList,
  defineView,
  entityView,
  listView,
  RecordScreen,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { Block } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BookOpen, ReceiptText, Store } from "lucide-react";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import {
  AGOSTO,
  type Cuota,
  cuotaMeta,
  cuotas,
  nuevosPagos,
  OCTUBRE,
} from "./support/cuotas";

const meta: Meta = {
  title: "Casos de uso/138 · Una cuota, varias vistas",
  parameters: {
    docs: {
      description: {
        component:
          "Un registro es uno solo y se mira de varias formas: la cuota como **comprobante**, como **asiento contable**, o el mismo formulario **en caja**. Cada vista se declara con `defineView(cuotas, { id, title, when, record })` y la trae **el módulo que la conoce**: el asiento es de Contabilidad, y Pagos no sabe que existe. La ficha ofrece las que valen para ese registro, cada una tiene su enlace, y una lista con su filtro puede abrir directo en la suya (`opens`). Si el módulo no está, no hay vista, y un enlace viejo muestra la cuota igual.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/* ── Pagos: su ficha, su comprobante, y la misma ficha en otro contexto ────────────────────── */

function Comprobante() {
  const { record } = useScreenRecord(cuotas);
  return (
    <Block title={`Comprobante de ${record.concepto}`}>
      Recibimos la cuota. {record.nota}
    </Block>
  );
}

const comprobante = defineView<Cuota>(cuotas, {
  id: "pagos.comprobante",
  title: "Comprobante",
  icon: ReceiptText,
  when: { field: "estado", operator: "=", value: "PAGADA" },
  record: () => (
    <RecordScreen entity={cuotas}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <Comprobante />
      </RecordScreen.Paper>
    </RecordScreen>
  ),
});

/** The same form, in the context of the cash register: what is asked there, and nothing else. */
const enCaja = defineView<Cuota>(cuotas, {
  id: "pagos.caja",
  title: "En caja",
  icon: Store,
  when: (cuota) => cuota.estado === "PENDIENTE",
  record: () => <RecordScreen entity={cuotas} fields={["nota"]} />,
});

/* ── Contabilidad: conoce la cuota; Pagos no la conoce a ella ──────────────────────────────── */

function Asiento() {
  const { record } = useScreenRecord(cuotas);
  return (
    <Block title="Asiento contable">
      Caja al debe, cuotas por cobrar al haber: {record.concepto}
    </Block>
  );
}

const asiento = defineView<Cuota>(cuotas, {
  id: "contabilidad.asiento",
  title: "Asiento contable",
  icon: BookOpen,
  after: "pagos.comprobante",
  when: (cuota) => cuota.estado === "PAGADA",
  // A chunk of its own, asked for when somebody opens it.
  load: async () => ({
    record: () => (
      <RecordScreen entity={cuotas}>
        <RecordScreen.Rail />
        <RecordScreen.Paper>
          <Asiento />
        </RecordScreen.Paper>
      </RecordScreen>
    ),
  }),
});

/** A list with its cut, whose records open as what they are looked for. */
const porContabilizar = defineList<Cuota>(cuotas, {
  id: "por-contabilizar",
  title: "Por contabilizar",
  criteria: { selection: { field: "estado", operator: "=", value: "PAGADA" } },
  columns: ["concepto", "estado"],
  opens: asiento,
});

const contabilidad: ApplicationModule = {
  name: "contabilidad",
  views: [asiento, listView(porContabilizar)],
};

function Producto({
  start,
  sinContabilidad = false,
}: {
  start: ResourceRef;
  sinContabilidad?: boolean;
}) {
  const modules = useMemo(() => {
    const { pagosBoundedContext } = nuevosPagos();
    const pagos: ApplicationModule = {
      name: "pagos",
      boundedContexts: [pagosBoundedContext],
      entities: [cuotas],
      metas: { [cuotas.key]: cuotaMeta },
      views: [entityView(cuotas, { name: "Cuotas" }), comprobante, enCaja],
    };
    return sinContabilidad ? [pagos] : [pagos, contabilidad];
  }, [sinContabilidad]);
  return <UserWorkspace modules={modules} start={start} currency="BOB" />;
}

/** The ways of looking at it that a record offers: the strip over its screen. */
const ofrece = (canvas: ReturnType<typeof within>, name: string) =>
  canvas.queryByRole("tab", { name });

export const CadaModuloTraeLaSuya: Story = {
  render: () => <Producto start={cuotas.ref(AGOSTO)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Paid: its receipt and its journal entry; the cash register is for what is still owed.
    const alAsiento = await canvas.findByRole("tab", { name: "Asiento contable" });
    await expect(ofrece(canvas, "Comprobante")).toBeVisible();
    await expect(ofrece(canvas, "En caja")).toBeNull();

    await userEvent.click(alAsiento);
    await expect(
      await canvas.findByText(/Caja al debe, cuotas por cobrar al haber: Agosto/),
    ).toBeVisible();
    // The tab says which of the two it is, and from here one goes to the others — and back.
    await waitFor(() =>
      expect(canvas.getAllByText("Agosto · Asiento contable").length).toBeGreaterThan(0),
    );
    await expect(ofrece(canvas, "Asiento contable")).toHaveAttribute("aria-selected", "true");
    await userEvent.click(await canvas.findByRole("tab", { name: "Comprobante" }));
    await expect(await canvas.findByText(/Recibimos la cuota/)).toBeVisible();
    await userEvent.click(await canvas.findByRole("tab", { name: "Cuota" }));
    await expect(await canvas.findByRole("textbox", { name: "Nota" })).toBeVisible();
  },
};

export const ElMismoFormularioEnOtroContexto: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Una cuota pendiente se abre también «En caja»: es la misma ficha, con el mismo borrador y las mismas reglas, y solo lo que se pregunta en el mostrador.",
      },
    },
  },
  render: () => <Producto start={cuotas.ref(OCTUBRE)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Vence")).toBeVisible();
    await expect(ofrece(canvas, "Comprobante")).toBeNull();
    await userEvent.click(await canvas.findByRole("tab", { name: "En caja" }));
    await waitFor(() => expect(canvas.queryByText("Vence")).toBeNull());
    const nota = await canvas.findByRole("textbox", { name: "Nota" });
    await userEvent.type(nota, "Vuelve mañana");
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    // Stored from there, the record's own screen has it: it is the same record.
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    await userEvent.click(await canvas.findByRole("tab", { name: "Cuota" }));
    await expect(await canvas.findByText("Vence")).toBeVisible();
    await expect(await canvas.findByRole("textbox", { name: "Nota" })).toHaveValue(
      "Vuelve mañana",
    );
  },
};

export const UnaListaAbreEnSuVista: Story = {
  render: () => <Producto start={porContabilizar.ref()} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: /Agosto|CUOTA-08/ }));
    await expect(await canvas.findByText(/Caja al debe/)).toBeVisible();
  },
};

export const SinElModuloNoHayVista: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Esta aplicación no instaló Contabilidad. El enlace guardado al asiento sigue siendo el de la cuota, así que muestra la cuota.",
      },
    },
  },
  render: () => <Producto start={asiento.ref(AGOSTO)} sinContabilidad />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("textbox", { name: "Nota" })).toHaveValue(
      "Pagada en ventanilla",
    );
    await expect(ofrece(canvas, "Asiento contable")).toBeNull();
    await expect(ofrece(canvas, "Comprobante")).toBeVisible();
  },
};
