import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { SavedView, SavedViews } from "@sincpro/client-framework/collections";
import {
  browserSavedViews,
  defineList,
  EntityList,
  entityView,
  type ListDefinition,
  UserWorkspace,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { Escenario } from "./support/escenario";
import { enLaRedLocal } from "./support/red-local";
import { servidorVentas } from "./support/servidor";
import { clientes, type Factura, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/110 · Las vistas de cada persona",
  parameters: {
    docs: {
      description: {
        component:
          "Cada persona arma la lista a su modo —filtros, agrupación, orden y forma de mirar— y la **guarda con un nombre**. Se guarda la pregunta, nunca los registros: mañana responde con los de mañana. **Dónde se guardan lo dice la aplicación** (`GlobalContext savedViews`): su backend, para que sigan a la persona, o este navegador (`browserSavedViews({ owner })`), separadas por persona. Sin eso, ninguna lista lo ofrece.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const olvidar = () => window.localStorage.clear();

function Facturas({
  lista = facturas,
}: {
  lista?: typeof facturas | ListDefinition<Factura>;
}) {
  return <EntityList entity={lista} />;
}

function Ventas({
  guardadas,
  persona = "ana",
  lista,
}: {
  guardadas?: SavedViews;
  persona?: string;
  lista?: typeof facturas | ListDefinition<Factura>;
}) {
  const { tables } = useMemo(servidorVentas, []);
  const delNavegador = useMemo(() => browserSavedViews({ owner: persona }), [persona]);
  return (
    <Escenario
      tables={tables}
      latency={40}
      entities={[facturas, clientes]}
      savedViews={guardadas ?? delNavegador}
    >
      <Facturas lista={lista} />
    </Escenario>
  );
}

const PAGADAS: SavedView = {
  id: "pagadas",
  name: "Pagadas",
  filters: [
    {
      id: "estado-pagada",
      kind: "filter",
      label: "Estado: Pagada",
      selection: { field: "state", operator: "=", value: "paid" },
    },
  ],
  levels: [],
  order: [],
  face: "table",
  initial: true,
};

async function abrirCortes(canvasElement: HTMLElement) {
  const cortes = await within(canvasElement).findByRole("button", {
    name: /filtrar, agrupar y favoritos/i,
  });
  if (cortes.getAttribute("aria-expanded") !== "true") await userEvent.click(cortes);
  return within(canvasElement.ownerDocument.body);
}

export const GuardarYVolverAPoner: Story = {
  beforeEach: olvidar,
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText("Borrador");
    const barra = canvas.getByRole("combobox", { name: "Buscar" });
    await userEvent.type(barra, "pagada");
    const sugerencias = within(await canvas.findByRole("listbox", { name: "Sugerencias" }));
    await userEvent.click(await sugerencias.findByRole("option", { name: /Estado.*Pagada/ }));
    await waitFor(() => expect(canvas.queryAllByText("Borrador")).toHaveLength(0));
    const page = await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Guardar esta vista…"));
    const ventana = within(await page.findByRole("dialog", { name: "Guardar esta vista" }));
    // Nothing of the panel is left over the window.
    await waitFor(() => expect(page.queryByText("Búsqueda avanzada…")).toBeNull());
    await waitFor(() =>
      expect(ventana.getByRole("textbox", { name: "Nombre" })).toHaveFocus(),
    );
    await userEvent.keyboard("Las pagadas");
    await userEvent.click(ventana.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(page.queryByRole("dialog", { name: /Guardar/ })).toBeNull());
    // Off, the list is whole again; the view puts it back.
    await userEvent.click(barra);
    await userEvent.keyboard("{Backspace}{Backspace}");
    await waitFor(() => expect(canvas.queryAllByText("Borrador").length).toBeGreaterThan(0));
    await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Las pagadas"));
    await expect(await canvas.findByTitle("Estado: Pagada")).toBeInTheDocument();
    await waitFor(() => expect(canvas.queryAllByText("Borrador")).toHaveLength(0));
  },
};

/** Servida por `http` en la red de la oficina, una vista se guarda igual. */
export const GuardarEnLaRedDeLaOficina: Story = {
  beforeEach: () => {
    olvidar();
    return enLaRedLocal();
  },
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findAllByText("Borrador");
    const page = await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Guardar esta vista…"));
    const ventana = within(await page.findByRole("dialog", { name: "Guardar esta vista" }));
    await userEvent.type(ventana.getByRole("textbox", { name: "Nombre" }), "Todas");
    await userEvent.click(ventana.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    const kept = await browserSavedViews({ owner: "ana" }).read(facturas.kind);
    await expect(kept.map((one) => one.name)).toEqual(["Todas"]);
  },
};

export const AbrirConLaSuya: Story = {
  beforeEach: async () => {
    olvidar();
    await browserSavedViews({ owner: "ana" }).write(facturas.kind, [PAGADAS]);
  },
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Estado: Pagada")).toBeInTheDocument();
    await waitFor(() => expect(canvas.queryAllByText("Borrador")).toHaveLength(0));
  },
};

export const LaDeOtraPersonaNoSeVe: Story = {
  beforeEach: AbrirConLaSuya.beforeEach!,
  render: () => <Ventas persona="luis" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText("Borrador");
    const page = await abrirCortes(canvasElement);
    await expect(await page.findByText("Guardar esta vista…")).toBeInTheDocument();
    await expect(page.queryByText("Pagadas")).toBeNull();
  },
};

const LLENO: SavedViews = {
  read: async () => [PAGADAS].map(({ initial: _initial, ...view }) => view),
  write: async () => {
    throw new Error("No hay lugar para guardar.");
  },
};

export const SiNoSePudoGuardarLoDice: Story = {
  render: () => <Ventas guardadas={LLENO} />,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findAllByText("Borrador");
    const page = await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Administrar vistas…"));
    const ventana = within(await page.findByRole("dialog", { name: "Administrar vistas" }));
    await userEvent.click(ventana.getByRole("button", { name: "Quitar" }));
    await expect(await ventana.findByText(/No hay lugar para guardar/)).toBeInTheDocument();
    // Nothing was lost: the view is still there.
    await expect(ventana.getByRole("listitem", { name: "Pagadas" })).toBeInTheDocument();
  },
};

export const ElMismoNombreReemplaza: Story = {
  beforeEach: AbrirConLaSuya.beforeEach!,
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("Estado: Pagada");
    const page = await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Guardar esta vista…"));
    const ventana = within(await page.findByRole("dialog", { name: "Guardar esta vista" }));
    await userEvent.type(ventana.getByRole("textbox", { name: "Nombre" }), "pagadas");
    await userEvent.click(ventana.getByRole("button", { name: "Reemplazar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    const kept = await browserSavedViews({ owner: "ana" }).read(facturas.kind);
    await expect(kept.map((one) => one.name)).toEqual(["pagadas"]);
  },
};

export const LasColumnasQueEligio: Story = {
  beforeEach: olvidar,
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText("Borrador");
    const columna = () => canvas.queryByRole("columnheader", { name: /^Vence/ });
    await expect(columna()).toBeInTheDocument();
    const page = within(canvasElement.ownerDocument.body);
    const elegir = async () => {
      await userEvent.click(canvas.getByRole("button", { name: /columnas/i }));
      await userEvent.click(await page.findByRole("checkbox", { name: "Mostrar Vence" }));
      await userEvent.keyboard("{Escape}");
    };
    await elegir();
    await waitFor(() => expect(columna()).toBeNull());
    await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Guardar esta vista…"));
    const ventana = within(await page.findByRole("dialog", { name: "Guardar esta vista" }));
    await userEvent.type(ventana.getByRole("textbox", { name: "Nombre" }), "Sin vencimiento");
    await userEvent.click(ventana.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    // Se guarda lo que cambió y no la lista entera: una columna que la pantalla gane mañana
    // aparece también en esta vista.
    const [guardada] = await browserSavedViews({ owner: "ana" }).read(facturas.kind);
    await expect(guardada?.layout).toEqual({ hidden: ["due_date"] });
    await expect(guardada).not.toHaveProperty("columns");
    await elegir();
    await waitFor(() => expect(columna()).toBeInTheDocument());
    await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Sin vencimiento"));
    await waitFor(() => expect(columna()).toBeNull());
  },
};

/** Una vista guardada antes de la 6.0 decía todas las columnas que tenía a la vista: se sigue
 *  abriendo como quedó, y al cambiarle una se guarda como las de ahora. */
export const UnaVistaDeAntes: Story = {
  beforeEach: async () => {
    olvidar();
    await browserSavedViews({ owner: "ana" }).write(facturas.kind, [
      {
        ...PAGADAS,
        columns: ["number", "customer_id", "state"],
        layout: { pinned: ["state"] },
      },
    ]);
  },
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Estado: Pagada");
    const page = within(canvasElement.ownerDocument.body);
    const titulos = () =>
      canvas
        .getAllByRole("columnheader")
        .map((una) => una.textContent?.trim() ?? "")
        .filter((una) => una !== "");
    await waitFor(() => expect(titulos()).toHaveLength(3));
    await expect(titulos()[0]).toMatch(/^Estado/);

    await userEvent.click(canvas.getByRole("button", { name: /columnas/i }));
    await userEvent.click(await page.findByRole("checkbox", { name: "Mostrar Total" }));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(titulos()).toHaveLength(4));
    await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Guardar esta vista…"));
    const ventana = within(await page.findByRole("dialog", { name: "Guardar esta vista" }));
    await userEvent.type(ventana.getByRole("textbox", { name: "Nombre" }), "Pagadas");
    await userEvent.click(ventana.getByRole("button", { name: "Reemplazar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    const [guardada] = await browserSavedViews({ owner: "ana" }).read(facturas.kind);
    await expect(guardada).not.toHaveProperty("columns");
    await expect(guardada?.layout?.pinned).toEqual(["state"]);
    await expect(guardada?.layout?.hidden).toContain("due_date");
    await expect(guardada?.layout?.hidden).not.toContain("amount_total");
  },
};

/** El cierre del mes se lee todos los días: el total al lado del número, y ése siempre a la
 *  vista. */
export const LasColumnasComoLasOrdeno: Story = {
  beforeEach: olvidar,
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findAllByText("Borrador");
    const page = within(canvasElement.ownerDocument.body);
    const titulos = () =>
      canvas
        .getAllByRole("columnheader")
        .map((una) => una.textContent?.trim() ?? "")
        .filter((una) => una !== "");
    const comoVenia = titulos();
    await userEvent.click(canvas.getByRole("button", { name: /columnas/i }));
    await userEvent.click(
      await page.findByRole("button", { name: "Dejar Total a la vista, a la izquierda" }),
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(titulos()[0]).toMatch(/^Total/));
    // La planilla es la misma lista: el mismo orden.
    await userEvent.click(canvas.getByLabelText("Planilla"));
    await canvas.findByRole("grid");
    await waitFor(() =>
      expect(titulos().find((una) => /[a-z]{3}/.test(una))).toMatch(/^Total/),
    );
    await userEvent.click(canvas.getByLabelText("Tabla"));
    await waitFor(() => expect(canvas.queryByRole("grid")).toBeNull());

    await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Guardar esta vista…"));
    const ventana = within(await page.findByRole("dialog", { name: "Guardar esta vista" }));
    await userEvent.type(ventana.getByRole("textbox", { name: "Nombre" }), "El cierre");
    await userEvent.click(ventana.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    const [guardada] = await browserSavedViews({ owner: "ana" }).read(facturas.kind);
    await expect(guardada?.layout?.pinned).toEqual(["amount_total"]);

    // Vuelve a como venía, y la vista la pone otra vez.
    await userEvent.click(canvas.getByRole("button", { name: /columnas/i }));
    await userEvent.click(
      await page.findByRole("button", { name: "Volver a las columnas originales" }),
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(titulos()).toEqual(comoVenia));
    await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("El cierre"));
    await waitFor(() => expect(titulos()[0]).toMatch(/^Total/));
  },
};

/** Dos pestañas: la otra guarda una vista después de que ésta leyó las suyas. */
export const LoQueGuardoOtraPestana: Story = {
  beforeEach: AbrirConLaSuya.beforeEach!,
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    await within(canvasElement).findByText("Estado: Pagada");
    const otra = browserSavedViews({ owner: "ana" });
    await otra.write(facturas.kind, [
      ...(await otra.read(facturas.kind)),
      { ...PAGADAS, id: "otra", name: "La de la otra pestaña" },
    ]);
    const page = await abrirCortes(canvasElement);
    await userEvent.click(await page.findByText("Guardar esta vista…"));
    const ventana = within(await page.findByRole("dialog", { name: "Guardar esta vista" }));
    await userEvent.type(ventana.getByRole("textbox", { name: "Nombre" }), "La mía");
    await userEvent.click(ventana.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    const quedaron = (await otra.read(facturas.kind)).map((one) => one.name);
    await expect(quedaron).toEqual(["Pagadas", "La de la otra pestaña", "La mía"]);
  },
};

const POR_ESTADO = defineList(facturas, {
  id: "por-estado",
  title: "Por estado",
  groupBy: "state",
});

/** La lista con nombre abre agrupada: eso no es que alguien ya la haya tocado. */
export const AbreConLaSuyaAunqueVengaAgrupada: Story = {
  beforeEach: async () => {
    olvidar();
    await browserSavedViews({ owner: "ana" }).write(POR_ESTADO.key, [
      { ...PAGADAS, initial: true },
    ]);
  },
  render: () => <Ventas lista={POR_ESTADO} />,
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByText("Estado: Pagada"),
    ).toBeInTheDocument();
  },
};

function Aplicacion() {
  const operations = useMemo(() => {
    const { tables, handle } = servidorVentas();
    return restOperations(memoryTransport(tables, { latency: 20, handle }));
  }, []);
  const views = useMemo(
    () => [entityView(facturas, { operations, name: "Facturas" })],
    [operations],
  );
  const guardadas = useMemo(() => browserSavedViews({ owner: "ana" }), []);
  return (
    <UserWorkspace
      operations={operations}
      metas={useMemo(() => metasOfTables(servidorVentas().tables), [])}
      views={views}
      start={facturas.ref()}
      savedViews={guardadas}
    />
  );
}

/** The application's root takes what the provider takes: where a person's views are kept, too. */
export const EnLaAplicacionEntera: Story = {
  parameters: { layout: "fullscreen" },
  beforeEach: AbrirConLaSuya.beforeEach!,
  render: () => <Aplicacion />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Estado: Pagada")).toBeInTheDocument();
    const page = await abrirCortes(canvasElement);
    await expect(await page.findByText("Guardar esta vista…")).toBeInTheDocument();
    await expect(page.getByText("Administrar vistas…")).toBeInTheDocument();
  },
};
