import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { Expression } from "@sincpro/criteria";
import type { ResourceRef, ViewProps } from "@sincpro/web-composer";
import {
  Action,
  type ApplicationModule,
  defineAction,
  EntityPicker,
  entityView,
  ListScreen,
  PublishedActions,
  RecordScreen,
  screenView,
  useActions,
  useCollection,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Button, type ViewStyle, ViewStyleProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BookCheck, BookX } from "lucide-react";
import { type ComponentType, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import { type Factura, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/139 · Una acción, escrita una vez",
  parameters: {
    docs: {
      description: {
        component:
          "«Publicar» una factura se escribía en su ficha, otra vez en su fila, y en la búsqueda no estaba. Ahora la escribe **una vez el módulo que la conoce**, con `defineAction(facturas, { id, label, command, when, look })`, y la publica en `ApplicationModule.actions`: sale en la ficha, en las filas de sus listas y en ⌘K, dibujada y ejecutada igual. Es de Contabilidad, y Ventas no sabe que existe. ⌘K ofrece todo lo que ofrece la ficha que se mira, y lo ejecuta en ella: la misma ventana, el mismo rechazo. Una pantalla que quiera decirla a su manera escribe un `<Action>` con el mismo `id`.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const BORRADOR = "F-2026-0001";
/** A draft and one that was paid: what is offered on each. */
const LAS_DOS: Expression<Factura> = {
  field: "number",
  operator: "in",
  value: [BORRADOR, "F-2026-0003"],
};

/* ── Contabilidad: conoce la factura; Ventas no la conoce a ella ───────────────────────────── */

const publicar = defineAction<Factura>(facturas, {
  id: "contabilidad.publicar",
  label: "Publicar",
  command: facturas.record.commands.confirmar,
  when: { field: "state", operator: "=", value: "draft" },
  primary: true,
  hint: "Entra al libro de ventas",
  look: { icon: BookCheck },
});

/** It undoes: what it would do is asked first, and its reason with it. */
const anular = defineAction<Factura>(facturas, {
  id: "contabilidad.anular",
  label: "Anular en el libro…",
  command: facturas.record.commands.anular,
  when: (factura) => factura.state === "draft" || factura.state === "posted",
  destructive: true,
  look: {
    icon: BookX,
    onRows: false,
    ask: [{ name: "motivo", label: "Motivo", required: true }],
  },
});

const contabilidad: ApplicationModule = {
  name: "contabilidad",
  actions: [publicar, anular],
};

// What it is drawn with is the web's, checked where it is written.
// @ts-expect-error a look has no `icno`
defineAction<Factura>(facturas, { id: "contabilidad.mal", label: "Mal", command: facturas.record.commands.anular, look: { icno: BookX } }); // prettier-ignore

/* ── La aplicación: Ventas, con su ficha o la del framework, y quien publica ───────────────── */

const Facturas = () => (
  <ListScreen
    entity={facturas}
    columns={["number", "customer_name", "state", "amount_total"]}
  />
);

function Aplicacion({
  start,
  ficha,
  otros = [contabilidad],
  estilo = "traditional",
}: {
  start: ResourceRef;
  ficha?: ComponentType<ViewProps>;
  otros?: readonly ApplicationModule[];
  /** How the application draws its actions: the bar's buttons, or one pill that floats. */
  estilo?: ViewStyle;
}) {
  const { operations, ventas } = useMemo(() => {
    const { tables, handle } = servidorVentas();
    const operations = restOperations(memoryTransport(tables, { latency: 20, handle }));
    const ventas: ApplicationModule = {
      name: "ventas",
      entities: [facturas],
      metas: metasOfTables(tables),
      views: [
        entityView(facturas, { name: "Facturas", list: Facturas, record: ficha }),
        tarjetas,
        selector,
      ],
    };
    return { operations, ventas };
  }, [ficha]);
  return (
    <ViewStyleProvider value={estilo}>
      <UserWorkspace operations={operations} modules={[ventas, ...otros]} start={start} />
    </ViewStyleProvider>
  );
}

/** Where the record's actions are drawn: `bottom`, the pill that floats, or in the bar. */
const lugarDe = (action: HTMLElement) =>
  action.closest('[data-ui="dock"]')?.getAttribute("data-placement") ?? "inline";

/** ⌘K, and what it offers to do. */
async function buscar(canvasElement: HTMLElement) {
  await userEvent.keyboard("{Meta>}k{/Meta}");
  const page = within(canvasElement.ownerDocument.body);
  return within(await page.findByRole("dialog", { name: "Paleta de comandos" }));
}

const filaDe = async (canvasElement: HTMLElement, numero: string) => {
  const canvas = within(canvasElement);
  return within((await canvas.findByText(numero)).closest("tr")!);
};

export const EnLaFila: Story = {
  render: () => <Aplicacion start={facturas.listRef(LAS_DOS)} />,
  play: async ({ canvasElement }) => {
    const borrador = await filaDe(canvasElement, BORRADOR);
    await expect(borrador.getByText("Borrador")).toBeVisible();
    // Only where it holds; the one that asks for a reason said that it keeps to the record's screen.
    const pagada = await filaDe(canvasElement, "F-2026-0003");
    await expect(pagada.queryByRole("button", { name: "Publicar" })).toBeNull();
    await expect(borrador.queryByRole("button", { name: /Anular/ })).toBeNull();
    await userEvent.click(borrador.getByRole("button", { name: "Publicar" }));
    await waitFor(async () =>
      expect((await filaDe(canvasElement, BORRADOR)).getByText("Publicada")).toBeVisible(),
    );
    await waitFor(async () =>
      expect(
        (await filaDe(canvasElement, BORRADOR)).queryByRole("button", { name: "Publicar" }),
      ).toBeNull(),
    );
  },
};

export const AlElegirNoSeOfrece: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Una lista abierta para elegir contesta a quien preguntó: sus filas no ofrecen acciones, y la papelera tampoco.",
      },
    },
  },
  render: () => <Aplicacion start={facturas.chooserRef(BORRADOR)} />,
  play: async ({ canvasElement }) => {
    const borrador = await filaDe(canvasElement, BORRADOR);
    await expect(borrador.getByText("Borrador")).toBeVisible();
    await expect(borrador.queryByRole("button", { name: "Publicar" })).toBeNull();
  },
};

/** A picker that chooses in a window of its own, as one inside a dialog does. */
function Selector() {
  const [elegida, elegir] = useState<string | null>(null);
  return (
    <div className="max-w-md p-6">
      <EntityPicker
        entity={facturas}
        value={elegida}
        onChange={elegir}
        aria-label="Factura"
        criteria={{ selection: LAS_DOS }}
        ownChooser
      />
      <p>Elegida: {elegida ?? "ninguna"}</p>
    </div>
  );
}

export const EnLaVentanaDeUnSelectorTampoco: Story = {
  render: () => <Aplicacion start={{ domain: "ventas", kind: "selector" }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("combobox", { name: "Factura" }));
    await userEvent.click(await page.findByRole("option", { name: /^Buscar más…/ }));
    const ventana = within(await page.findByRole("dialog", { name: "Facturas" }));
    const fila = within((await ventana.findByText(BORRADOR)).closest("tr")!);
    await expect(fila.queryByRole("button", { name: "Publicar" })).toBeNull();
    await userEvent.click(fila.getByText("Borrador"));
    await expect(await canvas.findByText(`Elegida: ${BORRADOR}`)).toBeVisible();
  },
};

export const EnLaFicha: Story = {
  render: () => <Aplicacion start={facturas.ref(BORRADOR)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("button", { name: "Publicar" }));
    await waitFor(() =>
      expect(canvas.queryByRole("button", { name: "Publicar" })).toBeNull(),
    );

    // The other one is in «Más», asks its reason, and says what it would do before it does.
    await userEvent.click(canvas.getByRole("button", { name: /Más/ }));
    await userEvent.click(await page.findByRole("menuitem", { name: /Anular en el libro/ }));
    const ventana = within(await page.findByRole("dialog", { name: "Anular en el libro" }));
    await expect(ventana.getByRole("button", { name: "Confirmar" })).toBeDisabled();
    await userEvent.type(
      ventana.getByRole("textbox", { name: /Motivo/ }),
      "Se facturó dos veces",
    );
    await userEvent.click(ventana.getByRole("button", { name: "Confirmar" }));
    await expect(await ventana.findByText(/sale del libro de ventas/)).toBeVisible();
    await userEvent.click(ventana.getByRole("button", { name: "Hacerlo" }));
    await waitFor(() => expect(canvas.getAllByText("Anulada").length).toBeGreaterThan(0));
  },
};

export const EnLaBusqueda: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "⌘K sobre una ficha ofrece lo que ofrece su barra, con «Eliminar» y todo. Mientras hay algo escrito sin guardar no ofrece nada: la barra tampoco, solo guardar o descartar.",
      },
    },
  },
  render: () => <Aplicacion start={facturas.ref(BORRADOR)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByRole("button", { name: "Publicar" });

    // One that asks opens its window in the screen, and closing it leaves everything as it was.
    const primera = await buscar(canvasElement);
    await userEvent.click(primera.getByRole("option", { name: /Anular en el libro/ }));
    const ventana = await page.findByRole("dialog", { name: "Anular en el libro" });
    await userEvent.click(within(ventana).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(ventana).not.toBeInTheDocument());

    const nota = canvas.getByRole("textbox", { name: "Nota" });
    await userEvent.type(nota, "con cuidado");
    const escribiendo = await buscar(canvasElement);
    await expect(escribiendo.queryByRole("option", { name: /Publicar/ })).toBeNull();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await canvas.findByRole("button", { name: /Descartar/ }));

    await canvas.findByRole("button", { name: "Publicar" });
    const segunda = await buscar(canvasElement);
    await userEvent.type(segunda.getByRole("combobox"), "publi");
    await userEvent.keyboard("{Enter}");
    await waitFor(() => expect(canvas.getAllByText("Publicada").length).toBeGreaterThan(0));
    await waitFor(() =>
      expect(canvas.queryByRole("button", { name: "Publicar" })).toBeNull(),
    );
  },
};

export const EnElEstiloModerno: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "La acción es la misma y el estilo de la aplicación la dibuja: en el tradicional, los botones de la barra con su menú; en el moderno, una píldora que flota abajo. En los dos pregunta, avisa y se busca igual.",
      },
    },
  },
  render: () => <Aplicacion start={facturas.ref(BORRADOR)} estilo="modern" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const accion = await canvas.findByRole("button", { name: "Publicar" });
    await expect(lugarDe(accion)).toBe("bottom");

    await userEvent.click(canvas.getByRole("button", { name: /Más/ }));
    await userEvent.click(await page.findByText("Anular en el libro…"));
    const ventana = within(await page.findByRole("dialog", { name: "Anular en el libro" }));
    await userEvent.type(ventana.getByRole("textbox", { name: /Motivo/ }), "Duplicada");
    await userEvent.click(ventana.getByRole("button", { name: "Confirmar" }));
    await expect(await ventana.findByText(/sale del libro de ventas/)).toBeVisible();
    await userEvent.click(ventana.getByRole("button", { name: "Cancelar" }));

    const paleta = await buscar(canvasElement);
    await userEvent.click(paleta.getByRole("option", { name: "Publicar" }));
    await waitFor(() => expect(canvas.getAllByText("Publicada").length).toBeGreaterThan(0));
  },
};

/** Sales' own screen says it its way: with the same `id`, it takes the place of the published one. */
const FichaQueLaDiceASuManera = () => (
  <RecordScreen entity={facturas}>
    <RecordScreen.Actions>
      <Action<Factura>
        id={publicar.id}
        label="Publicar y avisar al cliente"
        primary
        when={(factura) => factura.state === "draft"}
        command={facturas.record.commands.confirmar}
      />
    </RecordScreen.Actions>
  </RecordScreen>
);

/** One that shows an invoice and nothing to do with it. */
const FichaSinLasPublicadas = () => (
  <RecordScreen entity={facturas} publishedActions={false} />
);

export const UnaPantallaPuedeDejarlasAfuera: Story = {
  render: () => <Aplicacion start={facturas.ref(BORRADOR)} ficha={FichaSinLasPublicadas} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("textbox", { name: "Nota" });
    await expect(canvas.queryByRole("button", { name: "Publicar" })).toBeNull();
    const paleta = await buscar(canvasElement);
    await expect(paleta.queryByRole("option", { name: "Publicar" })).toBeNull();
  },
};

export const LaPantallaLaDiceASuManera: Story = {
  render: () => <Aplicacion start={facturas.ref(BORRADOR)} ficha={FichaQueLaDiceASuManera} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("button", { name: "Publicar y avisar al cliente" });
    await expect(canvas.queryByRole("button", { name: "Publicar" })).toBeNull();
  },
};

/* ── Un dibujo propio: las mismas acciones, en unas tarjetas de la aplicación ──────────────── */

function Tarjetas() {
  const collection = useCollection(facturas.collection, { criteria: { selection: LAS_DOS } });
  const actions = useActions<Factura>({
    name: "Tarjetas",
    children: <PublishedActions on={facturas} />,
    subjects: collection.rows,
    keyOf: (factura) => factura.number,
    definition: facturas.record,
    afterRun: collection.reload,
  });
  return (
    <ul className="flex flex-col gap-2 p-4">
      {collection.rows.map((factura) => (
        <li key={factura.number} className="flex items-center gap-3">
          <span>
            {factura.number} · {factura.state}
          </span>
          {actions.offered(factura).map((one) => (
            <Button key={one.id} size="sm" disabled={one.disabled} onClick={one.start}>
              {one.label}
            </Button>
          ))}
        </li>
      ))}
      {actions.drawn}
    </ul>
  );
}

const selector = screenView({
  domain: "ventas",
  kind: "selector",
  title: () => "Elegir una factura",
  load: async () => Selector,
});
const tarjetas = screenView({
  domain: "ventas",
  kind: "tarjetas",
  title: () => "Facturas en tarjetas",
  load: async () => Tarjetas,
});

export const EnUnDibujoPropio: Story = {
  render: () => <Aplicacion start={{ domain: "ventas", kind: "tarjetas" }} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const tarjeta = within((await canvas.findByText(`${BORRADOR} · draft`)).closest("li")!);
    await expect(tarjeta.getByRole("button", { name: /Anular en el libro/ })).toBeVisible();
    await userEvent.click(tarjeta.getByRole("button", { name: "Publicar" }));
    await expect(await canvas.findByText(`${BORRADOR} · posted`)).toBeVisible();
  },
};

export const SinElModuloNoSeOfrece: Story = {
  render: () => <Aplicacion start={facturas.ref(BORRADOR)} otros={[]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("textbox", { name: "Nota" });
    await expect(canvas.queryByRole("button", { name: "Publicar" })).toBeNull();
  },
};
