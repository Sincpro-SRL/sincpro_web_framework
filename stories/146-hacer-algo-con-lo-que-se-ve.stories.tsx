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
  CommandButton,
  GlobalContext,
  RecordForm,
  useCollection,
  useRecord,
  useSelection,
} from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BellRing } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

const meta: Meta = {
  title: "Casos de uso/146 · Hacer algo con lo que se ve",
  parameters: {
    docs: {
      description: {
        component:
          'Un registro y una colección son **objetos con sus métodos**. Lo que se puede hacer se escribe una vez, donde se define de quién es, y queda en lo que está en pantalla: nadie vuelve a decir cuál registro ni de qué tipo.\n\n```tsx\nconst cuota = defineRecord({\n  get: …,\n  commands: { cobrar: (cuota, { medio }: { medio: string }) => pagos.execute(new Cobrar(cuota.id, medio)) },\n});\n\nconst record = useRecord(cuota, "c-1");\nawait record.commands.cobrar.run({ medio: "efectivo" });   // y dice si va en camino y por qué se negó\n<CommandButton command={record.commands.cobrar} ask={["medio"]} label="Cobrar…" />\n```\n\nCon varios a la vez es lo mismo: `list.commands.recordar.run(elegidas, { texto })`. Terminado, lo que está en pantalla **se vuelve a leer solo, una vez**, y lo que se estaba escribiendo no se pierde. Olvidarse de decir o preguntar el medio **no compila**.',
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
    id: field.text({ label: "Nº", readonly: true }),
    concepto: field.text({ label: "Concepto", required: true }),
    estado: field.text({ label: "Estado", required: true, readonly: true }),
    medio: field.choice(["efectivo", "tarjeta", "QR"], { label: "Medio", nullable: true }),
  },
});
type Cuota = RecordOf<typeof cuotaMeta>;

/** As long as somebody who is not here takes to answer. */
const tarda = () => new Promise((listo) => setTimeout(listo, 30));

/** What a shop does with its dues, over the ones it holds here, and everything it was asked. */
function laCaja() {
  const cuotas = new Map<string, Cuota>(
    ["Enero", "Febrero", "Marzo"].map((concepto, at) => {
      const id = `c-${String(at + 1)}`;
      return [id, { id, concepto, estado: "pendiente", medio: null }];
    }),
  );
  const pedidos: string[] = [];
  const cambiar = (id: string, nuevo: Partial<Cuota>) => {
    const una = cuotas.get(id);
    if (una !== undefined) cuotas.set(id, { ...una, ...nuevo });
  };
  const cuota = defineRecord({
    name: "Cuota",
    meta: cuotaMeta,
    get: async (id) => {
      pedidos.push(`leer ${id}`);
      await tarda();
      return cuotas.get(id) ?? null;
    },
    save: ({ id, values }) => cambiar(id, values),
    remove: ({ id }) => void cuotas.delete(id),
    commands: {
      cobrar: async (una, { medio }: { medio: NonNullable<Cuota["medio"]> }) => {
        pedidos.push(`cobrar ${una.id} con ${medio}`);
        await tarda();
        cambiar(una.id, { estado: "pagada", medio });
        return { recibo: `R-${una.id}` };
      },
      anular: () => {
        throw new Error("El mes de enero está cerrado.");
      },
    },
  });
  const muchas = defineCollection({
    name: "Cuota",
    meta: cuotaMeta,
    search: async () => {
      pedidos.push("listar");
      await tarda();
      return [...cuotas.values()];
    },
    commands: {
      recordar: async (elegidas, { texto }: { texto: string }) => {
        await tarda();
        const cuales = elegidas.by === "keys" ? elegidas.keys : [...cuotas.keys()];
        for (const id of cuales) cambiar(id, { estado: `avisada: ${texto}` });
        pedidos.push(`recordar ${cuales.join(" y ")}`);
        return cuales.length;
      },
    },
  });
  return { cuota, muchas, pedidos };
}

/* ── Uno ───────────────────────────────────────────────────────────────────────────────────── */

function UnaCuota() {
  const [{ cuota, pedidos }] = useState(laCaja);
  const record = useRecord(cuota, "c-1");
  const [recibo, setRecibo] = useState<string>();
  if (record.status !== "ready") return null;
  return (
    <div className="flex max-w-xl flex-col gap-4 p-6">
      <div className="flex gap-2">
        <CommandButton
          command={record.commands.cobrar}
          ask={["medio"]}
          label="Cobrar…"
          role="primary"
          onDone={(hecho) => setRecibo(hecho.recibo)}
        />
        <CommandButton command={record.commands.anular} label="Anular" />
      </div>
      <p role="status">
        {record.record.estado}
        {recibo === undefined ? "" : ` · recibo ${recibo}`}
      </p>
      <RecordForm record={record} />
      <pre aria-label="Lo que se pidió">{pedidos.join("\n")}</pre>
    </div>
  );
}

export const ElRegistroSabeLoQueSePuedeHacer: Story = {
  name: "El registro sabe lo que se puede hacer con él",
  parameters: descripcion(
    "Se cobra sin salir de lo que se está escribiendo: el concepto a medio corregir **sigue ahí**, y el estado es el que dejó el cobro. Lo pedido fue una lectura, el cobro y **una** lectura más. «Anular» se niega y dice por qué, sin tocar al otro botón.",
  ),
  render: () => (
    <GlobalContext language="es">
      <UnaCuota />
    </GlobalContext>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const concepto = await canvas.findByRole("textbox", { name: /Concepto/ });
    await userEvent.type(concepto, ", corregido");

    await userEvent.click(canvas.getByRole("button", { name: "Cobrar…" }));
    const ventana = within(await within(document.body).findByRole("dialog"));
    await userEvent.click(ventana.getByRole("button", { name: /Elegí uno/ }));
    await userEvent.click(
      await within(document.body).findByRole("option", { name: "tarjeta" }),
    );
    await userEvent.click(ventana.getByRole("button", { name: "Confirmar" }));

    await waitFor(() =>
      expect(canvas.getByRole("status")).toHaveTextContent("pagada · recibo R-c-1"),
    );
    await expect(concepto).toHaveValue("Enero, corregido");
    await expect(canvas.getByLabelText("Lo que se pidió").textContent).toBe(
      ["leer c-1", "cobrar c-1 con tarjeta", "leer c-1"].join("\n"),
    );

    await userEvent.click(canvas.getByRole("button", { name: "Anular" }));
    const negada = within(await within(document.body).findByRole("dialog"));
    await waitFor(() => expect(negada.getByText(/enero está cerrado/)).toBeVisible());
  },
};

/* ── Varios ────────────────────────────────────────────────────────────────────────────────── */

function VariasCuotas() {
  const [{ muchas, pedidos }] = useState(laCaja);
  const list = useCollection(muchas);
  const elegidas = useSelection(list);
  return (
    <div className="flex flex-col gap-4 p-6">
      <CollectionList collection={list} selection={elegidas} columns={["concepto", "estado"]}>
        <CollectionList.SelectionActions>
          <Action
            id="recordar"
            label="Recordar…"
            icon={BellRing}
            command={muchas.commands.recordar}
            ask={[{ name: "texto", label: "Qué decirles", required: true }]}
          />
        </CollectionList.SelectionActions>
      </CollectionList>
      <div className="flex items-center gap-2">
        <Button size="sm" role="secondary" onClick={() => elegidas.toggle("c-3")}>
          Elegir marzo
        </Button>
        <CommandButton
          command={list.commands.recordar}
          chosen={elegidas.selection}
          body={{ texto: "hoy vence" }}
          label="Avisar que vence hoy"
          disabled={elegidas.size === 0}
        />
      </div>
      <pre aria-label="Lo que se pidió">{pedidos.join("\n")}</pre>
    </div>
  );
}

export const LosElegidosJuntos: Story = {
  name: "Los elegidos, juntos",
  parameters: descripcion(
    "Lo que se hace con **varios a la vez** es de la colección: se toman todos juntos, como un solo caso de uso. Se ofrece en la lista (`<Action command={cuotas.commands.recordar}>`, entre lo que se hace con lo elegido) o con un botón propio en cualquier parte de la pantalla (`<CommandButton command={list.commands.recordar} chosen={elegidas.selection}>`): es el mismo.",
  ),
  render: () => (
    <GlobalContext language="es">
      <VariasCuotas />
    </GlobalContext>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Marzo");
    await userEvent.click(canvas.getByRole("button", { name: "Elegir marzo" }));
    await userEvent.click(canvas.getByRole("button", { name: "Avisar que vence hoy" }));
    await expect(await canvas.findByText("avisada: hoy vence")).toBeVisible();

    await userEvent.click(canvas.getByRole("button", { name: /Recordar/ }));
    const ventana = within(await within(document.body).findByRole("dialog"));
    await userEvent.type(ventana.getByRole("textbox"), "gracias");
    await userEvent.click(ventana.getByRole("button", { name: "Confirmar" }));
    await expect(await canvas.findByText("avisada: gracias")).toBeVisible();
    await expect(canvas.getByLabelText("Lo que se pidió").textContent).toBe(
      ["listar", "recordar c-3", "listar", "recordar c-3", "listar"].join("\n"),
    );
  },
};
