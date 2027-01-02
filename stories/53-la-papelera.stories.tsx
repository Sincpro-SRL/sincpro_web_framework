import { field, memoryTransport, restOperations } from "@sincpro/client-framework";
import { trashOf } from "@sincpro/client-framework/entities";
import type { Transport } from "@sincpro/client-framework/server";
import type { AnyRecord, Criteria, Meta as Model } from "@sincpro/criteria";
import { useWorkspace } from "@sincpro/web-composer";
import { entityView, ListScreen, listView, UserWorkspace } from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { type Cliente, clienteMeta, CLIENTES } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/53 · La papelera",
  parameters: {
    docs: {
      description: {
        component:
          "Una entidad con la papelera de sincpro_framework (`ArchivableMixin`, `Archive`, `Restore`: `archive` y `restore` en la entidad, desde client-framework 2.0) tiene **«Mover a la papelera»** en su registro: el registro sale de toda lectura y no se pierde nada. `trashOf(entidad)` es su **«Papelera»** — la propia lista de la entidad pidiendo `archived: 'only'`, que es como el servidor la lee — y cada fila ofrece **«Restaurar»**. Las dos cosas se pueden deshacer, así que corren al primer clic; sólo «Eliminar» pregunta antes.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The customers, archivable: `archived_at` is set while a record is in the trash. */
const clienteArchivableMeta: Model = {
  ...clienteMeta,
  fields: {
    ...clienteMeta.fields,
    archived_at: field.datetime({
      label: "En la papelera desde",
      nullable: true,
      readonly: true,
    }),
  },
};

const clientes = restEntity<Cliente & { archived_at: string | null }>("ventas:cliente", {
  list: "/clientes",
  archive: "POST /clientes/{id}/archive",
  restore: "POST /clientes/{id}/restore",
});
const papelera = trashOf(clientes);

/** Whether a question names `archived_at` — an explicit filter decides when `archived` is
 *  unset, as sincpro_framework does. */
const namesArchived = (criteria: Criteria<AnyRecord>) =>
  JSON.stringify(criteria.selection ?? null).includes('"archived_at"');

/** The sales service of this story: archive and restore stamp and clear `archived_at`. */
function servidor(): Transport {
  const rows: AnyRecord[] = structuredClone(CLIENTES).map((one) => ({
    ...one,
    archived_at: null,
  }));
  const memory = memoryTransport(
    { "/clientes": { meta: clienteArchivableMeta, rows } },
    {
      latency: 40,
      handle: (method, route) => {
        const [, , id, action] = route.split("/");
        const row = rows.find((one) => one["id"] === decodeURIComponent(id ?? ""));
        if (method === "POST" && row !== undefined && action === "archive") {
          row["archived_at"] = new Date().toISOString();
          return null;
        }
        if (method === "POST" && row !== undefined && action === "restore") {
          row["archived_at"] = null;
          return null;
        }
        throw new Error(`Nada contesta ${method} ${route}.`);
      },
    },
  );
  // The server's own rule (sincpro_framework 3.52): `archived` says it — `excluded` (the
  // default), `only` (the trash) or `included`; left unset, a selection that names
  // `archived_at` decides instead.
  const archivedIs = (value: boolean): NonNullable<Criteria<AnyRecord>["selection"]> => ({
    field: "archived_at",
    operator: "is null",
    value: !value,
  });
  const live = (criteria: Criteria<AnyRecord>): Criteria<AnyRecord> => {
    const archived = criteria.archived ?? (namesArchived(criteria) ? "included" : "excluded");
    if (archived === "included") return criteria;
    const mask = archivedIs(archived === "only");
    return {
      ...criteria,
      selection:
        criteria.selection === undefined ? mask : { all: [criteria.selection, mask] },
    };
  };
  return {
    ...memory,
    read: (route, signal, options) => {
      const [path = route, query = ""] = route.split("?");
      const params = new URLSearchParams(query);
      const written = params.get("criteria");
      if (written === null) return memory.read!(route, signal, options);
      params.set(
        "criteria",
        JSON.stringify(live(JSON.parse(written) as Criteria<AnyRecord>)),
      );
      return memory.read!(`${path}?${params.toString()}`, signal, options);
    },
  };
}

/** The trash, and the same counted by city. */
function PapeleraPorCiudad() {
  return <ListScreen entity={papelera} views={["table", "pivot"]} pivot={{ rows: "city" }} />;
}

function App() {
  const transport = useMemo(servidor, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const workspace = useWorkspace();
  const views = useMemo(
    () => [
      entityView(clientes, { operations, name: "Clientes", meta: clienteArchivableMeta }),
      listView(papelera, { list: PapeleraPorCiudad }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        start={clientes.ref()}
        metas={{ [clientes.key]: clienteArchivableMeta }}
        workspace={workspace}
        bar={
          <nav aria-label="Aplicación" className="flex gap-2 p-2">
            <Button size="sm" role="ghost" onClick={() => workspace.push(clientes.ref())}>
              Ver clientes
            </Button>
            <Button size="sm" role="ghost" onClick={() => workspace.push(papelera.ref())}>
              Ver la papelera
            </Button>
          </nav>
        }
      />
    </div>
  );
}

/** One goes to the trash. It can be undone: it goes on the first click, and its surface closes. */
async function vaALaPapelera(canvas: ReturnType<typeof within>) {
  await userEvent.click(await canvas.findByText("Globex Bolivia"));
  await canvas.findByRole("heading", { name: "Globex Bolivia" });
  await userEvent.click(await canvas.findByRole("button", { name: "Mover a la papelera" }));
  await waitFor(() =>
    expect(canvas.queryByRole("heading", { name: "Globex Bolivia" })).toBeNull(),
  );
}

export const VaALaPapeleraYVuelve: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await vaALaPapelera(canvas);
    await canvas.findByText("Importadora del Oriente");
    await waitFor(() => expect(canvas.queryByText("Globex Bolivia")).toBeNull());
    // In the trash, and only there: «Restaurar» on its row brings it back.
    await userEvent.click(canvas.getByRole("button", { name: "Ver la papelera" }));
    await canvas.findByRole("heading", { name: "Papelera" });
    const fila = (await canvas.findByText("Globex Bolivia")).closest("tr") as HTMLElement;
    await expect(within(fila).queryByText("Importadora del Oriente")).toBeNull();
    await userEvent.click(within(fila).getByRole("button", { name: "Restaurar" }));
    await waitFor(() => expect(canvas.queryByText("Globex Bolivia")).toBeNull());
    await userEvent.click(canvas.getByRole("button", { name: "Ver clientes" }));
    await expect(await canvas.findByText("Globex Bolivia")).toBeVisible();
  },
};

export const LoQueSeContoEnLaPapelera: Story = {
  parameters: {
    docs: {
      description: {
        story:
          'La papelera también se cruza, y una cifra suya abre **los archivados** que contó: la dirección de la lista lleva las condiciones del grupo y que son de la papelera (`entity.listRef(condiciones, nombre, "only")`).',
      },
    },
  },
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await vaALaPapelera(canvas);
    await userEvent.click(canvas.getByRole("button", { name: "Ver la papelera" }));
    await canvas.findByRole("heading", { name: "Papelera" });
    await userEvent.click(canvas.getByLabelText("Pivote"));
    const { city } = CLIENTES.find(({ name }) => name === "Globex Bolivia")!;
    const contado = await canvas.findByRole("table");
    await userEvent.click(await within(contado).findByRole("button", { name: RegExp(city) }));
    await canvas.findByRole("heading", { name: `Clientes · ${city}` });
    await expect(await canvas.findByText("Globex Bolivia")).toBeVisible();
    await expect(canvas.getAllByRole("row"), "its heading, and that one").toHaveLength(2);
  },
};
