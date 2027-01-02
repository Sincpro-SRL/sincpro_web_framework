import { memoryTransport, type ResourceRef, restOperations } from "@sincpro/client-framework";
import type { AggregatesOptions } from "@sincpro/client-framework/screens";
import { useView } from "@sincpro/web-composer";
import {
  Action,
  type Aggregates,
  AggregatesProvider,
  AggregatesScreen,
  dirtyOfAggregates,
  entityView,
  GlobalContext,
  RecordScreen,
  refusalOfAggregates,
  screenView,
  useAggregate,
  useAggregates,
  useAggregatesContext,
  useCollection,
  useGlobalContext,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { Button, Callout, ViewStyleProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Ban, HandCoins, Mail, PackageCheck } from "lucide-react";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import {
  type Entrega,
  entregas,
  type Factura,
  facturas,
  servidorDeLaVenta,
  VENTA,
  type Venta,
  VENTA_SIN_FACTURA,
  ventas,
} from "./support/venta";

const meta: Meta = {
  title: "Casos de uso/131 · Varios registros en una sola pantalla",
  parameters: {
    layout: "fullscreen",
    docs: {
      description: {
        component:
          "Una venta, su factura y sus entregas son tres procesos de tres contextos, y una persona los sigue como uno. Ninguno es dueño de los otros, así que la pantalla no es la ficha de ninguno: **`useAggregates`** dice cuáles son —la factura se lee de la venta, o no hay— y los gobierna juntos: qué está sin guardar en cualquiera, **un solo «Guardar»**, qué se guardó y qué no. **`AggregatesProvider`** los comparte con toda la pantalla: una sección pide el suyo con `useAggregate(facturas.record)` y nadie se lo pasa. **`AggregatesScreen`** es la pantalla ya armada, y sus bloques son los de `RecordScreen`: la plantilla de la factura se escribe una vez y se dibuja en su ficha, aquí, o en una página propia. No es una transacción: se guarda uno tras otro y se para en el primero que el servidor rechaza. Cuando la regla es todo o nada, el mismo «Guardar» llama a un solo Comando del servidor (`store`).",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

type Registros = { venta: typeof ventas.record; factura: typeof facturas.record };

// ── Each aggregate's own sections: written once, by whoever owns it ──────────────────────────

function CobrarFactura() {
  return (
    <Action
      id="cobrar"
      label="Registrar cobro"
      icon={HandCoins}
      primary
      when={(factura: Factura) => factura.estado === "POR_COBRAR"}
      command={facturas.record.commands.cobrar}
    />
  );
}

/** A block of the application's: neither fields nor a card. */
function CuantoSeCobro() {
  const { record, isNew } = useScreenRecord(facturas);
  return isNew ? null : <p>Cobrado hasta hoy: Bs {record.cobrado}</p>;
}

/** The invoice's section: the same one on its own screen, on the sale's follow-up, in a page. */
function SeccionDeFactura() {
  return (
    <RecordScreen.Aggregate
      entity={facturas}
      title="Factura"
      absent={<Callout tone="info">Esta venta todavía no tiene factura</Callout>}
    >
      <RecordScreen.Actions>
        <CobrarFactura />
      </RecordScreen.Actions>
      <RecordScreen.Fields names={["nit", "vence"]} />
      <CuantoSeCobro />
    </RecordScreen.Aggregate>
  );
}

function SeccionDeVenta() {
  return (
    <RecordScreen.Aggregate entity={ventas} title="Venta">
      <RecordScreen.Actions>
        <Action
          id="avisar"
          label="Avisar al cliente"
          icon={Mail}
          command={ventas.record.commands.avisar}
        />
        <Action
          id="cancelar"
          label="Cancelar la venta"
          icon={Ban}
          danger
          when={(venta: Venta) => venta.estado === "CONFIRMADA"}
          command={ventas.record.commands.cancelar}
        />
      </RecordScreen.Actions>
      <RecordScreen.Fields names={["cliente", "vendedor"]} />
    </RecordScreen.Aggregate>
  );
}

/** As many as there are: each one is a record of its own, and joins the screen's save. */
function SeccionesDeEntregas() {
  const { id } = useAggregate(ventas.record);
  const { rows } = useCollection(entregas.collection, {
    criteria: ["venta_id", "=", id],
  });
  return rows.map((entrega) => (
    <RecordScreen.Aggregate
      key={entrega.id}
      entity={entregas}
      id={entrega.id}
      title={entrega.numero}
    >
      <RecordScreen.Actions>
        <Action
          id="entregar"
          label="Marcar entregada"
          icon={PackageCheck}
          when={(una: Entrega) => una.estado === "EN_CAMINO"}
          command={entregas.record.commands.entregar}
        />
      </RecordScreen.Actions>
      <RecordScreen.Fields names={["destino"]} />
    </RecordScreen.Aggregate>
  ));
}

// ── Which ones they are: said in one place, whatever draws them ──────────────────────────────

function useVentaYFactura(
  id: string,
  options?: AggregatesOptions<Registros>,
): Aggregates<Registros> {
  return useAggregates(
    {
      venta: { record: ventas.record, opened: id === "" ? { new: {} } : id },
      factura: {
        record: facturas.record,
        opened: ({ venta }) => (venta.isNew ? { new: {} } : venta.record?.factura_id),
        foreignKeys: ({ venta }) => ({ venta_id: venta.id }),
      },
    },
    options,
  );
}

// ── The screens ──────────────────────────────────────────────────────────────────────────────

function SeguimientoDeLaVenta() {
  const { resource } = useView();
  const aggregates = useVentaYFactura(resource.id ?? "");
  const { venta } = aggregates.records;
  return (
    <AggregatesScreen
      aggregates={aggregates}
      title={venta.isNew ? "Venta nueva" : venta.record?.numero}
      subtitle={venta.record?.cliente}
    >
      <SeccionDeVenta />
      <SeccionDeFactura />
      {venta.isNew ? null : <SeccionesDeEntregas />}
    </AggregatesScreen>
  );
}

/** The same sale in cards: what each one answers, and worked on somewhere else. */
function ResumenDeLaVenta() {
  const { resource } = useView();
  const aggregates = useVentaYFactura(resource.id ?? "");
  return (
    <AggregatesScreen
      aggregates={aggregates}
      title={aggregates.records.venta.record?.numero}
      tag={{ label: "En proceso", tone: "info" }}
    >
      <AggregatesScreen.Columns
        side={<AggregatesScreen.Summary entity={ventas} facts={["cliente", "vendedor"]} />}
      >
        <SeccionDeFactura />
      </AggregatesScreen.Columns>
    </AggregatesScreen>
  );
}

/** All or nothing: the screen's one save is one use case of the backend. */
function CorreccionDeLaVenta() {
  const { resource } = useView();
  const { operations } = useGlobalContext();
  const aggregates = useVentaYFactura(resource.id ?? "", {
    store: ({ venta, factura }) =>
      operations.call(ventas.record.commands.corregir, {
        id: venta.id,
        cliente: venta.edit.values["cliente"],
        nit: factura.edit.values["nit"],
      }) as Promise<object>,
  });
  return (
    <AggregatesScreen aggregates={aggregates} title="Corregir la venta">
      <SeccionDeVenta />
      <SeccionDeFactura />
    </AggregatesScreen>
  );
}

/** Written in the sale's block, it reads the invoice around it too: each is asked for by entity. */
function QueSeCobraDeLaVenta() {
  const venta = useScreenRecord(ventas);
  const factura = useScreenRecord(facturas);
  return (
    <p>
      {factura.record.numero} cobra la {venta.record.numero}
    </p>
  );
}

function FichaDeLaFactura() {
  return (
    <RecordScreen entity={facturas}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Notices />
        <SeccionDeFactura />
        <RecordScreen.Aggregate
          entity={ventas}
          title="Venta"
          id={(factura: Factura) => factura.venta_id}
        >
          <RecordScreen.Fields names={["cliente"]} />
          <QueSeCobraDeLaVenta />
        </RecordScreen.Aggregate>
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

const PANTALLAS = {
  seguimiento: SeguimientoDeLaVenta,
  resumen: ResumenDeLaVenta,
  correccion: CorreccionDeLaVenta,
};
const pantalla = (kind: keyof typeof PANTALLAS, id?: string): ResourceRef => ({
  domain: "seguimiento",
  kind,
  ...(id === undefined ? {} : { id }),
});

type Servidor = ReturnType<typeof servidorDeLaVenta>;

/** What the service was asked to write, for a play to read. */
const enPantalla: { servidor?: Servidor } = {};

function useServicio() {
  const servidor = useMemo(() => (enPantalla.servidor = servidorDeLaVenta()), []);
  const operations = useMemo(
    () =>
      restOperations(
        memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle }),
      ),
    [servidor],
  );
  return { operations, metas: metasOfTables(servidor.tables) };
}

function App({
  start,
  estilo = "traditional",
}: {
  start: ResourceRef;
  estilo?: "traditional" | "modern";
}) {
  const { operations, metas } = useServicio();
  const views = useMemo(
    () => [
      ...Object.entries(PANTALLAS).map(([kind, Pantalla]) =>
        screenView({
          domain: "seguimiento",
          kind,
          title: () => "Seguimiento",
          load: async () => Pantalla,
        }),
      ),
      entityView(ventas, { operations, name: "Ventas" }),
      entityView(facturas, { operations, name: "Facturas", record: FichaDeLaFactura }),
      entityView(entregas, { operations, name: "Entregas" }),
    ],
    [operations],
  );
  return (
    <ViewStyleProvider value={estilo}>
      <div className="flex h-dvh min-h-0 flex-col bg-ground">
        <UserWorkspace
          operations={operations}
          views={views}
          entities={[ventas, facturas, entregas]}
          start={start}
          metas={metas}
        />
      </div>
    </ViewStyleProvider>
  );
}

const escritos = () => enPantalla.servidor!.escritos;
const bloque = (canvas: ReturnType<typeof within>, titulo: string) =>
  within(canvas.getByRole("heading", { name: titulo }).closest("section")!);
const escribir = async (campo: HTMLElement, texto: string) => {
  await userEvent.clear(campo);
  await userEvent.type(campo, texto);
};

/** The sale, its invoice and two deliveries: read each by itself, typed into where they are, and one
 *  save for all — each joined delivery too. */
export const UnaSolaPantallaYUnSoloGuardar: Story = {
  render: () => <App start={pantalla("seguimiento", VENTA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "Venta 0042" });
    await expect(await canvas.findByRole("textbox", { name: /^NIT/ })).toHaveValue("1023456");
    await expect(canvas.getByText("Cobrado hasta hoy: Bs 500")).toBeVisible();
    await canvas.findByRole("heading", { name: "Entrega 2" });

    await escribir(canvas.getByRole("textbox", { name: /^Cliente/ }), "Globex SA");
    await escribir(bloque(canvas, "Entrega 2").getByRole("textbox"), "Potosí");
    await userEvent.click(canvas.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() => expect(escritos()).toEqual(["guardar ventas", "guardar entregas"]));
    await waitFor(() =>
      expect(canvas.queryByRole("button", { name: /^Guardar/ })).toBeNull(),
    );
    await expect(canvas.getByRole("textbox", { name: /^Cliente/ })).toHaveValue("Globex SA");
  },
};

/** The workflow of all of them in one place: the invoice gives the call to action, the rest say
 *  whose they are. */
export const ElFlujoDeTodosEnUnLugar: Story = {
  render: () => <App start={pantalla("seguimiento", VENTA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cobrar = await canvas.findByRole("button", { name: "Registrar cobro" });
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: /Marcar entregada/ })).toBeVisible(),
    );
    await userEvent.click(cobrar);
    await waitFor(() => expect(bloque(canvas, "Factura").getByText("Cobrada")).toBeVisible());
    await expect(canvas.getByText("Cobrado hasta hoy: Bs 1200")).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Registrar cobro" })).toBeNull();
  },
};

const FLUJO = /^(Registrar cobro|Avisar al cliente|Marcar entregada)$/;

/** The order of the workflow is the order of the page: a section typed into and saved takes its place
 *  back, before the ones written after it. */
export const ElFlujoConservaSuOrden: Story = {
  render: () => <App start={pantalla("seguimiento", VENTA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const enLaBarra = () =>
      canvas.queryAllByRole("button", { name: FLUJO }).map((boton) => boton.textContent);
    const escrito = ["Registrar cobro", "Avisar al cliente", "Marcar entregada"];
    await waitFor(() => expect(enLaBarra()).toEqual(escrito));
    await escribir(canvas.getByRole("textbox", { name: "Vendedor" }), "Luis Paz");
    await userEvent.click(canvas.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() => expect(escritos()).toEqual(["guardar ventas"]));
    await waitFor(() => expect(enLaBarra()).toEqual(escrito));
  },
};

/** The invoice is refused after the sale was stored: the screen says both, and saving again sends
 *  only what is left. */
export const UnoRechazadoYSeRetoma: Story = {
  render: () => <App start={pantalla("seguimiento", VENTA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nit = await canvas.findByRole("textbox", { name: /^NIT/ });
    await escribir(canvas.getByRole("textbox", { name: /^Cliente/ }), "Globex SA");
    await escribir(nit, "10X");
    await userEvent.click(canvas.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() =>
      expect(
        canvas.getByText(
          "Se guardó: Venta 0042. No se guardó: Factura 118. NIT: El NIT lleva solo números.",
        ),
      ).toBeVisible(),
    );
    await expect(nit).toHaveValue("10X");
    await expect(canvas.getAllByText("El NIT lleva solo números.")[0]).toBeVisible();

    await escribir(nit, "1024");
    await userEvent.click(canvas.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() => expect(escritos()).toEqual(["guardar ventas", "guardar facturas"]));
    await waitFor(() => expect(canvas.queryByText(/No se guardó/)).toBeNull());
  },
};

/** Two that do not exist yet: the invoice waits for the sale's key, and nobody types it. */
export const CrearLaVentaYSuFactura: Story = {
  render: () => <App start={pantalla("seguimiento")} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "Venta nueva" });
    const nit = await canvas.findByRole("textbox", { name: /^NIT/ });
    await userEvent.type(nit, "777");
    await expect(canvas.getByRole("button", { name: /^Guardar/ })).toBeDisabled();
    await expect(canvas.getAllByText(/Falta: Cliente \(Venta\)/)[0]).toBeVisible();
    await userEvent.type(canvas.getByRole("textbox", { name: /^Cliente/ }), "Umbrella");
    await userEvent.click(canvas.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() => expect(escritos()).toEqual(["crear ventas", "crear facturas"]));
    const { rows } = enPantalla.servidor!;
    await expect((rows["facturas"]!.at(-1) as unknown as Factura).venta_id).toBe(
      rows["ventas"]!.at(-1)!.id,
    );
    await canvas.findByRole("heading", { name: "Venta 0044" });
  },
};

/** There is none: the section says so, and no form of a new one is drawn. */
export const UnaVentaSinFactura: Story = {
  render: () => <App start={pantalla("resumen", VENTA_SIN_FACTURA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() =>
      expect(canvas.getByText("Esta venta todavía no tiene factura")).toBeVisible(),
    );
    await expect(canvas.queryByRole("textbox")).toBeNull();
    await expect(canvas.getByText("Initech")).toBeVisible();
  },
};

/** The invoice's section, on the invoice's own screen: the same component, nothing changed. */
export const LaMismaSeccionEnSuFicha: Story = {
  render: () => <App start={facturas.ref("F-118")} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("textbox", { name: /^NIT/ })).toHaveValue("1023456");
    await expect(canvas.getByText("Cobrado hasta hoy: Bs 500")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Registrar cobro" })).toBeVisible();
    await expect(await canvas.findByText("Factura 118 cobra la Venta 0042")).toBeVisible();
    // One record is the owner here: the other is read, and edited apart.
    await expect(bloque(canvas, "Venta").queryByRole("textbox")).toBeNull();
    await expect(
      bloque(canvas, "Venta").getByRole("button", { name: "Editar" }),
    ).toBeVisible();
  },
};

/** All or nothing: refused, neither is stored and nothing typed is lost. */
export const TodoONada: Story = {
  render: () => <App start={pantalla("correccion", VENTA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nit = await canvas.findByRole("textbox", { name: /^NIT/ });
    const cliente = canvas.getByRole("textbox", { name: /^Cliente/ });
    await escribir(cliente, "Globex SA");
    await escribir(nit, "10X");
    await userEvent.click(canvas.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() =>
      expect(canvas.getByText(/No se guardó: Venta 0042, Factura 118\./)).toBeVisible(),
    );
    await expect(escritos()).toEqual([]);
    await expect(cliente).toHaveValue("Globex SA");
    await escribir(nit, "1024");
    await userEvent.click(canvas.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() => expect(escritos()).toEqual(["corregir ventas y facturas"]));
    await waitFor(() =>
      expect(canvas.queryByRole("button", { name: /^Guardar/ })).toBeNull(),
    );
    await expect(cliente).toHaveValue("Globex SA");
  },
};

/** A page of the application's — a portal, no workspace, no `Record` —: the same sections, and its
 *  own save. */
function BarraDelPortal() {
  const aggregates = useAggregatesContext();
  const bar = dirtyOfAggregates(aggregates);
  const refusal = refusalOfAggregates(aggregates);
  return (
    <footer className="flex flex-col gap-2">
      {refusal === null ? null : <Callout tone="bad">{refusal}</Callout>}
      <Button
        role="primary"
        disabled={bar === undefined || bar.blocked !== undefined}
        busy={bar?.saving === true}
        onClick={bar?.onSave}
      >
        Enviar los cambios
      </Button>
    </footer>
  );
}

function PaginaDelPortal() {
  return (
    <AggregatesProvider aggregates={useVentaYFactura(VENTA)}>
      <main className="mx-auto flex max-w-xl flex-col gap-4 p-4">
        <h1>Tu compra</h1>
        <SeccionDeVenta />
        <SeccionDeFactura />
        <BarraDelPortal />
      </main>
    </AggregatesProvider>
  );
}

function Portal() {
  const { operations, metas } = useServicio();
  return (
    <GlobalContext operations={operations} metas={metas}>
      <PaginaDelPortal />
    </GlobalContext>
  );
}

export const EnUnaPaginaPropia: Story = {
  render: () => <Portal />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nit = await canvas.findByRole("textbox", { name: /^NIT/ });
    // No dock here: each section draws its own workflow.
    await expect(
      bloque(canvas, "Factura").getByRole("button", { name: "Registrar cobro" }),
    ).toBeVisible();
    const enviar = canvas.getByRole("button", { name: "Enviar los cambios" });
    await expect(enviar).toBeDisabled();
    await escribir(nit, "4096");
    await escribir(canvas.getByRole("textbox", { name: /^Cliente/ }), "Globex SA");
    await userEvent.click(enviar);
    await waitFor(() => expect(escritos()).toEqual(["guardar ventas", "guardar facturas"]));
    await waitFor(() => expect(enviar).toBeDisabled());
  },
};

/** The modern style: the same tree, its workflow and its save in the floating pill. */
export const EstiloModerno: Story = {
  render: () => <App start={pantalla("seguimiento", VENTA)} estilo="modern" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("button", { name: "Registrar cobro" });
    await escribir(await canvas.findByRole("textbox", { name: "Vence" }), "20 de enero");
    await escribir(canvas.getByRole("textbox", { name: "Vendedor" }), "Luis Paz");
    await expect(await canvas.findByText("Se guarda Venta 0042, Factura 118.")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /^Guardar/ }));
    await waitFor(() => expect(escritos()).toEqual(["guardar ventas", "guardar facturas"]));
  },
};
