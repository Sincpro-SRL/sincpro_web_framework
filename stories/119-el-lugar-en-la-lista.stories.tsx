import type { Criteria } from "@sincpro/criteria";
import {
  defineList,
  EntityList,
  type Paging,
  type RowCommand,
  useCollection,
  useGroups,
  useSelection,
} from "@sincpro/web-framework";
import { Button, Field, TextInput } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Check } from "lucide-react";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { servidorVentas } from "./support/servidor";
import { CLIENTES, type Factura, FACTURAS, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/119 · El lugar en la lista",
  parameters: {
    docs: {
      description: {
        component:
          "Una persona busca, filtra, pasa a la segunda página, abre un grupo, elige — y sigue trabajando ahí: confirma una fila, cambia de cliente, se le renueva la sesión. **La lista vuelve a leer, y la persona sigue donde estaba**: lo buscado se queda, las filas cargadas también, una página que se vacía retrocede sola, el grupo sigue en su página, y lo elegido dice cuántos son **ahora**, que es sobre los que se actúa.\n\nNada de esto lo pide la pantalla: lo hacen `useCollection`, `useGroups` y `useSelection`. El orden en que llegan las respuestas se prueba al azar, con miles de secuencias que se repiten iguales, en `tests/listingAtRandom.test.tsx` y `tests/groupsAtRandom.test.tsx`.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const descripcion = (story: string) => ({ docs: { description: { story } } });

const CONFIRMAR: readonly RowCommand<Factura, typeof facturas.record.commands>[] = [
  {
    command: facturas.record.commands.confirmar,
    label: "Confirmar",
    icon: Check,
    when: { field: "state", operator: "=", value: "draft" },
  },
];

function Facturas({
  cliente,
  paging,
  pageSize = 10,
  soloBorradores = false,
  search,
}: {
  cliente?: string;
  paging?: Paging;
  pageSize?: number;
  soloBorradores?: boolean;
  search?: "box";
}) {
  const collection = useCollection(facturas.collection, {
    paging,
    pageSize,
    criteria: {
      selection: {
        all: [
          ...(cliente === undefined
            ? []
            : [{ field: "customer_id", operator: "=", value: cliente } as const]),
          ...(soloBorradores
            ? [{ field: "state", operator: "=", value: "draft" } as const]
            : []),
        ],
      },
    },
  });
  const elegidas = useSelection(collection);
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      search={search}
      columns={["number", "customer", "state", "amount_total"]}
      commands={CONFIRMAR}
      selection={elegidas}
      selectionActions={(chosen) => [
        { id: "enviar", label: `Enviar (${chosen.size ?? "todas"})`, onSelect: () => {} },
      ]}
    />
  );
}

/** The invoices of one customer at a time, and a session that can be renewed. */
function PorCliente() {
  const { tables, handle } = useMemo(servidorVentas, []);
  const [cliente, setCliente] = useState(CLIENTES[0]!.id);
  const [renovadas, setRenovadas] = useState(0);
  return (
    // A renewed session is another transport, so other operations: here, another latency.
    <Escenario tables={tables} handle={handle} latency={20 + renovadas}>
      <nav aria-label="Clientes" className="flex flex-wrap gap-2 p-3">
        {CLIENTES.slice(0, 3).map((one) => (
          <Button key={one.id} size="sm" role="ghost" onClick={() => setCliente(one.id)}>
            {one.name}
          </Button>
        ))}
        <Button size="sm" role="ghost" onClick={() => setRenovadas((n) => n + 1)}>
          Renovar la sesión
        </Button>
      </nav>
      <Facturas cliente={cliente} search="box" />
    </Escenario>
  );
}

function Ventas({
  borradores = 0,
  ...lista
}: { borradores?: number } & Parameters<typeof Facturas>[0]) {
  const { tables, handle } = useMemo(() => {
    const servidor = servidorVentas();
    const rows = servidor.tables["/facturas"].rows as Factura[];
    const uno = rows.find((one) => one.state === "draft")!;
    for (let i = 1; i <= borradores; i += 1)
      rows.push({ ...uno, number: `F-2027-${String(i).padStart(4, "0")}` });
    return servidor;
  }, [borradores]);
  return (
    <Escenario tables={tables} handle={handle} latency={20}>
      <Facturas {...lista} />
    </Escenario>
  );
}

/** What the service was asked, to say how many questions the typing cost. */
let preguntas: Criteria[] = [];

const POR_ESTADO = defineList(facturas, {
  id: "por-estado",
  title: "Por estado",
  groupBy: [{ field: "state" }],
});
const anotar = (_route: string, criteria: Criteria) => void preguntas.push(criteria);

/** A list drawn by hand: the application's own box, and how many the server counts in each state. */
function BuscadorPropio() {
  const collection = useCollection(POR_ESTADO);
  const groups = useGroups(collection);
  return (
    <div className="flex flex-col gap-3 p-3">
      <Field label="Buscar una factura">
        <TextInput value={collection.text} onChange={(text) => collection.search(text)} />
      </Field>
      <ul aria-label="Por estado">
        {groups.buckets.map((one) => (
          <li key={String(one.value)}>{`${String(one.value)} ${one.count}`}</li>
        ))}
      </ul>
    </div>
  );
}

const filas = (root: HTMLElement) =>
  within(root)
    .queryAllByText(/^F-\d{4}-\d{4}$/)
    .map((one) => one.textContent);
/** The numbers a customer's invoices with that text have, whatever their order. */
const con = (texto: string, cliente: string) =>
  FACTURAS.filter((one) => one.customer_id === cliente && one.number.includes(texto))
    .map((one) => one.number)
    .sort();
const BORRADORES = FACTURAS.filter((one) => one.state === "draft").length;

const agruparPorEstado = async (root: HTMLElement) => {
  const canvas = within(root);
  const page = within(root.ownerDocument.body);
  await userEvent.click(await canvas.findByRole("button", { name: /agrupar/i }));
  await userEvent.click(await page.findByRole("button", { name: "Estado", pressed: false }));
  await userEvent.keyboard("{Escape}");
};

export const OtroClienteLaMismaBusqueda: Story = {
  parameters: descripcion(
    "Se busca «004» en las facturas de un cliente y se pasa al siguiente: la búsqueda sigue escrita **y sigue valiendo**. Después se renueva la sesión, y tampoco se pierde. Antes la lista mostraba lo escrito, pero traía todas las facturas.",
  ),
  render: () => <PorCliente />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [primero, segundo] = CLIENTES;
    await canvas.findAllByText(/^F-2026-/);
    await userEvent.type(canvas.getByRole("searchbox"), "004{Enter}");
    await waitFor(() => expect(filas(canvasElement).sort()).toEqual(con("004", primero!.id)));

    await userEvent.click(canvas.getByRole("button", { name: segundo!.name }));
    await waitFor(() => expect(filas(canvasElement).sort()).toEqual(con("004", segundo!.id)));
    await expect(canvas.getByRole("searchbox")).toHaveValue("004");

    await userEvent.click(canvas.getByRole("button", { name: "Renovar la sesión" }));
    // Long enough for a reading without the search to land, were there one.
    await new Promise((seguir) => setTimeout(seguir, 300));
    await expect(filas(canvasElement).sort()).toEqual(con("004", segundo!.id));
  },
};

export const SeEscribeYSePreguntaUnaVez: Story = {
  parameters: descripcion(
    "Una caja de la aplicación (`collection.search`) sobre un conteo por estado (`useGroups`). Se escriben seis letras seguidas: el servidor recibe **una** pregunta, cuando se deja de escribir. Antes recibía seis conteos sobre el conjunto entero.",
  ),
  render: function Render() {
    const { tables } = useMemo(servidorVentas, []);
    return (
      <Escenario tables={tables} latency={20} observe={anotar}>
        <BuscadorPropio />
      </Escenario>
    );
  },
  beforeEach: () => {
    preguntas = [];
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText(`draft ${BORRADORES}`);
    const antes = preguntas.length;
    // At a person's pace: slower than the service answers, faster than the pause.
    const persona = userEvent.setup({ delay: 60 });
    await persona.type(canvas.getByRole("textbox", { name: "Buscar una factura" }), "Globex");
    const suyas = FACTURAS.filter(
      (one) => one.customer_name.includes("Globex") && one.state === "paid",
    );
    await canvas.findByText(`paid ${suyas.length}`);
    await expect(preguntas.slice(antes)).toHaveLength(1);
  },
};

export const LoCargadoSigueAhi: Story = {
  parameters: descripcion(
    "Con «Cargar más» hay veinte facturas en pantalla y se confirma una: siguen las veinte. Antes, después de cualquier cambio, la lista volvía a las diez primeras.",
  ),
  render: () => <Ventas paging="more" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(10));
    await userEvent.click(canvas.getByRole("button", { name: "Cargar más" }));
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(20));
    const antes = filas(canvasElement);
    const borradores = canvas.getAllByRole("button", { name: "Confirmar" });
    await userEvent.click(borradores.at(-1)!);
    await waitFor(() =>
      expect(canvas.getAllByRole("button", { name: "Confirmar" })).toHaveLength(
        borradores.length - 1,
      ),
    );
    await expect(filas(canvasElement)).toEqual(antes);
  },
};

export const LaPaginaQueSeVacia: Story = {
  parameters: descripcion(
    "En la última página queda un solo borrador y se confirma: deja de ser borrador, la página se vacía, y la lista retrocede sola a la anterior. Antes decía que no había nada.",
  ),
  render: () => <Ventas soloBorradores pageSize={BORRADORES - 1} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(BORRADORES - 1));
    await userEvent.click(canvas.getByRole("button", { name: "Página siguiente" }));
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(1));
    await userEvent.click(canvas.getByRole("button", { name: "Confirmar" }));
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(BORRADORES - 1));
  },
};

export const ElGrupoSigueEnSuPagina: Story = {
  parameters: descripcion(
    "Agrupadas por estado, los borradores son muchos y se está en su segunda página. Se confirma uno: el grupo sigue abierto y **en la segunda página**. Antes volvía a la primera, y había que buscar otra vez dónde se iba.",
  ),
  render: () => <Ventas borradores={70} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText(/^F-/);
    await agruparPorEstado(canvasElement);
    await userEvent.click(
      await canvas.findByRole("button", { name: new RegExp(`Borrador.*${BORRADORES + 70}`) }),
    );
    const pager = async () =>
      within(
        await waitFor(() => {
          const found = canvasElement.querySelector<HTMLElement>('[data-ui="pile.pager"]');
          if (found === null) throw new Error("no pager yet");
          return found;
        }),
      );
    await userEvent.click((await pager()).getByRole("button", { name: "Página siguiente" }));
    await waitFor(async () => expect((await pager()).getByText(/^51–/)).toBeVisible());
    const [primera] = filas(canvasElement);
    await userEvent.click(canvas.getAllByRole("button", { name: "Confirmar" })[0]!);
    // It left the drafts: the group counts one less and is on the page it was.
    await canvas.findByRole("button", { name: new RegExp(`Borrador.*${BORRADORES + 69}`) });
    await waitFor(() => expect(filas(canvasElement)).not.toContain(primera));
    await expect((await pager()).getByText(/^51–/)).toBeVisible();
  },
};

export const LoElegidoEsLoQueSeHace: Story = {
  parameters: descripcion(
    "Se elige entero el grupo de los borradores y se confirma uno de ellos: ya no es borrador, así que lo elegido pasa a decir uno menos — los que de verdad se van a enviar.",
  ),
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText(/^F-/);
    await agruparPorEstado(canvasElement);
    await userEvent.click(
      await canvas.findByRole("checkbox", { name: "Elegir el grupo «Borrador»" }),
    );
    await canvas.findByRole("button", { name: `Enviar (${BORRADORES})` });
    await userEvent.click(canvas.getByRole("button", { name: /Borrador.*\d/ }));
    await userEvent.click((await canvas.findAllByRole("button", { name: "Confirmar" }))[0]!);
    await canvas.findByRole("button", { name: `Enviar (${BORRADORES - 1})` });
  },
};
