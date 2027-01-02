import {
  BoundedContext,
  Command,
  defineEntity,
  defineMeta,
  field,
  type OperationTransport,
  Query,
  type RecordOf,
  servicesWith,
} from "@sincpro/client-framework";
import type { RowsAnswer } from "@sincpro/client-framework/contracts";
import type { Criteria } from "@sincpro/criteria";
import { answer } from "@sincpro/criteria/engine";
import {
  type ApplicationModule,
  defineAction,
  entityView,
  ListScreen,
  type ResourceRef,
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
          "Una lista y una ficha no piden un servidor: piden **quién contesta**. Cuando los registros están en otra parte —una tabla del teléfono, la API de un banco, filas que ya tenés— la entidad se define con los casos de uso de tu aplicación, a la vista y uno por uno: `collection: { search }` y `record: { get, save, remove, commands }`. Todo lo demás es lo mismo: `EntityList`, `EntityRecord`, el buscador, las acciones. Lo que no se escribe no se ofrece: sin `save`, la ficha sólo se lee; sin `create`, no hay «Nuevo». En estas historias **nadie contesta del otro lado**: si algo preguntara a un servidor, fallaría.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/* ── Qué es una cuota, la tenga quien la tenga ─────────────────────────────────────────────── */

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
  },
});
type Cuota = RecordOf<typeof cuotaMeta>;

const CUOTAS: Cuota[] = [
  { id: "c-1", concepto: "Cuota de enero", monto: "60.00", vence: "2027-01-31", estado: "abierta" }, // prettier-ignore
  { id: "c-2", concepto: "Cuota de febrero", monto: "60.00", vence: "2027-02-28", estado: "abierta" }, // prettier-ignore
  { id: "c-3", concepto: "Curso de estructuras", monto: "450.00", vence: "2027-03-15", estado: "pagada" }, // prettier-ignore
];

/** Whoever asked a server would be told so. */
const nadie: OperationTransport = {
  call: ({ identity }) => Promise.reject(new Error(`Se preguntó a un servidor: ${identity}`)),
};

/* ── Quién las tiene, y qué se puede hacer con ellas: los casos de uso de «cobros» ─────────── */

/** Here they are in memory; on a phone it would be a table, and nothing below would change. */
class CuotasEnMemoria {
  private readonly guardadas = new Map(CUOTAS.map((cuota) => [cuota.id, cuota]));

  search(pregunta: Criteria<Cuota>): RowsAnswer<Cuota> {
    return answer([...this.guardadas.values()], pregunta, cuotaMeta);
  }
  get(id: string): Cuota | null {
    return this.guardadas.get(id) ?? null;
  }
  save(id: string, cambios: Partial<Cuota>): Cuota {
    const cuota = { ...this.guardadas.get(id)!, ...cambios };
    this.guardadas.set(id, cuota);
    return cuota;
  }
  remove(id: string): void {
    this.guardadas.delete(id);
  }
}

class QueryBuscarCuotas extends Query<RowsAnswer<Cuota>> {
  constructor(readonly pregunta: Criteria<Cuota>) {
    super();
  }
}
class QueryLeerCuota extends Query<Cuota | null> {
  constructor(readonly id: string) {
    super();
  }
}
class CommandGuardarCuota extends Command<Cuota> {
  constructor(
    readonly id: string,
    readonly cambios: Partial<Cuota>,
  ) {
    super();
  }
}
class CommandCondonarCuota extends Command<Cuota> {
  constructor(readonly id: string) {
    super();
  }
}
class CommandOlvidarCuota extends Command<null> {
  constructor(readonly id: string) {
    super();
  }
}

type Dependencias = { cuotas: CuotasEnMemoria };
const { Feature } = servicesWith<Dependencias>();

class BuscarCuotas extends Feature<QueryBuscarCuotas, RowsAnswer<Cuota>> {
  async execute({ pregunta }: QueryBuscarCuotas) {
    return this.cuotas.search(pregunta);
  }
}
class LeerCuota extends Feature<QueryLeerCuota, Cuota | null> {
  async execute({ id }: QueryLeerCuota) {
    return this.cuotas.get(id);
  }
}
class GuardarCuota extends Feature<CommandGuardarCuota, Cuota> {
  async execute({ id, cambios }: CommandGuardarCuota) {
    return this.cuotas.save(id, cambios);
  }
}
class CondonarCuota extends Feature<CommandCondonarCuota, Cuota> {
  async execute({ id }: CommandCondonarCuota) {
    return this.cuotas.save(id, { estado: "condonada" });
  }
}
class OlvidarCuota extends Feature<CommandOlvidarCuota, null> {
  async execute({ id }: CommandOlvidarCuota) {
    this.cuotas.remove(id);
    return null;
  }
}

/** What the area brings: its dues, who answers each thing of them, and two actions. */
function cobros(): ApplicationModule {
  const cobrosBoundedContext = new BoundedContext<Dependencias>("cobros")
    .addDependency("cuotas", new CuotasEnMemoria())
    .feature(QueryBuscarCuotas, BuscarCuotas)
    .feature(QueryLeerCuota, LeerCuota)
    .feature(CommandGuardarCuota, GuardarCuota)
    .feature(CommandCondonarCuota, CondonarCuota)
    .feature(CommandOlvidarCuota, OlvidarCuota);

  const cuotaEntity = defineEntity({
    name: "Cuota",
    boundedContext: cobrosBoundedContext,
    meta: cuotaMeta,
    collection: {
      search: (pregunta, call) =>
        cobrosBoundedContext.execute(new QueryBuscarCuotas(pregunta), call),
    },
    record: {
      get: (id, call) => cobrosBoundedContext.execute(new QueryLeerCuota(id), call),
      save: ({ id, values }, call) =>
        cobrosBoundedContext.execute(new CommandGuardarCuota(id, values), call),
      remove: ({ id }, call) =>
        cobrosBoundedContext.execute(new CommandOlvidarCuota(id), call),
      commands: {
        condonar: ({ id }, _asked, call) =>
          cobrosBoundedContext.execute(new CommandCondonarCuota(id), call),
        olvidar: ({ id }, _asked, call) =>
          cobrosBoundedContext.execute(new CommandOlvidarCuota(id), call),
      },
    },
  });

  const condonar = defineAction(cuotaEntity, {
    id: "cobros.condonar",
    label: "Condonar",
    command: cuotaEntity.record.commands.condonar,
    when: ["estado", "=", "abierta"],
    primary: true,
    look: { icon: HandCoins },
  });
  /** It takes away: what it would do is said first, in the words of the application. */
  const olvidar = defineAction(cuotaEntity, {
    id: "cobros.olvidar",
    label: "Olvidar la cuota",
    command: cuotaEntity.record.commands.olvidar,
    rehearsal: (cuota) => ({
      text: `«${cuota.concepto}» deja de cobrarse, y no queda registro de ella.`,
      data: {},
    }),
    destructive: true,
    look: { icon: Trash2 },
  });
  const Cuotas = () => (
    <ListScreen entity={cuotaEntity} columns={["concepto", "monto", "vence", "estado"]} />
  );
  return {
    name: "cobros",
    entities: [cuotaEntity],
    views: [entityView(cuotaEntity, { name: "Cuotas", list: Cuotas })],
    actions: [condonar, olvidar],
  };
}

function Aplicacion({ start }: { start: ResourceRef }) {
  const modulo = useMemo(cobros, []);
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
          "«Condonar» es un caso de uso de la aplicación: un `Command` y su `Feature`, no un pedido a un servidor. Está entre los `commands` del registro y se publica con `defineAction`: sale en la fila, en la ficha y en ⌘K como cualquier otra. La lista se vuelve a leer sola.",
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

/** The bank's API: it speaks in cents and in its own words, and it filters nothing. */
const MOVIMIENTOS: Movimiento[] = [
  { referencia: "B-77", glosa: "Depósito de María", total: 6000, fecha: "2027-01-04" },
  { referencia: "B-78", glosa: "Depósito de Juan", total: 12050, fecha: "2027-01-06" },
];

/** Its movements as dues: the words of the bank stop here. */
const pagadasEnElBanco = async (): Promise<Cuota[]> =>
  MOVIMIENTOS.map(({ referencia, glosa, total, fecha }) => ({
    id: referencia,
    concepto: glosa,
    monto: (total / 100).toFixed(2),
    vence: fecha,
    estado: "pagada",
  }));

const pagoEntity = defineEntity({
  name: "Pago",
  boundedContext: "banco",
  meta: cuotaMeta,
  // What it brings whole is filtered, ordered and paged here.
  collection: { search: pagadasEnElBanco },
  record: {
    get: async (id) => (await pagadasEnElBanco()).find((pago) => pago.id === id) ?? null,
  },
});
const banco: ApplicationModule = {
  name: "banco",
  entities: [pagoEntity],
  views: [entityView(pagoEntity, { name: "Pagado en el banco" })],
};

export const LoQueNoTieneNoSeOfrece: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "El banco lista sus movimientos y abre uno; no deja guardar ni crear. Se escriben esas dos funciones y nada más, así que la lista no ofrece «Nuevo» y la ficha se lee, sin que nadie lo configure.",
      },
    },
  },
  render: () => (
    <UserWorkspace operations={nadie} modules={[banco]} start={pagoEntity.ref()} />
  ),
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
