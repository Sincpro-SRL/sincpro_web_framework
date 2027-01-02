import { memoryTransport, restOperations, type Transport } from "@sincpro/client-framework";
import type { Criteria } from "@sincpro/criteria";
import {
  Action,
  ChoiceTag,
  entityView,
  ListScreen,
  NextStageTag,
  RecordScreen,
  UserWorkspace,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowRight, Ban } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import {
  ETAPAS,
  type Importacion,
  importaciones,
  importacionMeta,
  servidorDeImportaciones,
} from "./support/importaciones";

const meta: Meta = {
  title: "Casos de uso/116 · Cuántos hay en cada etapa",
  parameters: {
    docs: {
      description: {
        component:
          'Diez importaciones en camino: pedido, factura, packing list, embarque, aduana, recibida. **¿Cuántas hay en cada etapa, qué le falta a cada una y qué hago con esta?**\n\n- **En la lista**, `EntityList.Stages` (dentro de `Metrics`) dibuja una cifra por etapa, en orden y con las vacías también. El servidor las cuenta **en una sola pregunta** sobre la búsqueda de la lista; tocar una acota la lista a esa etapa. Con `sums` dice también cuánto suman.\n- **En cada fila o tarjeta**, `NextStageTag` dice qué le falta para seguir, o que está lista.\n- **En el registro**, `RecordScreen.Stages` agrega la barra de etapas y, arriba del papel, lo que pide la siguiente **con su control**: el número se escribe y el PDF se sube ahí mismo. En una ficha escrita por partes se pone igual, arriba: la barra va al rail.\n\nNadie escribe una lista de etapas ni de requisitos en la pantalla: las etapas son los valores del estado y los requisitos, los `required_when` que el modelo publica. Lo único que dice la aplicación es por dónde se sale (`presented(entity, { exits: ["cancelled"] })`): «Anulada» no es una etapa. Una etapa que el servidor agregue mañana aparece sola. Avanzar es un Command de la aplicación, y la regla la tiene el servidor.',
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** Where it is and what holds it there: the stage's cell says both. */
function Etapa({ row }: { row: Importacion }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <ChoiceTag of={importaciones} field="state" value={row.state} />
      <NextStageTag of={importaciones} record={row} />
    </span>
  );
}

/** The list: how many wait in each stage over the rows, and the same set as a board. */
function Importaciones() {
  return (
    <ListScreen entity={importaciones} views={["table", "rows", "board"]}>
      <ListScreen.Metrics>
        <ListScreen.Stages />
      </ListScreen.Metrics>
      <ListScreen.Column name="state" cell={Etapa} />
    </ListScreen>
  );
}

/** The same figures with what they add up to: how many, and how much. */
function ImportacionesConSuValor() {
  return (
    <ListScreen entity={importaciones}>
      <ListScreen.Metrics>
        <ListScreen.Stages measures={["value"]} />
      </ListScreen.Metrics>
    </ListScreen>
  );
}

/** The record: its way, what the next stage asks, and the application's Command that moves it. */
function UnaImportacion() {
  return (
    <RecordScreen entity={importaciones}>
      <RecordScreen.Stages />
      <RecordScreen.Actions>
        <Action<Importacion>
          id="avanzar"
          label="Pasar a la siguiente"
          icon={ArrowRight}
          primary
          command={importaciones.record.commands.avanzar}
          when={{ field: "state", operator: "not in", value: ["received", "cancelled"] }}
        />
        <Action<Importacion>
          id="anular"
          label="Anular"
          icon={Ban}
          command={importaciones.record.commands.anular}
          when={{ field: "state", operator: "not in", value: ["received", "cancelled"] }}
        />
      </RecordScreen.Actions>
    </RecordScreen>
  );
}

/** Its actions, for the screens written by parts below. */
const PASAR = (
  <RecordScreen.Actions>
    <Action<Importacion>
      id="avanzar"
      label="Pasar a la siguiente"
      icon={ArrowRight}
      primary
      command={importaciones.record.commands.avanzar}
    />
  </RecordScreen.Actions>
);

/** The application lays out its paper: the bar is written beside the regions, as the actions. */
function FichaPorPartes() {
  return (
    <RecordScreen entity={importaciones}>
      {PASAR}
      <RecordScreen.Stages />
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Fields title="La compra" />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

/** Both regions are the framework's: as `Stages` alone, with no activity. */
function FichaSinActividad() {
  return (
    <RecordScreen entity={importaciones}>
      {PASAR}
      <RecordScreen.Stages />
      <RecordScreen.Rail />
      <RecordScreen.Paper />
    </RecordScreen>
  );
}

/** The rail is the application's, and does not say where the bar goes. */
function FichaConSuRail() {
  return (
    <RecordScreen entity={importaciones}>
      {PASAR}
      <RecordScreen.Stages />
      <RecordScreen.Rail>
        <RecordScreen.Actions />
      </RecordScreen.Rail>
      <RecordScreen.Paper />
    </RecordScreen>
  );
}

/** No rail at all: the bar brings the one it is drawn in. */
function FichaSinRail() {
  return (
    <RecordScreen entity={importaciones}>
      <RecordScreen.Stages />
      <RecordScreen.Paper />
    </RecordScreen>
  );
}

/** The way written alone, with no `Metrics` around it: it adds itself to the list. */
function ImportacionesConSuCamino() {
  return (
    <ListScreen entity={importaciones} pageSize={50}>
      <ListScreen.Stages />
    </ListScreen>
  );
}

/** What the service was asked, to say how many questions a screen cost. */
let preguntas: Criteria[] = [];

function App({
  abre,
  sinAgrupar = false,
  retirados = 0,
  lista = Importaciones,
  ficha = UnaImportacion,
}: {
  abre?: string;
  sinAgrupar?: boolean;
  /** Old records, each in a state the model no longer names: the groups come by value, and
   *  these come first. */
  retirados?: number;
  lista?: () => ReactNode;
  ficha?: () => ReactNode;
}) {
  const { transport, uploads } = useMemo(() => {
    const servidor = servidorDeImportaciones();
    const rows = servidor.tables["/importaciones"]!.rows as unknown as Importacion[];
    const viejas = Array.from({ length: retirados }, (_, i) => ({
      ...rows[0]!,
      id: `vieja-${i}`,
      state: `aprobada-${i}` as Importacion["state"],
    }));
    rows.unshift(...viejas);
    preguntas = [];
    const memoria = memoryTransport(servidor.tables, {
      latency: 20,
      handle: servidor.handle,
      upload: servidor.upload,
      observe: (_route, criteria) => void preguntas.push(criteria),
    });
    const lee: Transport["read"] = (route, ...rest) =>
      sinAgrupar && route.includes("group_by")
        ? Promise.reject(new Error("no agrupa por la etapa"))
        : memoria.read!(route, ...rest);
    return { uploads: servidor.uploads, transport: { ...memoria, read: lee } };
  }, [sinAgrupar, retirados]);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(importaciones, {
        operations,
        name: "Importaciones",
        list: lista,
        record: ficha,
      }),
    ],
    [operations, lista, ficha],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        uploads={uploads}
        views={views}
        entities={[importaciones]}
        start={abre === undefined ? importaciones.ref() : importaciones.ref(abre)}
        metas={{ [importaciones.key]: importacionMeta }}
      />
    </div>
  );
}

/** The figures of the way as a person reads them: «Pedido 2». */
const cifras = (root: HTMLElement) =>
  within(within(root).getByRole("group", { name: "Etapa" }))
    .getAllByRole("button")
    .map((one) => {
      const [count, label] = [...one.querySelectorAll("span")].map(
        (span) => span.textContent,
      );
      return `${label} ${count}`;
    });
const filas = (root: HTMLElement) => [...root.querySelectorAll("tbody tr")];

export const EnLaLista: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // In the model's order, the empty stage too, and «Anulada» nowhere: it is not on the way.
    await waitFor(() =>
      expect(cifras(canvasElement)).toEqual([
        "Pedido 2",
        "Factura 4",
        "Packing list 2",
        "Embarque 0",
        "Aduana 1",
        "Recibida 1",
      ]),
    );
    expect(cifras(canvasElement)).toHaveLength(ETAPAS.length);
    // One question for the six of them, whatever their number.
    expect(preguntas.filter((one) => one.grouping !== undefined)).toHaveLength(1);

    // Pressed, the list is that stage; the others still say how many wait there.
    await userEvent.click(canvas.getByRole("button", { name: /Factura/ }));
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(4));
    expect(cifras(canvasElement)[0]).toBe("Pedido 2");
    expect(canvas.getByRole("button", { name: /Factura/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    // And pressed again, all of them: the cancelled one too, which is a record like any other.
    await userEvent.click(canvas.getByRole("button", { name: /Factura/ }));
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(11));
  },
};

/** Escrita sola se suma a la lista: la barra, la tabla y el paginado siguen ahí. */
export const EscritaSola: Story = {
  render: () => <App lista={ImportacionesConSuCamino} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(cifras(canvasElement)[0]).toBe("Pedido 2"));
    await expect(await canvas.findByRole("combobox", { name: /Buscar/ })).toBeVisible();
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(11));
  },
};

export const LasCifrasSiguenALaBusqueda: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(cifras(canvasElement)[0]).toBe("Pedido 2"));
    await userEvent.type(canvas.getByRole("combobox", { name: "Buscar" }), "Nordic{Enter}");
    // The supplier's own: the server counted the search, not the rows on screen.
    await waitFor(() =>
      expect(cifras(canvasElement)).toEqual([
        "Pedido 0",
        "Factura 1",
        "Packing list 1",
        "Embarque 0",
        "Aduana 0",
        "Recibida 0",
      ]),
    );
  },
};

export const CuantoSuman: Story = {
  render: () => <App lista={ImportacionesConSuValor} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const factura = await canvas.findByRole("button", { name: /Factura/ });
    // The four of them, added up by the server in the question that counts them.
    await waitFor(() => expect(factura).toHaveTextContent(/134.?900/));
    await expect(preguntas.filter((one) => one.grouping !== undefined)).toHaveLength(1);
    // A stage with nobody adds nothing up: its zero says it.
    await expect(canvas.getByRole("button", { name: /Embarque/ })).toHaveTextContent(
      /^0Embarque$/,
    );
  },
};

/** Quedan registros viejos en estados que el modelo ya no nombra. Cada uno es un grupo más en la
 *  respuesta: no le quitan su cifra a ninguna etapa. */
export const EstadosQueYaNoExisten: Story = {
  render: () => <App retirados={12} />,
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(cifras(canvasElement)).toEqual([
        "Pedido 2",
        "Factura 4",
        "Packing list 2",
        "Embarque 0",
        "Aduana 1",
        "Recibida 1",
      ]),
    );
  },
};

/** Y si son tantos que la respuesta no los trae todos, no falta ninguna etapa: los grupos de un estado
 *  vienen en el orden del modelo, y los valores que ya no nombra, después. De una sin nadie no se
 *  sabe si quedó afuera: dice que no se contó, porque un 0 diría que no hay. */
export const LaRespuestaNoLosTrajoTodos: Story = {
  render: () => <App retirados={40} />,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(preguntas.some((one) => one.grouping)).toBe(true));
    await waitFor(() =>
      expect(cifras(canvasElement)).toEqual([
        "Pedido 2",
        "Factura 4",
        "Packing list 2",
        "Embarque —",
        "Aduana 1",
        "Recibida 1",
      ]),
    );
  },
};

export const SinContarNoEsCero: Story = {
  render: () => <App sinAgrupar />,
  play: async ({ canvasElement }) => {
    // The server does not count them: a dash, never a zero nobody counted — and the list is there.
    await waitFor(() => expect(filas(canvasElement)).toHaveLength(11));
    await waitFor(() => expect(cifras(canvasElement)[0]).toBe("Pedido —"));
  },
};

export const QueLeFaltaACadaUna: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(cifras(canvasElement)[1]).toBe("Factura 4"));
    await userEvent.click(canvas.getByLabelText("Tablero"));
    await userEvent.click(canvas.getByRole("button", { name: /Factura/ }));
    // Four with their invoice: three wait for a packing list, one only for somebody to move it.
    await waitFor(() =>
      expect(canvas.getAllByText("Falta: Bultos, Packing list en PDF")).toHaveLength(3),
    );
    await expect(canvas.getByText("Listo para «Packing list»")).toBeVisible();
  },
};

const entrada = (root: HTMLElement) =>
  root.querySelector<HTMLInputElement>('input[type="file"]')!;

export const EnElRegistro: Story = {
  render: () => <App abre="imp-1" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "IMP-001" });
    // Where it is, and what the next stage asks — not what a later one will.
    await expect(await canvas.findByText("Antes de «Factura»")).toBeVisible();
    await expect(canvas.getByText("0 de 2")).toBeVisible();
    // Nothing is on its way yet, so there is nothing to cancel.
    await expect(canvas.queryByRole("button", { name: "Cancelar" })).toBeNull();
    // What the later ones will ask waits folded, by their name: it does not crowd this step.
    const despues = canvas.getByRole("button", { name: /Más adelante/ });
    await expect(despues).toHaveAttribute("aria-expanded", "false");
    await expect(despues).toHaveTextContent("Packing list · Embarque · Aduana");
    // The server keeps the rule: moved too soon, it refuses and says why.
    await userEvent.click(canvas.getByRole("button", { name: "Pasar a la siguiente" }));
    await expect(
      await within(document.body).findByText(/todavía no puede pasar/),
    ).toBeInTheDocument();
  },
};

export const SubirElPapelYAvanzar: Story = {
  render: () => <App abre="imp-1" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("0 de 2");
    // Both asked for right there: typed, and uploaded.
    await userEvent.type(canvas.getByRole("textbox", { name: /N.º de factura/ }), "CI-3001");
    await expect(await canvas.findByText("1 de 2")).toBeVisible();
    await userEvent.upload(
      entrada(canvasElement),
      new File(["%PDF-1.7"], "factura-3001.pdf", { type: "application/pdf" }),
    );
    await expect(await canvas.findByText("Está todo")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    // Saved, it is the record's: it may be changed, no longer taken back.
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Quitar" })).toBeNull());
    // Moved, and the block asks for what comes next.
    await userEvent.click(
      await canvas.findByRole("button", { name: "Pasar a la siguiente" }),
    );
    await expect(await canvas.findByText("Antes de «Packing list»")).toBeVisible();
    await expect(canvas.queryByText("Antes de «Factura»")).toBeNull();
  },
};

/** The same screens at 390 px: how the browser tells a phone. */
const TELEFONO = {
  parameters: {
    viewport: {
      options: {
        telefono: { name: "Teléfono", styles: { width: "390px", height: "844px" } },
      },
    },
  },
  globals: { viewport: { value: "telefono", isRotated: false } },
};

export const LaListaEnUnTelefono: Story = {
  ...TELEFONO,
  render: () => <App />,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(cifras(canvasElement)[1]).toBe("Factura 4"));
    await expect(window.innerWidth).toBe(390);
    // Three and three, whole: no stage is left past the edge.
    const etapas = within(
      within(canvasElement).getByRole("group", { name: "Etapa" }),
    ).getAllByRole("button");
    const filasDe = new Set(etapas.map((one) => Math.round(one.getBoundingClientRect().top)));
    await expect(filasDe.size).toBe(2);
    for (const etapa of etapas)
      await expect(etapa.getBoundingClientRect().right).toBeLessThanOrEqual(390);
  },
};

export const ElRegistroEnUnTelefono: Story = {
  ...TELEFONO,
  render: () => <App abre="imp-3" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "IMP-003" });
    // Where it is and how far, beside the actions and never over them.
    const estado = await canvas.findByRole("list", { name: "Estado" });
    await expect(within(estado).getByText("2/6")).toBeVisible();
    const anular = canvas.getByRole("button", { name: "Anular" }).getBoundingClientRect();
    const barra = estado.getBoundingClientRect();
    await expect(barra.left >= anular.right || barra.top >= anular.bottom).toBe(true);
    await expect(barra.right).toBeLessThanOrEqual(390);
  },
};

export const FueraDelCamino: Story = {
  render: () => <App abre="imp-11" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "IMP-011" });
    // A cancelled one is on no stage: its tag says so, and nothing asks it for papers.
    await expect(await canvas.findByText("Anulada")).toBeVisible();
    await expect(canvas.queryByText(/Antes de «/)).toBeNull();
    await expect(canvas.queryByText("Embarque")).toBeNull();
  },
};

/** How many bars are drawn: «Aduana» is a stage none of these records is in, so only the bar
 *  says it alone. */
const barras = (root: HTMLElement) => within(root).queryAllByText("Aduana").length;

/** A screen written by parts says where its regions go; the bar still goes in the rail. Its
 *  paper does not draw what the next stage asks, so its form keeps those fields. */
export const EscritaPorPartes: Story = {
  render: () => <App abre="imp-1" ficha={FichaPorPartes} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "La compra" });
    await expect(barras(canvasElement)).toBe(1);
    await expect(canvas.getByRole("button", { name: "Pasar a la siguiente" })).toBeVisible();
    await expect(canvas.queryByText("Antes de «Factura»")).toBeNull();
    await expect(canvas.getAllByLabelText("N.º de factura")).toHaveLength(1);
  },
};

/** The regions written empty are the framework's: the bar, and what the next stage asks — once,
 *  not in the form too. */
export const ConLasRegionesDelFramework: Story = {
  render: () => <App abre="imp-1" ficha={FichaSinActividad} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Antes de «Factura»")).toBeVisible();
    await expect(barras(canvasElement)).toBe(1);
    await expect(canvas.getByRole("button", { name: "Pasar a la siguiente" })).toBeVisible();
    await expect(canvas.getAllByLabelText("N.º de factura")).toHaveLength(1);
  },
};

/** A rail of the application's own gets the bar too, beside what it wrote. */
export const ConSuPropioRail: Story = {
  render: () => <App abre="imp-1" ficha={FichaConSuRail} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "IMP-001" });
    await expect(barras(canvasElement)).toBe(1);
    await expect(canvas.getByRole("button", { name: "Pasar a la siguiente" })).toBeVisible();
  },
};

/** With no rail written, the bar brings its own: what is written is on screen. */
export const SinRail: Story = {
  render: () => <App abre="imp-1" ficha={FichaSinRail} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "IMP-001" });
    await expect(barras(canvasElement)).toBe(1);
  },
};
