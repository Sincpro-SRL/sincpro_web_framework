import {
  BoundedContext,
  boundedContextOperations,
  defineMeta,
  entityFromService,
  field,
  type RecordService,
} from "@sincpro/client-framework";
import { type Bucket, type Criteria, fromRows, type Page } from "@sincpro/criteria";
import {
  EntityPicker,
  entityView,
  FrameworkProvider,
  SincproApp,
} from "@sincpro/web-framework";
import { Field } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

const meta: Meta = {
  title: "Casos de uso/135 · Registros de donde sea",
  parameters: {
    docs: {
      description: {
        component:
          "Un banco, una planilla, una tabla en el equipo: registros sin contrato ni servidor de Sincpro. La aplicación escribe **una clase** con lo que sabe hacer (`search`, `group`, `read`, `write`, `remove`) y `entityFromService` la vuelve una entidad: la lista, la ficha, el «Nuevo» y el selector del framework la usan como a cualquier otra. Lo que la clase no hace, ninguna pantalla lo ofrece. Cada cosa que se pide es un caso de uso de su bounded context, con sus reglas y su traza.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** A movement of the bank, with something to say by itself. */
class Movimiento {
  constructor(
    readonly id: number,
    readonly cuenta: string,
    readonly detalle: string,
    readonly monto: number,
  ) {}
  get esIngreso() {
    return this.monto > 0;
  }
}

const movimientoMeta = defineMeta({
  aggregate: "Movimiento",
  identity: "id",
  display: "detalle",
  name: { default: "Movimientos" },
  search: ["detalle", "cuenta"],
  fields: {
    id: field.integer({ label: "Número", readonly: true }),
    cuenta: { ...field.text({ label: "Cuenta", required: true }), groupable: true },
    detalle: field.text({ label: "Detalle", required: true }),
    monto: field.number({ label: "Monto" }),
  },
});

const DETALLES = ["Depósito", "Transferencia", "Pago de luz", "Comisión"];

/** The bank's own service: here in memory; it could be its API, a file or SQLite. */
class MovimientosDelBanco implements RecordService<Movimiento, number> {
  private filas = Array.from(
    { length: 42 },
    (_, at) =>
      new Movimiento(
        at + 1,
        at % 3 === 0 ? "Ahorro" : "Corriente",
        `${DETALLES[at % DETALLES.length]} ${at + 1}`,
        (at % 5) * 100 - 150,
      ),
  );
  private fuente() {
    return fromRows(this.filas, { identity: "id" });
  }
  async search(criteria: Criteria<Movimiento>): Promise<Page<Movimiento>> {
    return this.fuente().read(criteria);
  }
  async group(criteria: Criteria<Movimiento>): Promise<Page<Bucket<Movimiento>>> {
    return this.fuente().group!(criteria);
  }
  read(id: number) {
    return this.filas.find((una) => una.id === id);
  }
  write(
    original: Movimiento | undefined,
    { cuenta = "", detalle = "", monto = 0 }: Partial<Movimiento>,
  ) {
    // The bank gives the number: a new one has none until it is stored.
    const guardado = new Movimiento(
      original?.id ?? this.filas.length + 1,
      cuenta,
      detalle,
      monto,
    );
    this.filas = [...this.filas.filter((una) => una.id !== guardado.id), guardado];
    return guardado;
  }
}

function banco() {
  const bancoBoundedContext = new BoundedContext("banco");
  const movimientos = entityFromService<Movimiento, number>(
    "banco:movimiento",
    new MovimientosDelBanco(),
    { boundedContext: bancoBoundedContext, meta: movimientoMeta },
  );
  return { movimientos, operaciones: boundedContextOperations(bancoBoundedContext) };
}

function Workspace() {
  const [{ movimientos, operaciones }] = useState(banco);
  const vistas = useMemo(
    () => [entityView(movimientos, { operations: operaciones, name: "Movimientos" })],
    [movimientos, operaciones],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
        operations={operaciones}
        views={vistas}
        entities={[movimientos]}
        start={movimientos.ref()}
      />
    </div>
  );
}

export const ListaYFicha: Story = {
  render: () => <Workspace />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByText("Depósito 1"));
    const detalle = await canvas.findByRole("textbox", { name: /Detalle/ });
    await userEvent.clear(detalle);
    await userEvent.type(detalle, "Depósito corregido");
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    await expect(await canvas.findByDisplayValue("Depósito corregido")).toBeVisible();
  },
};

export const UnoNuevo: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Quien guarda le da el número: hasta entonces el registro no tiene, y al guardarlo la ficha queda abierta en él.",
      },
    },
  },
  render: () => <Workspace />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Depósito 1");
    await userEvent.click(canvas.getByRole("button", { name: /Nuevo/ }));
    await userEvent.type(await canvas.findByRole("textbox", { name: /Cuenta/ }), "Ahorro");
    await userEvent.type(canvas.getByRole("textbox", { name: /Detalle/ }), "Intereses");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    // Stored under the number the bank gave it, and open there: the next one is another.
    await expect(await canvas.findByRole("heading", { name: "Intereses" })).toBeVisible();
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    await expect(await canvas.findByDisplayValue("Intereses")).toBeVisible();
  },
};

export const ElegirUno: Story = {
  render: function Render() {
    const [{ movimientos, operaciones }] = useState(banco);
    const [elegido, setElegido] = useState("");
    return (
      <FrameworkProvider operations={operaciones} entities={[movimientos]} locale="es">
        <div className="max-w-md p-6">
          <Field label="Movimiento">
            <EntityPicker entity={movimientos} value={elegido} onChange={setElegido} />
          </Field>
          <p aria-label="Elegido">{elegido}</p>
        </div>
      </FrameworkProvider>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("combobox"));
    await userEvent.click(await page.findByRole("option", { name: /Comisión 40/ }));
    await expect(await canvas.findByLabelText("Elegido")).toHaveTextContent("40");
  },
};
