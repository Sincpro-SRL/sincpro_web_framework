import {
  BoundedContext,
  Command,
  defineCollection,
  defineEntity,
  defineMeta,
  defineRecord,
  field,
  Query,
  type RecordOf,
  servicesWith,
} from "@sincpro/client-framework";
import type { RowsAnswer } from "@sincpro/client-framework/contracts";
import type { Criteria } from "@sincpro/criteria";
import { answer } from "@sincpro/criteria/engine";
import {
  type ApplicationModule,
  type Collection,
  CollectionList,
  EntityList,
  entityView,
  presented,
  RecordForm,
  RecordPicker,
  useCollection,
  useRecord,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Block, Button, Field } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { DoorClosed } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

const meta: Meta = {
  title: "Casos de uso/144 · Un nivel a la vez",
  parameters: {
    docs: {
      description: {
        component:
          "Lo mismo —unas salas, un asiento— hecho **un nivel a la vez**. Cada nivel se usa solo y está hecho con las piezas públicas del de abajo:\n\n| Nivel | Qué es | Qué se escribe |\n|---|---|---|\n| 0 · Estructura | qué es un dato | `defineMeta` — o nada: se lee de las filas |\n| 2 · Caso de uso | qué se hace con él | `Query`, `Command`, `Feature` |\n| 3 · Colección y registro | **muchos** datos, o **uno**, con todo lo que se les puede pedir | `useCollection(…)`, `useRecord(…)` |\n| 4 · Componentes de datos | cómo se ven | `<CollectionList collection>`, `<RecordForm record>`, `<RecordPicker from>` |\n| 5 · Entidad | un nombre para los dos | `defineEntity` y `<EntityList entity>` |\n\nUna colección y un registro no se mezclan: una tiene páginas, búsqueda, grupos y elegidos; el otro, lo que se escribió, lo que falta y cómo se guarda. Ninguno sabe de dónde salen sus datos.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const descripcion = (story: string) => ({ docs: { description: { story } } });
const Pantalla = ({ children }: { children: ReactNode }) => (
  <div className="flex max-w-3xl flex-col gap-4 p-6">{children}</div>
);

/** What a table says, row by row: the text of its cells. */
const filas = (root: HTMLElement) =>
  [...root.querySelectorAll("tbody tr")].map((fila) =>
    [...fila.querySelectorAll("td")].map((celda) => celda.textContent?.trim() ?? ""),
  );

/* ── Filas escritas a mano: sin modelo, sin nombre y sin servidor ──────────────────────────── */

const SALAS = [
  { id: "auditorio", sala: "Auditorio", piso: 1, capacidad: 120 },
  { id: "taller", sala: "Taller de soldadura", piso: 0, capacidad: 16 },
  { id: "aula-101", sala: "Aula 101", piso: 1, capacidad: 30 },
  { id: "aula-201", sala: "Aula 201", piso: 2, capacidad: 24 },
];

export const FilasEscritasAMano: Story = {
  parameters: descripcion(
    "Una lista sobre **cualquier estructura**: cuatro objetos escritos en la pantalla. Se busca, se ordena y se agrupa sin declarar nada; las palabras de las columnas salen de los nombres de los campos.\n\n```tsx\nconst salas = useCollection(SALAS);\nreturn <CollectionList collection={salas} />;\n```",
  ),
  render: function Render() {
    const salas = useCollection(SALAS);
    return (
      <Pantalla>
        <CollectionList
          collection={salas}
          title="Salas"
          columns={["sala", "piso", "capacidad"]}
        />
      </Pantalla>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Auditorio")).toBeVisible();
    await expect(filas(canvasElement)).toHaveLength(4);
    await userEvent.click(canvas.getByRole("button", { name: "Capacidad" }));
    await waitFor(() => expect(filas(canvasElement)[0]?.join(" ")).toMatch(/Taller/));
    await userEvent.type(canvas.getByRole("combobox"), "aula{Enter}");
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(2));
  },
};

/* ── La misma lista, con lo que es cada dato ───────────────────────────────────────────────── */

const salaMeta = defineMeta({
  identity: "id",
  display: "sala",
  name: "Salas",
  search: ["sala"],
  defaultOrder: "sala",
  fields: {
    id: field.text({ readonly: true }),
    sala: field.text({ label: "Sala", required: true }),
    piso: field.integer({ label: "Piso" }),
    capacidad: field.integer({ label: "Personas" }),
    estado: field.choice(["libre", "ocupada", "cerrada"], {
      label: "Estado",
      readonly: true,
      labels: { libre: "Libre", ocupada: "Ocupada", cerrada: "Cerrada" },
    }),
  },
});
/** The type is the structure's: it is written once. */
type Sala = RecordOf<typeof salaMeta>;

const DEL_EDIFICIO: readonly Sala[] = SALAS.map((sala, lugar) => ({
  ...sala,
  estado: lugar === 1 ? "ocupada" : "libre",
}));

/** Many of them, and how they look: no name, no service, no server. */
const salasDelEdificio = presented(defineCollection({ meta: salaMeta, rows: DEL_EDIFICIO }), {
  tones: { estado: { libre: "good", ocupada: "warn", cerrada: "bad" } },
});

export const ConLoQueEsCadaDato: Story = {
  parameters: descripcion(
    "Con `defineMeta` la misma lista sabe cómo se llama cada campo, cuáles son las opciones de un estado y por qué se busca. El tipo de TypeScript sale de ahí (`RecordOf<typeof salaMeta>`): se escribe una sola vez. `presented` le pone los colores.",
  ),
  render: function Render() {
    const salas = useCollection(salasDelEdificio);
    return (
      <Pantalla>
        <CollectionList
          collection={salas}
          columns={["sala", "capacidad", "estado"]}
          views={["table", "board"]}
        />
      </Pantalla>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Ocupada")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Personas" })).toBeVisible();
  },
};

/* ── La misma lista, y quien contesta es un caso de uso de la aplicación ───────────────────── */

class QueryBuscarSalas extends Query<RowsAnswer<Sala>> {
  constructor(readonly pregunta: Criteria<Sala>) {
    super();
  }
}
class QueryLeerSala extends Query<Sala | null> {
  constructor(readonly id: string) {
    super();
  }
}
class CommandGuardarSala extends Command<Sala> {
  constructor(
    readonly id: string,
    readonly cambios: Partial<Sala>,
  ) {
    super();
  }
}
class CommandCerrarSala extends Command<Sala> {
  constructor(readonly id: string) {
    super();
  }
}
class SalaOcupada extends Error {
  static readonly failureKind = "domain";
}

type Dependencias = { salas: Map<string, Sala> };
const { Feature } = servicesWith<Dependencias>();
class BuscarSalas extends Feature<QueryBuscarSalas, RowsAnswer<Sala>> {
  async execute({ pregunta }: QueryBuscarSalas) {
    return answer([...this.salas.values()], pregunta, salaMeta);
  }
}
class LeerSala extends Feature<QueryLeerSala, Sala | null> {
  async execute({ id }: QueryLeerSala) {
    return this.salas.get(id) ?? null;
  }
}
class GuardarSala extends Feature<CommandGuardarSala, Sala> {
  async execute({ id, cambios }: CommandGuardarSala) {
    const sala = { ...this.salas.get(id)!, ...cambios };
    this.salas.set(id, sala);
    return sala;
  }
}
/** The rule is the area's, whoever asks: a room in use is not closed. */
class CerrarSala extends Feature<CommandCerrarSala, Sala> {
  async execute({ id }: CommandCerrarSala) {
    const sala = this.salas.get(id)!;
    if (sala.estado === "ocupada") throw new SalaOcupada(`${sala.sala} está en uso`);
    const cerrada: Sala = { ...sala, estado: "cerrada" };
    this.salas.set(id, cerrada);
    return cerrada;
  }
}

/** «reservas»: many of its rooms, and one. Each thing says who answers it. */
function reservas() {
  const reservasBoundedContext = new BoundedContext<Dependencias>("reservas")
    .addDependency("salas", new Map(DEL_EDIFICIO.map((sala) => [sala.id, sala])))
    .feature(QueryBuscarSalas, BuscarSalas)
    .feature(QueryLeerSala, LeerSala)
    .feature(CommandGuardarSala, GuardarSala)
    .feature(CommandCerrarSala, CerrarSala);

  const salas = defineCollection({
    meta: salaMeta,
    name: "Sala",
    search: (pregunta, call) =>
      reservasBoundedContext.execute(new QueryBuscarSalas(pregunta), call),
  });
  const sala = defineRecord({
    meta: salaMeta,
    name: "Sala",
    get: (id, call) => reservasBoundedContext.execute(new QueryLeerSala(id), call),
    save: ({ id, values }, call) =>
      reservasBoundedContext.execute(new CommandGuardarSala(id, values), call),
    commands: {
      cerrar: ({ id }, _pedido, call) =>
        reservasBoundedContext.execute(new CommandCerrarSala(id), call),
    },
  });
  return { salas, sala };
}

export const LoContestaUnCasoDeUso: Story = {
  parameters: descripcion(
    "La pantalla es la misma: cambió **quién contesta**. Buscar, ordenar y pasar de página llegan a `BuscarSalas` como un `Criteria`; «Cerrar» es `CerrarSala`, y su regla —una sala en uso no se cierra— vale para quien la pida.\n\n```tsx\nconst salas = defineCollection({\n  meta: salaMeta,\n  search: (pregunta, call) => reservas.execute(new QueryBuscarSalas(pregunta), call),\n});\n```",
  ),
  render: function Render() {
    const { salas, sala } = useMemo(reservas, []);
    const collection = useCollection(salas);
    return (
      <Pantalla>
        <CollectionList
          collection={collection}
          record={sala}
          columns={["sala", "capacidad", "estado"]}
          commands={[
            {
              command: sala.commands.cerrar,
              label: "Cerrar",
              icon: DoorClosed,
              when: ["estado", "!=", "cerrada"],
            },
          ]}
        />
      </Pantalla>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const filaDe = async (sala: string) =>
      within((await canvas.findByText(sala)).closest("tr")!);
    await userEvent.click(
      (await filaDe("Auditorio")).getByRole("button", { name: "Cerrar" }),
    );
    await waitFor(async () =>
      expect((await filaDe("Auditorio")).getByText("Cerrada")).toBeVisible(),
    );
    const taller = await filaDe("Taller de soldadura");
    await userEvent.click(taller.getByRole("button", { name: "Cerrar" }));
    await expect(
      (await page.findAllByText(/Taller de soldadura está en uso/))[0],
    ).toBeVisible();
  },
};

/* ── Un componente de la aplicación que pide una colección ─────────────────────────────────── */

const lineaMeta = defineMeta({
  identity: "id",
  display: "cuenta",
  search: ["cuenta"],
  fields: {
    id: field.text({ readonly: true }),
    cuenta: field.text({ label: "Cuenta" }),
    debe: field.number({ label: "Debe", exact: true, total: "sum" }),
    haber: field.number({ label: "Haber", exact: true, total: "sum" }),
  },
});
type Linea = RecordOf<typeof lineaMeta>;

/** The lines of a journal entry, whoever has them. It is handed a collection, with everything that
 *  can be asked of one — pages, order, totals —, and asks for nothing else. */
function LineasDelAsiento({ lineas }: { lineas: Collection<Linea> }) {
  return (
    <CollectionList
      collection={lineas}
      columns={["cuenta", "debe", "haber"]}
      search={false}
      embedded
    />
  );
}

const DE_UN_ASIENTO: readonly Linea[] = [
  { id: "1", cuenta: "111 Caja", debe: "113.00", haber: "0.00" },
  { id: "2", cuenta: "411 Ingresos por ventas", debe: "0.00", haber: "100.00" },
  { id: "3", cuenta: "213 Débito fiscal", debe: "0.00", haber: "13.00" },
];
/** The lines of a closing entry: two thousand, answered a page at a time. */
const DEL_CIERRE = Array.from({ length: 2_000 }, (_, lugar): Linea => {
  const monto = `${String((lugar % 40) + 1)}.00`;
  const numero = String(lugar + 1).padStart(4, "0");
  return {
    id: numero,
    cuenta: `5${numero} Gastos`,
    debe: lugar % 2 === 0 ? monto : "0.00",
    haber: lugar % 2 === 0 ? "0.00" : monto,
  };
});
const lineasDelCierre = defineCollection({
  meta: lineaMeta,
  search: async (pregunta: Criteria<Linea>) => answer(DEL_CIERRE, pregunta, lineaMeta),
});

export const UnComponentePideUnaColeccion: Story = {
  parameters: descripcion(
    "`LineasDelAsiento` es un componente **de la aplicación** que dibuja las líneas de un asiento. No sabe de dónde salen: se le pasa una **colección**, con todo lo que se le puede pedir. Arriba son tres líneas que la pantalla ya tiene; abajo, dos mil que se contestan de a página. Es el mismo componente, sin una condición adentro.\n\n```tsx\nfunction LineasDelAsiento({ lineas }: { lineas: Collection<Linea> }) { … }\n\n<LineasDelAsiento lineas={useCollection(asiento.lineas, { meta: lineaMeta })} />\n<LineasDelAsiento lineas={useCollection(lineasDelCierre, { pageSize: 5 })} />\n```",
  ),
  render: function Render() {
    const pocas = useCollection(DE_UN_ASIENTO, { meta: lineaMeta });
    const muchas = useCollection(lineasDelCierre, { pageSize: 5 });
    return (
      <Pantalla>
        <Block title="Asiento de una venta">
          <LineasDelAsiento lineas={pocas} />
        </Block>
        <Block title="Asiento de cierre">
          <LineasDelAsiento lineas={muchas} />
        </Block>
      </Pantalla>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const bloque = async (titulo: string) =>
      (await canvas.findByText(titulo)).closest<HTMLElement>("[data-ui='block']")!;
    const venta = await bloque("Asiento de una venta");
    await expect(filas(venta)).toHaveLength(3);
    // Every line is in hand: what the two sides add up to is at their foot.
    await expect(within(venta).getAllByText(/^113([.,]00)?$/)).toHaveLength(3);
    const cierre = await bloque("Asiento de cierre");
    await waitFor(() => expect(filas(cierre)).toHaveLength(5));
    await userEvent.click(within(cierre).getByRole("button", { name: "Página siguiente" }));
    await expect(await within(cierre).findByText("50006 Gastos")).toBeVisible();
  },
};

/* ── Uno solo: un registro ─────────────────────────────────────────────────────────────────── */

export const UnObjetoEnLaMano: Story = {
  parameters: descripcion(
    "Un **registro** es un solo dato con todo lo que se le puede hacer: escribirlo, saber qué falta, guardarlo. Acá es un objeto que la pantalla ya tiene, y guardar es una función suya. Nadie lo lee, nadie tiene un nombre.\n\n```tsx\nconst sala = useRecord(enLaMano, { meta: salaMeta, save: ({ values }) => cambiar(values) });\nreturn <RecordForm record={sala} />;\n```",
  ),
  render: function Render() {
    const [enLaMano, cambiar] = useState<Sala>(DEL_EDIFICIO[0]!);
    const sala = useRecord(enLaMano, {
      meta: salaMeta,
      save: ({ values }) => cambiar((antes) => ({ ...antes, ...values })),
    });
    return (
      <Pantalla>
        <RecordForm record={sala} fields={["sala", "piso", "capacidad"]} />
        <p>{`En la pantalla: ${enLaMano.sala}, para ${String(enLaMano.capacidad)}`}</p>
      </Pantalla>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nombre = await canvas.findByRole("textbox", { name: /Sala/ });
    await userEvent.clear(nombre);
    await expect(canvas.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.type(nombre, "Auditorio Central");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await expect(
      await canvas.findByText("En la pantalla: Auditorio Central, para 120"),
    ).toBeVisible();
  },
};

export const UnoQueAlguienLeeYGuarda: Story = {
  parameters: descripcion(
    "El mismo formulario, sobre uno que **alguien lee y guarda**: `useRecord(sala, id)`. La lista de al lado es otra pieza, con su propia vida: cuando el registro se guarda, se vuelve a leer sola porque los dos se llaman «Sala».",
  ),
  render: function Render() {
    const { salas, sala } = useMemo(reservas, []);
    const collection = useCollection(salas);
    const [abierta, abrir] = useState("aula-101");
    const registro = useRecord(sala, abierta);
    return (
      <Pantalla>
        <CollectionList
          collection={collection}
          columns={["sala", "capacidad"]}
          search={false}
          onOpen={({ id }) => abrir(id)}
        />
        <RecordForm record={registro} fields={["sala", "capacidad"]} columns={2} />
      </Pantalla>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nombre = await canvas.findByRole("textbox", { name: /Sala/ });
    await expect(nombre).toHaveValue("Aula 101");
    await userEvent.type(nombre, " (laboratorio)");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(filas(canvasElement).flat()).toContain("Aula 101 (laboratorio)"),
    );
    await userEvent.click(canvas.getByText("Auditorio"));
    await waitFor(() =>
      expect(canvas.getByRole("textbox", { name: /Sala/ })).toHaveValue("Auditorio"),
    );
  },
};

/* ── El nivel 3 solo: los datos, con un dibujo propio ──────────────────────────────────────── */

export const ConUnDibujoPropio: Story = {
  parameters: descripcion(
    "Sin ningún componente de la casa: `useCollection` da las filas, la página siguiente y la búsqueda, y el dibujo es todo de la aplicación. Es lo mismo que usa `CollectionList` por dentro.",
  ),
  render: function Render() {
    const salas = useCollection(salasDelEdificio, {
      paging: "more",
      pageSize: 2,
      order: "-capacidad",
    });
    return (
      <Pantalla>
        <ul aria-label="Salas" className="flex gap-3">
          {salas.rows.map(({ id, sala, capacidad }) => (
            <li key={id} className="rounded-box border border-line p-4">
              {`${sala}: ${String(capacidad)}`}
            </li>
          ))}
        </ul>
        <Button size="sm" onClick={salas.more} disabled={!salas.hasMore}>
          {`Ver más (${String(salas.count?.value ?? 0)} en total)`}
        </Button>
      </Pantalla>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const lista = within(await canvas.findByRole("list", { name: "Salas" }));
    await expect(lista.getAllByRole("listitem").map((una) => una.textContent)).toEqual([
      "Auditorio: 120",
      "Aula 101: 30",
    ]);
    await userEvent.click(canvas.getByRole("button", { name: /Ver más \(4 en total\)/ }));
    await expect(await lista.findByText("Aula 201: 24")).toBeVisible();
  },
};

/* ── Elegir uno de una colección ───────────────────────────────────────────────────────────── */

export const ElegirDeUnaColeccion: Story = {
  parameters: descripcion(
    "Un campo que elige **uno de una colección**, sea de filas a mano, de un caso de uso o de un servidor: `<RecordPicker from={salas} />`.",
  ),
  render: function Render() {
    const [elegida, elegir] = useState<string>();
    return (
      <Pantalla>
        <Field label="Sala">
          <RecordPicker from={salasDelEdificio} value={elegida} onChange={elegir} />
        </Field>
        <p>{`Elegida: ${elegida ?? "ninguna"}`}</p>
      </Pantalla>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.type(await canvas.findByRole("combobox", { name: /Sala/ }), "taller");
    await userEvent.click(await page.findByRole("option", { name: /Taller de soldadura/ }));
    await expect(await canvas.findByText("Elegida: taller")).toBeVisible();
  },
};

/* ── El nivel 5: un nombre para los dos ────────────────────────────────────────────────────── */

/** The room has a name now: it is opened, found in ⌘K and drawn by itself. Its collection and its
 *  record are the ones of before. */
function edificio(): ApplicationModule {
  const { salas, sala } = reservas();
  const salaEntity = defineEntity({
    name: "Sala",
    boundedContext: "reservas",
    collection: salas,
    record: sala,
  });
  return {
    name: "reservas",
    entities: [salaEntity],
    views: [
      entityView(salaEntity, {
        name: "Salas",
        list: ({ api }) => (
          <EntityList
            entity={salaEntity}
            api={api}
            columns={["sala", "capacidad", "estado"]}
          />
        ),
      }),
    ],
  };
}

export const LoMismoConUnNombre: Story = {
  parameters: descripcion(
    'Recién acá hay una **entidad**: la misma colección y el mismo registro, con un nombre. Con eso el espacio de trabajo la abre, la busca en ⌘K y dibuja su ficha sin que nadie la escriba.\n\n```tsx\nconst salaEntity = defineEntity({\n  name: "Sala", boundedContext: "reservas",\n  collection: salas,   // la de antes\n  record: sala,        // el de antes\n});\n<EntityList entity={salaEntity} api={api} />\n```',
  ),
  render: function Render() {
    const modulo = useMemo(edificio, []);
    return (
      <div className="flex h-dvh min-h-0 flex-col bg-ground">
        <UserWorkspace modules={[modulo]} start={{ domain: "reservas", kind: "sala" }} />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByText("Aula 201"));
    await expect(await canvas.findByRole("textbox", { name: /Sala/ })).toHaveValue(
      "Aula 201",
    );
  },
};
