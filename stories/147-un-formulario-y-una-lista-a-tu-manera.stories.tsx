import {
  defineCollection,
  defineMeta,
  defineRecord,
  field,
  type RecordOf,
} from "@sincpro/client-framework";
import {
  Action,
  CollectionList,
  type FieldControl,
  GlobalContext,
  RecordField,
  RecordForm,
  type RecordReading,
  useCollection,
  useRecord,
  useScreenCollection,
  useSelection,
} from "@sincpro/web-framework";
import { FormSection, IconButton, Tag } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BellRing, HandCoins, Minus, Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

const meta: Meta = {
  title: "Casos de uso/147 · Un formulario y una lista, a tu manera",
  parameters: {
    docs: {
      description: {
        component:
          "Lo mismo, dibujado de tres maneras. El dato es siempre el mismo —`useRecord(cuota, id)` y `useCollection(cuotas)`—; lo que cambia es **quién lo dibuja**.\n\n| | Un formulario | Una lista |\n|---|---|---|\n| Ya hecho | `<RecordForm record={una} />` | `<CollectionList collection={lista} />` |\n| Por partes | `RecordField`s y bloques tuyos **adentro** | `CollectionList.*` y bloques tuyos **adentro** |\n| Todo tuyo | `una.edit.values`, `edit.set`, `edit.save` | `lista.rows`, `search`, `filter`, `next` |\n\nBajar un escalón no pierde nada: **la misma prueba pasa en los tres**. Lo obligatorio, lo rechazado, el borrador, las páginas, la búsqueda y los elegidos son del registro y de la colección, no del dibujo.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const descripcion = (story: string) => ({ docs: { description: { story } } });

const cuotaMeta = defineMeta({
  identity: "id",
  display: "concepto",
  name: "Cuotas",
  search: ["concepto"],
  fields: {
    id: field.text({ label: "Código", readonly: true }),
    concepto: field.text({ label: "Concepto", required: true }),
    pendiente: field.integer({ label: "Pendiente" }),
    estado: field.choice(["abierta", "avisada", "pagada"], {
      label: "Estado",
      readonly: true,
      labels: { abierta: "Abierta", avisada: "Avisada", pagada: "Pagada" },
    }),
  },
});
type Cuota = RecordOf<typeof cuotaMeta>;

const LUZ = "c-1";
const CONCEPTOS = [
  "Luz",
  "Agua",
  "Gas",
  "Internet",
  "Alquiler",
  "Limpieza",
  "Seguro",
  "Agenda",
];

/** Who answers: here, what the page has in hand. In an application, the use cases of an area. */
function cobranza() {
  const guardadas = new Map(
    CONCEPTOS.map((concepto, lugar): [string, Cuota] => {
      const id = `c-${String(lugar + 1)}`;
      const pendiente = lugar % 3 === 2 ? 0 : 120 - lugar * 10;
      const estado = pendiente === 0 ? "pagada" : "abierta";
      return [id, { id, concepto, pendiente, estado }];
    }),
  );
  const cambiar = (id: string, cambios: Partial<Cuota>) => {
    const una = { ...guardadas.get(id)!, ...cambios };
    guardadas.set(id, una);
    return una;
  };
  const cuota = defineRecord({
    meta: cuotaMeta,
    name: "Cuota",
    get: (id) => guardadas.get(id),
    save: ({ id, values }) => cambiar(id, values),
    commands: {
      cobrar: ({ id }, { monto }: { monto: number }) => {
        const pendiente = Math.max(0, guardadas.get(id)!.pendiente - monto);
        return Promise.resolve(
          cambiar(id, pendiente === 0 ? { pendiente, estado: "pagada" } : { pendiente }),
        );
      },
    },
  });
  const cuotas = defineCollection({
    meta: cuotaMeta,
    name: "Cuota",
    search: () => [...guardadas.values()],
    commands: {
      avisar: (elegidas, { texto }: { texto: string }) => {
        const cuales = elegidas.by === "keys" ? elegidas.keys : [...guardadas.keys()];
        for (const id of cuales) cambiar(id, { estado: "avisada" });
        return Promise.resolve(`${texto}: ${cuales.join(", ")}`);
      },
    },
  });
  return { cuota, cuotas, guardadas };
}
type Cobranza = ReturnType<typeof cobranza>;

/** Each story over its own «cobranza», which its play reads too. */
const conCobranza = (
  Dibujo: (cobranza: Cobranza) => ReactNode,
  prueba: (root: HTMLElement, cobranza: Cobranza) => Promise<void>,
): Pick<Story, "loaders" | "render" | "play"> => ({
  loaders: [() => ({ cobranza: cobranza() })],
  render: function Render(_args, { loaded }) {
    const [una] = useState((loaded as { cobranza: Cobranza }).cobranza);
    return (
      <GlobalContext language="es">
        <div className="flex max-w-3xl flex-col gap-4 p-6">
          <Dibujo {...una} />
        </div>
      </GlobalContext>
    );
  },
  play: ({ canvasElement, loaded }) =>
    prueba(canvasElement, (loaded as { cobranza: Cobranza }).cobranza),
});

/* ── Un formulario ─────────────────────────────────────────────────────────────────────────── */

/** The same gestures in the three: what has to be given stops it, and what is typed is stored. */
async function seCorrigeYSeGuarda(root: HTMLElement, { guardadas }: Cobranza) {
  const canvas = within(root);
  const concepto = await canvas.findByRole("textbox", { name: /Concepto/ });
  const guardar = canvas.getByRole("button", { name: /^Guardar/ });
  await expect(concepto).toHaveValue("Luz");
  await expect(guardar).toBeDisabled();

  await userEvent.clear(concepto);
  await expect(guardar).toBeDisabled();
  await userEvent.type(concepto, "Luz de enero");
  await userEvent.click(guardar);
  await waitFor(() => expect(guardadas.get(LUZ)?.concepto).toBe("Luz de enero"));
  await waitFor(() => expect(guardar).toBeDisabled());
}

function FormularioYaHecho({ cuota }: Cobranza) {
  return <RecordForm record={useRecord(cuota, LUZ)} />;
}

export const Formulario1YaHecho: Story = {
  name: "Un formulario · 1 ya hecho",
  parameters: descripcion(
    "Sale de la estructura: qué campos, en qué orden, cuál es obligatorio y cuál sólo se lee.\n\n```tsx\n<RecordForm record={useRecord(cuota, id)} />\n```",
  ),
  ...conCobranza(FormularioYaHecho, seCorrigeYSeGuarda),
};

/** A control of one's own, for a number: it is handed the value, how to change it and its state. */
function DeADiez({ value, set, label }: FieldControl<number>) {
  const ahora = value ?? 0;
  return (
    <div role="group" aria-label={label} className="flex items-center gap-3">
      <IconButton
        icon={Minus}
        label="Diez menos"
        disabled={ahora === 0}
        onClick={() => set(Math.max(0, ahora - 10))}
      />
      <strong className="min-w-16 text-center text-title tabular-nums">{ahora}</strong>
      <IconButton icon={Plus} label="Diez más" onClick={() => set(ahora + 10)} />
    </div>
  );
}

/** A block of one's own: it is handed the record, and reads what is being written. */
function LoQueQueda({ una }: { una: RecordReading<Cuota> }) {
  const { concepto, pendiente } = una.edit.values;
  return (
    <p role="status" className="rounded-lg bg-data px-4 py-3 text-surface">
      {concepto || "Sin nombre"} queda en Bs {pendiente}
    </p>
  );
}

function FormularioPorPartes({ cuota }: Cobranza) {
  const una = useRecord(cuota, LUZ);
  return (
    <RecordForm record={una} saveLabel="Guardar la cuota">
      <LoQueQueda una={una} />
      <FormSection title="Qué se cobra">
        <RecordField record={una} name="concepto" />
        <RecordField record={una} name="pendiente" as={DeADiez} />
      </FormSection>
    </RecordForm>
  );
}

export const Formulario2PorPartes: Story = {
  name: "Un formulario · 2 por partes",
  parameters: descripcion(
    'Lo que va **adentro** reemplaza a los campos: los que elijas, en el orden y la sección que elijas, uno con **tu control** y un bloque **tuyo** que lee lo que se está escribiendo. Guardar, lo obligatorio y lo rechazado siguen siendo del formulario.\n\n```tsx\n<RecordForm record={una} saveLabel="Guardar la cuota">\n  <LoQueQueda una={una} />\n  <FormSection title="Qué se cobra">\n    <RecordField record={una} name="concepto" />\n    <RecordField record={una} name="pendiente" as={DeADiez} />\n  </FormSection>\n</RecordForm>\n```',
  ),
  ...conCobranza(FormularioPorPartes, async (root, cobros) => {
    const canvas = within(root);
    await expect(await canvas.findByText("Luz queda en Bs 120")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Diez menos" }));
    await expect(canvas.getByRole("status")).toHaveTextContent("Luz queda en Bs 110");
    await userEvent.click(canvas.getByRole("button", { name: "Diez más" }));
    await seCorrigeYSeGuarda(root, cobros);
  }),
};

function FormularioTodoTuyo({ cuota }: Cobranza) {
  const { status, edit, commands } = useRecord(cuota, LUZ);
  if (status !== "ready") return <p>Un momento…</p>;
  return (
    <article className="flex max-w-sm flex-col gap-4 rounded-2xl bg-data p-6 text-surface shadow-lg">
      <input
        aria-label="Concepto"
        className="border-b border-data-soft bg-transparent pb-1 text-title outline-none focus:border-accent"
        value={edit.values.concepto ?? ""}
        onChange={(event) => edit.set("concepto", event.target.value)}
      />
      {edit.missing.includes("concepto") ? <p role="alert">Ponle un nombre</p> : null}
      <p className="text-hero font-semibold tabular-nums">Bs {edit.values.pendiente}</p>
      <div className="flex gap-2">
        <button
          type="button"
          className="rounded-full bg-accent px-4 py-2 font-medium text-on-accent disabled:opacity-40"
          disabled={commands.cobrar.isRunning || edit.values.pendiente === 0}
          onClick={() => void commands.cobrar.run({ monto: 50 })}
        >
          Cobrar Bs 50
        </button>
        <button
          type="button"
          className="rounded-full border border-data-soft px-4 py-2 disabled:opacity-40"
          disabled={!edit.dirty || edit.missing.length > 0 || edit.isSaving}
          onClick={() => void edit.save()}
        >
          Guardar
        </button>
      </div>
    </article>
  );
}

export const Formulario3TodoTuyo: Story = {
  name: "Un formulario · 3 todo tuyo",
  parameters: descripcion(
    'Ningún componente del framework: un `<input>` y dos botones. El registro trae lo que hace falta para dibujarlo —qué se escribió, qué falta, si se está guardando— y lo que se le puede pedir.\n\n```tsx\nconst { edit, commands } = useRecord(cuota, id);\n\n<input value={edit.values.concepto ?? ""}\n  onChange={(event) => edit.set("concepto", event.target.value)} />\n<button disabled={!edit.dirty || edit.missing.length > 0} onClick={() => edit.save()}>Guardar</button>\n<button onClick={() => commands.cobrar.run({ monto: 50 })}>Cobrar Bs 50</button>\n```',
  ),
  ...conCobranza(FormularioTodoTuyo, async (root, cobros) => {
    await seCorrigeYSeGuarda(root, cobros);
    const canvas = within(root);
    await userEvent.click(canvas.getByRole("button", { name: "Cobrar Bs 50" }));
    await expect(await canvas.findByText("Bs 70")).toBeVisible();
  }),
};

/* ── Una lista ─────────────────────────────────────────────────────────────────────────────── */

/** The framework's bar has a combobox, and the one of one's own is a search box. */
const buscador = (root: HTMLElement) =>
  within(root).queryByRole("combobox", { name: /Buscar/ }) ??
  within(root).queryByRole("searchbox", { name: /Buscar/ });

/** The same gesture in the three: looked for by its name. */
async function seBusca(root: HTMLElement, cuantas: () => number) {
  await waitFor(() => expect(buscador(root)).not.toBeNull());
  const buscar = buscador(root)!;
  await waitFor(() => expect(cuantas()).toBeGreaterThan(1));
  await userEvent.type(buscar, "internet{Enter}");
  await waitFor(() => expect(cuantas()).toBe(1));
  await expect(within(root).getByText("Internet")).toBeVisible();
}
const filasDe = (root: HTMLElement) => () => root.querySelectorAll("tbody tr").length;

function ListaYaHecha({ cuotas }: Cobranza) {
  return <CollectionList collection={useCollection(cuotas)} />;
}

export const Lista1YaHecha: Story = {
  name: "Una lista · 1 ya hecha",
  parameters: descripcion(
    "La búsqueda, los filtros, el orden, los grupos, las páginas y las caras: todo sale de la estructura.\n\n```tsx\n<CollectionList collection={useCollection(cuotas)} />\n```",
  ),
  ...conCobranza(ListaYaHecha, (root) => seBusca(root, filasDe(root))),
};

/** A block of one's own inside the list: it reads the list it is in. */
function LoQueSeDebe({ cuotas }: Pick<Cobranza, "cuotas">) {
  const lista = useScreenCollection(cuotas);
  const total = lista.rows.reduce((suma, una) => suma + una.pendiente, 0);
  return (
    <p aria-label="Lo que se debe" className="rounded-lg bg-data px-4 py-3 text-surface">
      Se deben Bs {total} en lo que ves
    </p>
  );
}

/** A cell of one's own: it is handed its row. */
const Monto = ({ row }: { row: Cuota }) => (
  <Tag tone={row.pendiente === 0 ? "good" : "warn"}>
    {row.pendiente === 0 ? "Al día" : `Bs ${String(row.pendiente)}`}
  </Tag>
);

function ListaPorPartes({ cuotas, cuota }: Cobranza) {
  return (
    <CollectionList
      collection={useCollection(cuotas, { order: "-pendiente" })}
      record={cuota}
      columns={["concepto", "pendiente"]}
    >
      <CollectionList.Bar>
        <CollectionList.Search />
        <CollectionList.Pager />
      </CollectionList.Bar>
      <LoQueSeDebe cuotas={cuotas} />
      <CollectionList.Table />
      <CollectionList.Column name="pendiente" cell={Monto} />
      <CollectionList.RowActions>
        <Action
          id="cobrar"
          label="Cobrar Bs 50"
          icon={HandCoins}
          when={["pendiente", ">", 0]}
          command={cuota.commands.cobrar}
          body={{ monto: 50 }}
        />
      </CollectionList.RowActions>
    </CollectionList>
  );
}

export const Lista2PorPartes: Story = {
  name: "Una lista · 2 por partes",
  parameters: descripcion(
    'Escritas sus partes, está **lo que escribes, donde lo escribes**: la barra sin nombre, un bloque tuyo entre la barra y la tabla —después de la tabla saldría debajo—, una celda tuya y una acción en cada fila. Un bloque lee la lista en la que está con `useScreenCollection`.\n\n```tsx\n<CollectionList collection={lista} record={cuota} columns={["concepto", "pendiente"]}>\n  <CollectionList.Bar>\n    <CollectionList.Search />\n    <CollectionList.Pager />\n  </CollectionList.Bar>\n  <LoQueSeDebe cuotas={cuotas} />\n  <CollectionList.Table />\n  <CollectionList.Column name="pendiente" cell={Monto} />\n  <CollectionList.RowActions>\n    <Action id="cobrar" label="Cobrar Bs 50" command={cuota.commands.cobrar} body={{ monto: 50 }} />\n  </CollectionList.RowActions>\n</CollectionList>\n```',
  ),
  ...conCobranza(ListaPorPartes, async (root) => {
    const canvas = within(root);
    await expect(await canvas.findByText("Bs 120")).toBeVisible();
    await expect(canvas.queryByRole("heading", { name: "Cuotas" })).toBeNull();
    const loQueSeDebe = canvas.getByLabelText("Lo que se debe");
    await expect(loQueSeDebe).toHaveTextContent("Se deben Bs 510 en lo que ves");
    // It is drawn where it is written: before the table.
    const tabla = canvas.getByRole("table");
    await expect(loQueSeDebe.compareDocumentPosition(tabla)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    await userEvent.click(canvas.getAllByRole("button", { name: "Cobrar Bs 50" })[0]!);
    await waitFor(() =>
      expect(loQueSeDebe).toHaveTextContent("Se deben Bs 460 en lo que ves"),
    );
    await seBusca(root, filasDe(root));
  }),
};

function ListaTodaTuya({ cuotas }: Cobranza) {
  const lista = useCollection(cuotas, { order: "-pendiente", pageSize: 6 });
  const elegidas = useSelection(lista);
  const soloLasQueSeDeben = lista.selection !== undefined;
  const { avisar } = lista.commands;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <input
          type="search"
          aria-label="Buscar"
          placeholder="Buscar…"
          className="grow rounded-full border border-line-strong bg-surface px-4 py-2"
          value={lista.text}
          onChange={(event) => lista.search(event.target.value)}
        />
        <button
          type="button"
          aria-pressed={soloLasQueSeDeben}
          className="rounded-full border border-line-strong px-4 py-2 aria-pressed:bg-data aria-pressed:text-surface"
          onClick={() => lista.filter(soloLasQueSeDeben ? undefined : ["pendiente", ">", 0])}
        >
          Sólo las que se deben
        </button>
      </div>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {lista.rows.map((una) => (
          <li key={una.id}>
            <button
              type="button"
              aria-pressed={elegidas.isChosen(una.id)}
              className="flex w-full flex-col items-start gap-1 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line aria-pressed:ring-2 aria-pressed:ring-accent"
              onClick={() => elegidas.toggle(una.id)}
            >
              <span>{una.concepto}</span>
              <span className="text-figure font-semibold tabular-nums">
                Bs {una.pendiente}
              </span>
              <span className="text-meta text-muted">{una.estado}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2">
        <button type="button" disabled={!lista.page.hasPrevious} onClick={lista.previous}>
          ← Antes
        </button>
        <span role="status" className="text-meta text-muted">
          {lista.page.from}–{lista.page.to}
        </span>
        <button type="button" disabled={!lista.page.hasNext} onClick={lista.next}>
          Después →
        </button>
        <button
          type="button"
          className="ml-auto flex items-center gap-2 rounded-full bg-accent px-4 py-2 font-medium text-on-accent disabled:opacity-40"
          disabled={elegidas.size === 0 || avisar.isRunning}
          onClick={() => void avisar.run(elegidas.selection, { texto: "Vence mañana" })}
        >
          <BellRing size={16} aria-hidden /> Avisar a {elegidas.size}
        </button>
      </div>
    </section>
  );
}

export const Lista3TodaTuya: Story = {
  name: "Una lista · 3 toda tuya",
  parameters: descripcion(
    'Tarjetas en vez de una tabla, con etiquetas de HTML. Buscar, filtrar, ordenar, pasar de página, elegir y avisar a los elegidos se le **piden a la colección**; el dibujo no sabe de dónde salen las filas.\n\n```tsx\nconst lista = useCollection(cuotas, { order: "-pendiente", pageSize: 6 });\nconst elegidas = useSelection(lista);\n\n<input value={lista.text} onChange={(event) => lista.search(event.target.value)} />\n<button onClick={() => lista.filter(["pendiente", ">", 0])}>Sólo las que se deben</button>\n{lista.rows.map((una) => <Tarjeta key={una.id} una={una} onClick={() => elegidas.toggle(una.id)} />)}\n<button disabled={!lista.page.hasNext} onClick={lista.next}>Después</button>\n<button onClick={() => lista.commands.avisar.run(elegidas.selection, { texto: "Vence mañana" })}>Avisar</button>\n```',
  ),
  ...conCobranza(ListaTodaTuya, async (root, { guardadas }) => {
    const canvas = within(root);
    const tarjetas = () => root.querySelectorAll("li").length;
    await waitFor(() => expect(tarjetas()).toBe(6));
    await userEvent.click(canvas.getByRole("button", { name: "Después →" }));
    await waitFor(() => expect(tarjetas()).toBe(2));
    await userEvent.click(canvas.getByRole("button", { name: "Sólo las que se deben" }));
    await waitFor(() => expect(canvas.queryByText("Bs 0")).toBeNull());

    await userEvent.click(canvas.getByRole("button", { name: /^Luz/ }));
    await userEvent.click(canvas.getByRole("button", { name: "Avisar a 1" }));
    await waitFor(() => expect(guardadas.get(LUZ)?.estado).toBe("avisada"));
    await expect(await canvas.findByText("avisada")).toBeVisible();
    await seBusca(root, tarjetas);
  }),
};
