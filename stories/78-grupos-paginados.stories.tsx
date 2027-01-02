import type { Criteria, Problem } from "@sincpro/criteria";
import { EntityList, useCollection } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { colegiados, PADRON } from "./support/colegiados";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/78 · Grupos paginados",
  parameters: {
    docs: {
      description: {
        component:
          "Un padrón de **2 329 colegiados** agrupado por apellido son **800 grupos**. Antes llegaban los primeros 100 y el 101 no se alcanzaba nunca; ahora los grupos vienen **por páginas**: el servidor dice cuántos son en total (`groups_count`) y la lista ofrece «Ver 80 grupos más de 720» después del último. Un nivel de abajo — los apellidos de un departamento — **se pide al abrir su grupo**, paginado igual. Los grupos llegan **sin registros al lado** (`pagination: { limit: 0 }`), y mientras la lista está agrupada no pide su página sin agrupar, que nadie dibujaba. Lo abierto **sigue abierto** cuando cambia la pregunta (un orden, una búsqueda): se vuelve a leer, no se cierra.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** Every list request that reached the server, as it arrived. */
const pedidos: Criteria[] = [];
const observar = (_route: string, criteria: Criteria) => pedidos.push(criteria);
const agrupados = () => pedidos.filter((one) => (one.grouping?.group_by?.length ?? 0) > 0);

function Padron() {
  const collection = useCollection(colegiados.collection, { pageSize: 20 });
  return (
    <EntityList
      entity={colegiados}
      collection={collection}
      columns={["id", "nombre", "apellido_paterno", "departamento"]}
    />
  );
}

const escenario = [
  (Story: () => React.JSX.Element) => (
    <Escenario tables={PADRON} observe={observar} latency={30}>
      <Story />
    </Escenario>
  ),
];

async function agruparPor(canvasElement: HTMLElement, ...campos: string[]) {
  const canvas = within(canvasElement);
  const page = within(canvasElement.ownerDocument.body);
  await canvas.findByText("1–20");
  await userEvent.click(canvas.getByRole("button", { name: /agrupar/i }));
  for (const campo of campos)
    await userEvent.click(await page.findByRole("button", { name: campo, pressed: false }));
  await userEvent.keyboard("{Escape}");
}

export const OchocientosApellidos: Story = {
  render: () => <Padron />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    pedidos.length = 0;
    const canvas = within(canvasElement);
    await agruparPor(canvasElement, "Apellido paterno");
    // How many groups and records the SERVER counted — not the groups in hand.
    await expect(await canvas.findByText(/800 grupos · 2329 registros/)).toBeVisible();
    // The first page of groups, in the order of their value: the 80th is there, the 81st not.
    await expect(canvas.getByRole("button", { name: /\bAlbar\b/ })).toBeVisible();
    await expect(canvas.getByRole("button", { name: /\bBazur\b/ })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /\bCabar\b/ })).toBeNull();
    // Asked without a record beside the groups: one record per group read 800 records.
    const primero = agrupados()[0]!;
    await expect(primero.pagination).toEqual({ limit: 0 });
    await expect(primero.grouping?.pagination).toEqual({ limit: 80 });

    // The 81st group is reached: the next page, from where the first ended.
    await userEvent.click(canvas.getByRole("button", { name: "Ver 80 grupos más de 720" }));
    await expect(await canvas.findByRole("button", { name: /\bCabar\b/ })).toBeVisible();
    await expect(canvas.getByRole("button", { name: /\bDazur\b/ })).toBeVisible();
    await expect(agrupados().at(-1)?.grouping?.pagination).toEqual({
      limit: 80,
      strategy: { rows: 80 },
    });
    await expect(
      canvas.getByRole("button", { name: "Ver 80 grupos más de 640" }),
    ).toBeVisible();
    // The summary still says the whole set.
    await expect(canvas.getByText(/800 grupos · 2329 registros/)).toBeVisible();
  },
};

/** Whether the register answers. */
const padron = { caido: false };
const NO_RESPONDE: Problem = {
  kind: "unavailable",
  reason: "SERVICE_UNAVAILABLE",
  detail: "El padrón no contesta.",
  next_step: "retry_later",
  retryable: true,
  errors: [],
  extensions: {},
};
const seNiega = () => (padron.caido ? NO_RESPONDE : undefined);

export const LosSiguientesQueNoLlegan: Story = {
  render: () => <Padron />,
  decorators: [
    (Story) => (
      <Escenario tables={PADRON} refuse={seNiega} latency={30}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    padron.caido = false;
    const canvas = within(canvasElement);
    await agruparPor(canvasElement, "Apellido paterno");
    const siguientes = "Ver 80 grupos más de 720";
    await canvas.findByRole("button", { name: siguientes });
    // The next ones are refused: it says so, and the ones in hand stay.
    padron.caido = true;
    await userEvent.click(canvas.getByRole("button", { name: siguientes }));
    await expect(await canvas.findByText(/El padrón no contesta/)).toBeVisible();
    await expect(canvas.getByRole("button", { name: /\bAlbar\b/ })).toBeVisible();
    // Asked for again, they arrive, and nothing is said of the time they did not.
    padron.caido = false;
    await userEvent.click(canvas.getByRole("button", { name: siguientes }));
    await expect(await canvas.findByRole("button", { name: /\bCabar\b/ })).toBeVisible();
    await expect(canvas.queryByText(/El padrón no contesta/)).toBeNull();
  },
};

export const LosApellidosDeUnDepartamento: Story = {
  render: () => <Padron />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    pedidos.length = 0;
    const canvas = within(canvasElement);
    await agruparPor(canvasElement, "Departamento", "Apellido paterno");
    // The departments first — only that level is asked.
    const laPaz = await canvas.findByRole("button", { name: /La Paz.*259/ });
    await expect(canvas.getByText(/9 grupos · 2329 registros/)).toBeVisible();
    await expect(agrupados().at(-1)?.grouping?.group_by).toEqual([{ field: "departamento" }]);
    // Opening La Paz asks ITS surnames — its own criteria, the next level, a page of them.
    await userEvent.click(laPaz);
    await expect(
      await canvas.findByRole("button", { name: "Ver 80 grupos más de 179" }),
    ).toBeVisible();
    const apellidos = agrupados().at(-1)!;
    await expect(apellidos.grouping?.group_by).toEqual([{ field: "apellido_paterno" }]);
    await expect(JSON.stringify(apellidos.selection)).toContain('"lp"');
    await expect(apellidos.pagination).toEqual({ limit: 0 });
    // And their next page, inside La Paz.
    await userEvent.click(canvas.getByRole("button", { name: "Ver 80 grupos más de 179" }));
    await expect(
      await canvas.findByRole("button", { name: "Ver 80 grupos más de 99" }),
    ).toBeVisible();
    await expect(agrupados().at(-1)?.grouping?.pagination).toEqual({
      limit: 80,
      strategy: { rows: 80 },
    });
  },
};

export const OtroOrdenNoCierraLoAbierto: Story = {
  render: () => <Padron />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    pedidos.length = 0;
    const canvas = within(canvasElement);
    await agruparPor(canvasElement, "Departamento");
    await userEvent.click(await canvas.findByRole("button", { name: /La Paz.*259/ }));
    // La Paz's people: its first page of rows, read with its own criteria.
    await expect(await canvas.findByText("C-00001")).toBeVisible();
    const antes = pedidos.length;

    // Another order is another question: the groups are read again, and La Paz stays open —
    // its rows read again in the new order, never closed.
    const nombre = within(canvas.getByRole("columnheader", { name: /Nombre/ })).getByRole(
      "button",
    );
    await userEvent.click(nombre);
    await waitFor(() =>
      expect(
        pedidos
          .slice(antes)
          .some(
            (one) =>
              one.grouping === undefined &&
              JSON.stringify(one.selection).includes('"lp"') &&
              JSON.stringify(one.order).includes("nombre"),
          ),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(canvas.getAllByText(/^Persona \d+$/).length).toBeGreaterThan(0),
    );
    await expect(canvas.getByRole("button", { name: /La Paz.*259/ })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    // Grouped, the list does not ask its own ungrouped page under the groups: every plain
    // reading after the order is a group's rows.
    const sueltos = pedidos
      .slice(antes)
      .filter(
        (one) =>
          one.grouping === undefined &&
          !JSON.stringify(one.selection).includes("departamento"),
      );
    await expect(sueltos).toHaveLength(0);
  },
};

export const UnGrupoPorPaginas: Story = {
  render: () => <Padron />,
  decorators: escenario,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await agruparPor(canvasElement, "Departamento");
    // La Paz holds 259: opened, its line says which of them it shows — Odoo's pager.
    await userEvent.click(await canvas.findByRole("button", { name: /La Paz.*259/ }));
    const pager = async () =>
      within(
        await waitFor(() => {
          const found = canvasElement.querySelector<HTMLElement>('[data-ui="pile.pager"]');
          if (found === null) throw new Error("no pager yet");
          return found;
        }),
      );
    await waitFor(async () => expect((await pager()).getByText(/1–50/)).toBeVisible());
    // The next page, in place of the first — the group still open, the next rows on screen.
    await userEvent.click((await pager()).getByRole("button", { name: "Página siguiente" }));
    await waitFor(async () => expect((await pager()).getByText(/51–100/)).toBeVisible());
    // And back.
    await userEvent.click((await pager()).getByRole("button", { name: "Página anterior" }));
    await waitFor(async () => expect((await pager()).getByText(/1–50/)).toBeVisible());
    // «Ver más» stays under it, adding the next ones to the page on screen.
    await expect(canvas.getByRole("button", { name: /^Ver 50 más de/ })).toBeVisible();
  },
};
