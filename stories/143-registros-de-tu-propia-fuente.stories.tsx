import {
  BoundedContext,
  Command,
  defineMeta,
  entity,
  field,
  MemoryRepository,
  type OperationTransport,
  type RecordRepository,
  records,
  servicesWith,
} from "@sincpro/client-framework";
import type { Criteria } from "@sincpro/criteria";
import { answer } from "@sincpro/criteria/engine";
import type { ResourceRef } from "@sincpro/web-composer";
import {
  type ApplicationModule,
  defineAction,
  entityView,
  ListScreen,
  useListing,
  UserWorkspace,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { HandCoins, Trash2 } from "lucide-react";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

const meta: Meta = {
  title: "Casos de uso/143 · Registros de tu propia fuente",
  parameters: {
    docs: {
      description: {
        component:
          "Una lista y una ficha no piden un servidor: piden **registros**. Cuando están en otra parte —una tabla del teléfono, la API de un banco, filas que ya tenés— se escribe una clase con lo que sabe contestar y se la das a la entidad: `records(cuotaEntity, new CuotasDelBanco(banco))`. Todo lo demás es lo mismo: `EntityList`, `EntityRecord`, el buscador, las acciones. Lo que la clase no tiene no se ofrece: sin `save`, la ficha sólo se lee; sin `create`, no hay «Nuevo». Y cada pregunta pasa por un caso de uso de tu aplicación (`cobros.SearchCuota`, `cobros.SaveCuota`), donde se escribe una regla. En estas historias **nadie contesta del otro lado**: si algo preguntara a un servidor, fallaría.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/* ── Qué es una cuota, la tenga quien la tenga ─────────────────────────────────────────────── */

type Cuota = {
  id: string;
  concepto: string;
  monto: string;
  vence: string;
  estado: string;
  version: number;
};

const cuotaMeta = defineMeta({
  aggregate: "Cuota",
  identity: "id",
  name: "Cuota",
  display: "concepto",
  defaultOrder: "vence",
  search: ["concepto"],
  fields: {
    id: field.text({ readonly: true }),
    concepto: field.text({ label: "Concepto", required: true }),
    monto: field.number({ label: "Monto", exact: true }),
    vence: field.date({ label: "Vence" }),
    estado: field.choice(["abierta", "pagada", "condonada"], {
      label: "Estado",
      readonly: true,
      labels: { abierta: "Abierta", pagada: "Pagada", condonada: "Condonada" },
    }),
    version: field.integer({ readonly: true }),
  },
});
const cuotaEntity = entity<Cuota>("cobros:cuota", { model: "Cuota", meta: cuotaMeta });

const CUOTAS: Cuota[] = [
  { id: "c-1", concepto: "Cuota de enero", monto: "60.00", vence: "2027-01-31", estado: "abierta", version: 1 }, // prettier-ignore
  { id: "c-2", concepto: "Cuota de febrero", monto: "60.00", vence: "2027-02-28", estado: "abierta", version: 1 }, // prettier-ignore
  { id: "c-3", concepto: "Curso de estructuras", monto: "450.00", vence: "2027-03-15", estado: "pagada", version: 1 }, // prettier-ignore
];

/** Whoever asked a server would be told so. */
const nadie: OperationTransport = {
  call: ({ identity }) => Promise.reject(new Error(`Se preguntó a un servidor: ${identity}`)),
};

const COLUMNAS = ["concepto", "monto", "vence", "estado"] as const;

/* ── Filas que la aplicación ya tiene, con una acción suya ─────────────────────────────────── */

class CommandCondonar extends Command<Cuota> {
  constructor(readonly id: string) {
    super();
  }
}
class CommandOlvidar extends Command<null> {
  constructor(readonly id: string) {
    super();
  }
}
type Dependencias = { cuotas: MemoryRepository<Cuota> };
const { Feature } = servicesWith<Dependencias>();

class Condonar extends Feature<CommandCondonar, Cuota> {
  async execute({ id }: CommandCondonar) {
    const original = this.cuotas.get(id)!;
    return this.cuotas.save({ key: id, original, values: { estado: "condonada" } });
  }
}
class Olvidar extends Feature<CommandOlvidar, null> {
  async execute({ id }: CommandOlvidar) {
    this.cuotas.delete(id);
    return null;
  }
}

/** What the area brings: its dues, in memory, and what may be done with them. */
function cobros(): { modulo: ApplicationModule; cuotas: MemoryRepository<Cuota> } {
  const cuotas = new MemoryRepository(cuotaEntity, CUOTAS);
  const cobrosBoundedContext = new BoundedContext<Dependencias>("cobros")
    .addDependency("cuotas", cuotas)
    .feature(CommandCondonar, Condonar)
    .feature(CommandOlvidar, Olvidar);
  const cuotasDeAca = records(cuotaEntity, cuotas, { boundedContext: cobrosBoundedContext });

  const condonar = defineAction(cuotasDeAca, {
    id: "cobros.condonar",
    label: "Condonar",
    boundedContext: cobrosBoundedContext,
    command: (cuota) => new CommandCondonar(cuota.id),
    when: { field: "estado", operator: "=", value: "abierta" },
    primary: true,
    look: { icon: HandCoins },
  });
  /** It takes away: what it would do is said first, in the words of the application. */
  const olvidar = defineAction(cuotasDeAca, {
    id: "cobros.olvidar",
    label: "Olvidar la cuota",
    boundedContext: cobrosBoundedContext,
    command: (cuota) => new CommandOlvidar(cuota.id),
    rehearsal: (cuota) => ({
      text: `«${cuota.concepto}» deja de cobrarse, y no queda registro de ella.`,
      data: {},
    }),
    destructive: true,
    look: { icon: Trash2 },
  });
  const Cuotas = () => (
    <ListScreen listing={useListing(cuotasDeAca)} columns={[...COLUMNAS]} />
  );
  return {
    cuotas,
    modulo: {
      name: "cobros",
      entities: [cuotasDeAca],
      views: [entityView(cuotasDeAca, { name: "Cuotas", list: Cuotas })],
      actions: [condonar, olvidar],
    },
  };
}

function Aplicacion({ start }: { start: ResourceRef }) {
  const { modulo } = useMemo(cobros, []);
  return <UserWorkspace operations={nadie} modules={[modulo]} start={start} />;
}

const LISTA: ResourceRef = { domain: "cobros", kind: "cuota" };
const ENERO: ResourceRef = { ...LISTA, id: "c-1" };

const filaDe = async (canvasElement: HTMLElement, concepto: string) =>
  within((await within(canvasElement).findByText(concepto)).closest("tr")!);

export const LaMismaListaYLaMismaFicha: Story = {
  render: () => <Aplicacion start={ENERO} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const concepto = await canvas.findByRole("textbox", { name: /Concepto/ });
    await expect(concepto).toHaveValue("Cuota de enero");
    await userEvent.clear(concepto);
    await userEvent.type(concepto, "Cuota de enero de 2027");
    await userEvent.click(await canvas.findByRole("button", { name: /Guardar/ }));
    await waitFor(() => expect(canvas.queryByRole("button", { name: /Guardar/ })).toBeNull());
    await expect(canvas.getByRole("textbox", { name: /Concepto/ })).toHaveValue(
      "Cuota de enero de 2027",
    );
  },
};

export const SeBuscaYSeOrdenaIgual: Story = {
  render: () => <Aplicacion start={LISTA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Cuota de enero");
    await userEvent.type(canvas.getByRole("combobox"), "curso{Enter}");
    await waitFor(() => expect(canvas.queryByText("Cuota de enero")).toBeNull());
    await expect(canvas.getByText("Curso de estructuras")).toBeVisible();
  },
};

export const UnaAccionDeLaAplicacion: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "«Condonar» es un caso de uso de la aplicación: un `Command` y su `Feature`, no un pedido a un servidor. Se publica con `defineAction`, dando el `boundedContext` que lo ejecuta, y sale en la fila, en la ficha y en ⌘K como cualquier otra. La lista se vuelve a leer sola.",
      },
    },
  },
  render: () => <Aplicacion start={LISTA} />,
  play: async ({ canvasElement }) => {
    const enero = await filaDe(canvasElement, "Cuota de enero");
    await userEvent.click(enero.getByRole("button", { name: "Condonar" }));
    await waitFor(async () =>
      expect(
        (await filaDe(canvasElement, "Cuota de enero")).getByText("Condonada"),
      ).toBeVisible(),
    );
    // Offered only on the open ones.
    const curso = await filaDe(canvasElement, "Curso de estructuras");
    await expect(curso.queryByRole("button", { name: "Condonar" })).toBeNull();
  },
};

export const LaQueQuitaDiceAntesQueHaria: Story = {
  render: () => <Aplicacion start={LISTA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const enero = await filaDe(canvasElement, "Cuota de enero");
    await userEvent.click(enero.getByRole("button", { name: "Olvidar la cuota" }));
    const ventana = within(await page.findByRole("dialog", { name: "Olvidar la cuota" }));
    await waitFor(() =>
      expect(ventana.getByText(/«Cuota de enero» deja de cobrarse/)).toBeVisible(),
    );
    await expect(canvas.getByText("Cuota de enero")).toBeInTheDocument();
    await userEvent.click(ventana.getByRole("button", { name: "Hacerlo" }));
    await waitFor(() => expect(canvas.queryByText("Cuota de enero")).toBeNull());
  },
};

export const SeEliminaDiciendoCual: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "«Eliminar» pregunta antes, también acá: a un servidor se le pide qué haría, y de tu fuente se dice cuál se va. Hasta que alguien confirma no se toca nada.",
      },
    },
  },
  render: () => <Aplicacion start={ENERO} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByRole("textbox", { name: /Concepto/ });
    await userEvent.click(canvas.getByRole("button", { name: /Más/ }));
    await userEvent.click(await page.findByRole("menuitem", { name: /^Eliminar/ }));
    const ventana = within(await page.findByRole("dialog", { name: "Eliminar" }));
    await waitFor(() =>
      expect(ventana.getByText("«Cuota de enero» se elimina.")).toBeVisible(),
    );
    await userEvent.click(ventana.getByRole("button", { name: "Hacerlo" }));
    await waitFor(() =>
      expect(canvas.queryByRole("textbox", { name: /Concepto/ })).toBeNull(),
    );
  },
};

/* ── La API de otra empresa: lista y abre, y no guarda nada ────────────────────────────────── */

type Movimiento = { referencia: string; glosa: string; total: number; fecha: string };
const MOVIMIENTOS: Movimiento[] = [
  { referencia: "B-77", glosa: "Depósito de María", total: 6000, fecha: "2027-01-04" },
  { referencia: "B-78", glosa: "Depósito de Juan", total: 12050, fecha: "2027-01-06" },
];

class CuotasDelBanco implements RecordRepository<Cuota> {
  constructor(private readonly movimientos: readonly Movimiento[]) {}

  /** The bank speaks in cents and in its own words: here they are dues. */
  private cuota({ referencia, glosa, total, fecha }: Movimiento): Cuota {
    return {
      id: referencia,
      concepto: glosa,
      monto: (total / 100).toFixed(2),
      vence: fecha,
      estado: "pagada",
      version: 1,
    };
  }
  /** It filters nothing: what it brings is filtered, ordered and paged here. */
  async search(criteria: Criteria<Cuota>) {
    return answer(
      this.movimientos.map((one) => this.cuota(one)),
      criteria,
      cuotaMeta,
    );
  }
  async get(id: string) {
    const movimiento = this.movimientos.find(({ referencia }) => referencia === id);
    return movimiento === undefined ? null : this.cuota(movimiento);
  }
}

const enElBanco = records(cuotaEntity, new CuotasDelBanco(MOVIMIENTOS));
const banco: ApplicationModule = {
  name: "banco",
  entities: [enElBanco],
  views: [entityView(enElBanco, { name: "Pagado en el banco" })],
};

export const LoQueNoTieneNoSeOfrece: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "El banco lista sus movimientos y abre uno; no deja guardar ni crear. La clase tiene esos dos métodos y nada más, así que la lista no ofrece «Nuevo» y la ficha se lee, sin que nadie lo configure.",
      },
    },
  },
  render: () => <UserWorkspace operations={nadie} modules={[banco]} start={LISTA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await expect(await canvas.findByText("Depósito de María")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /Nuev/ })).toBeNull();
    await userEvent.click(canvas.getByText("Depósito de Juan"));
    await expect((await page.findAllByText(/120,50/)).length).toBeGreaterThan(0);
    await expect(page.queryByRole("textbox", { name: /Concepto/ })).toBeNull();
  },
};
