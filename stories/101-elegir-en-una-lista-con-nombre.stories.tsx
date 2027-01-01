import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { ViewProps } from "@sincpro/web-composer";
import {
  defineList,
  EntityPicker,
  entityView,
  ListScreen,
  listView,
  useListing,
  UserWorkspace,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentType, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/101 · Elegir en una lista con nombre",
  parameters: {
    docs: {
      description: {
        component:
          "Un selector sobre una lista con nombre (`<EntityPicker aria-label='Cliente' entity={clientesDeLaPaz}>`) elige, con «Buscar más…», en la **vista de esa lista** cuando el espacio de trabajo la tiene (`listView(clientesDeLaPaz)`): su título, sus columnas, sus filtros — o la pantalla que la aplicación escribió para ella (`listView(lista, { list })`) —, buscada por lo escrito y bajo el corte del selector. Registrada con `goto: false`, elige sin aparecer en ⌘K. Sin esa vista, elige en la lista de la entidad, bajo el mismo corte. Quien escribe su propio `RecordOpening` recibe la lista y decide qué abrir.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The customers of La Paz: their own title, columns and cut. */
const clientesDeLaPaz = defineList(clientes, {
  id: "de-la-paz",
  title: "Clientes de La Paz",
  scope: { selection: { field: "city", operator: "=", value: "La Paz" } },
  columns: ["name", "tax_id"],
});

/** A record whose only field chooses from the named list. */
function Elegir() {
  const [cliente, setCliente] = useState("");
  return (
    <div className="grid max-w-xl gap-2 p-4">
      <EntityPicker
        aria-label="Cliente"
        entity={clientesDeLaPaz}
        value={cliente}
        onChange={setCliente}
      />
      <p>Elegido: {cliente === "" ? "nadie" : cliente}</p>
    </div>
  );
}

/** The application's own screen for the list: anything it wants, over the same listing. */
function ElegirDeLaPaz() {
  return (
    <>
      <p>Pantalla propia para elegir en La Paz</p>
      <ListScreen listing={useListing(clientesDeLaPaz)} columns={["name", "city"]} />
    </>
  );
}

const Nada = () => null;

function App({ lista }: { lista?: "definida" | "propia" }) {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(() => {
    const own: ComponentType<ViewProps> | undefined =
      lista === "propia" ? ElegirDeLaPaz : undefined;
    return [
      entityView(facturas, { operations, name: "Facturas", list: Nada, record: Elegir }),
      entityView(clientes, { operations, name: "Clientes" }),
      ...(lista === undefined ? [] : [listView(clientesDeLaPaz, { goto: false, list: own })]),
    ];
  }, [operations, lista]);
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref("F-2026-0001")}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

async function buscarMas(canvasElement: HTMLElement, typed: string) {
  const canvas = within(canvasElement);
  const page = within(canvasElement.ownerDocument.body);
  const campo = await canvas.findByRole("combobox", { name: "Cliente" });
  await userEvent.type(campo, typed);
  await userEvent.click(await page.findByRole("option", { name: /^Buscar más…/ }));
  return campo;
}

export const EligeEnLaVistaDeLaLista: Story = {
  render: () => <App lista="definida" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const campo = await buscarMas(canvasElement, "C");
    // The list's own view: its title, its columns, its cut — and what was typed.
    const modal = await canvas.findByRole("dialog", { name: /Clientes de La Paz/ });
    await expect(await within(modal).findByText("Buscar «C»")).toBeVisible();
    await expect(await within(modal).findByText("Constructora Andina")).toBeVisible();
    await expect(within(modal).getByText("NIT")).toBeVisible();
    await expect(within(modal).queryByText("Ciudad")).toBeNull();
    await expect(within(modal).queryByText("Globex Bolivia")).toBeNull();
    await userEvent.click(within(modal).getByText("Constructora Andina"));
    await waitFor(() => expect(campo).toHaveValue("Constructora Andina"));
    await waitFor(() => expect(canvas.queryByRole("dialog")).toBeNull());
  },
};

export const EligeEnLaPantallaPropia: Story = {
  render: () => <App lista="propia" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const campo = await buscarMas(canvasElement, "Cl");
    // The screen the application wrote for the list chooses, under the list's cut.
    const modal = await canvas.findByRole("dialog", { name: /Clientes de La Paz/ });
    await expect(
      await within(modal).findByText("Pantalla propia para elegir en La Paz"),
    ).toBeVisible();
    await userEvent.click(await within(modal).findByText("Clínica San Gabriel"));
    await waitFor(() => expect(campo).toHaveValue("Clínica San Gabriel"));
  },
};

export const SinSuVistaEligeEnLaDeLaEntidad: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await buscarMas(canvasElement, "C");
    // No view of the list: the customers' own list, still under the list's cut.
    const modal = await canvas.findByRole("dialog", { name: /Clientes/ });
    await expect(await within(modal).findByText("Constructora Andina")).toBeVisible();
    await expect(within(modal).queryByText("Clientes de La Paz")).toBeNull();
    await expect(within(modal).queryByText("Globex Bolivia")).toBeNull();
  },
};
