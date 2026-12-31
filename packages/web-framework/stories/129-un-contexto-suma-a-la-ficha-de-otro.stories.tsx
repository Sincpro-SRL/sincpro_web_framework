import { configureProcess, memoryTransport, restOperations } from "@sincpro/client-framework";
import { memoryReporter } from "@sincpro/client-framework/testing";
import {
  Action,
  type ApplicationModule,
  entityView,
  recordPoint,
  RecordScreen,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { FormSection, Metric } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Truck } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { entregas, FACTURA, tablaDeEntregas } from "./support/logistica";
import { servidorVentas } from "./support/servidor";
import { type Factura, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/129 · Un contexto suma a la ficha de otro",
  parameters: {
    docs: {
      description: {
        component:
          "La factura es de ventas; cómo llega la mercadería lo sabe logística. Logística **suma** a la ficha de la factura (`recordPoint(facturas).add`): un bloque, una acción, un botón con su cuenta y sus cifras. Ventas no importa nada de logística ni abre nada: el lugar es de la entidad. Cada pieza dice al lado de cuál va, y la que se rompe se rompe sola: lo dice en su lugar, se reporta y la ficha sigue.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/* Logistics: it knows invoices. */

function Entregas() {
  const { record } = useScreenRecord(facturas);
  return (
    <FormSection title="Entregas" columns={1}>
      <p>Cómo llega {record.number}</p>
    </FormSection>
  );
}
/** How the invoice stands for logistics, in the record's rail. */
function LoQueFalta() {
  const { record } = useScreenRecord(facturas);
  return <Metric label="Por entregar" value={2} detail={`de ${record.number}`} tone="warn" />;
}
const Seguro = () => (
  <FormSection title="Seguro de la carga" columns={1}>
    <p>Sin seguro</p>
  </FormSection>
);
const programadas: string[] = [];
const Programar = () => (
  <Action<Factura>
    id="programar"
    label="Programar entrega"
    primary
    run={async (factura) => void programadas.push(factura.number)}
  />
);

const logistica: ApplicationModule = {
  name: "logistica",
  entities: [entregas],
  metas: metasOfTables(tablaDeEntregas()),
  views: [],
  additions: [
    recordPoint(facturas).add({
      id: "logistica.entregas",
      Block: Entregas,
      Actions: Programar,
      Metrics: LoQueFalta,
      links: (factura) => [
        {
          icon: Truck,
          label: "Entregas",
          list: entregas,
          title: factura.number,
          where: { field: "factura", operator: "=", value: factura.number },
        },
      ],
    }),
    // Given after, drawn before: it says beside which one it goes.
    recordPoint(facturas).add({
      id: "logistica.seguro",
      before: "logistica.entregas",
      Block: Seguro,
    }),
  ],
};

// A place takes what it declares, checked where it is added.
// @ts-expect-error a record's screen takes no `Column`
recordPoint(facturas).add({ id: "logistica.mal", Column: Seguro });
// @ts-expect-error before one or after one, never both
recordPoint(facturas).add({ id: "logistica.mal", before: "a", after: "b", Block: Seguro });

/* The application: sales with its own screen for an invoice (or the framework's), and whoever adds. */

function Aplicacion({
  ficha,
  otros = [logistica],
  nueva = false,
}: {
  ficha?: () => ReactNode;
  otros?: readonly ApplicationModule[];
  nueva?: boolean;
}) {
  const { operations, ventas } = useMemo(() => {
    const { tables, handle } = servidorVentas();
    const operations = restOperations(
      memoryTransport({ ...tables, ...tablaDeEntregas() }, { latency: 20, handle }),
    );
    const ventas: ApplicationModule = {
      name: "ventas",
      entities: [facturas],
      metas: metasOfTables(tables),
      views: [entityView(facturas, { operations, name: "Facturas", record: ficha })],
    };
    return { operations, ventas };
  }, [ficha]);
  return (
    <UserWorkspace
      operations={operations}
      modules={[ventas, ...otros]}
      start={nueva ? facturas.newRef() : facturas.ref(FACTURA)}
    />
  );
}

const antes = (one: Element, other: Element) =>
  (one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

export const LoSumadoSeDibujaSolo: Story = {
  name: "Lo sumado se dibuja solo",
  render: () => <Aplicacion />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The invoice's screen is the framework's: nobody wrote it.
    const entregas = await canvas.findByText(`Cómo llega ${FACTURA}`);
    await expect(antes(canvas.getByText("Sin seguro"), entregas)).toBe(true);
    // Counted by the screen, as its own links are.
    const link = await canvas.findByRole("button", { name: /Entregas/ });
    await waitFor(() => expect(link).toHaveTextContent("2"));
    // Its figure is under the links, before the form.
    const figure = canvas.getByText("Por entregar");
    await expect(antes(link, figure)).toBe(true);
    await expect(antes(figure, entregas)).toBe(true);

    programadas.length = 0;
    await userEvent.click(await canvas.findByRole("button", { name: /Programar entrega/ }));
    await waitFor(() => expect(programadas).toEqual([FACTURA]));
  },
};

/** The sales' own screen, by parts: it says where what others know goes. */
const FichaPropia = () => (
  <RecordScreen entity={facturas}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Added />
      <RecordScreen.Fields names={["notes"]} />
    </RecordScreen.Paper>
  </RecordScreen>
);

export const UnaFichaPropiaDiceDonde: Story = {
  name: "Una ficha propia dice dónde",
  render: () => <Aplicacion ficha={FichaPropia} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const block = await canvas.findByText(`Cómo llega ${FACTURA}`);
    await expect(antes(block, canvas.getByRole("textbox", { name: "Nota" }))).toBe(true);
  },
};

const FichaConSuPaso = () => (
  <RecordScreen entity={facturas}>
    <RecordScreen.Actions>
      <Action<Factura>
        id="confirmar"
        label="Confirmar"
        primary
        when={(factura) => factura.state === "draft"}
        command={facturas.operations.commands.confirmar}
      />
    </RecordScreen.Actions>
  </RecordScreen>
);

export const ElPasoDeLaFichaVaPrimero: Story = {
  name: "El paso de la ficha va primero",
  render: () => <Aplicacion ficha={FichaConSuPaso} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Both say they are the one to press: the screen's own is, while it has one.
    const confirmar = await canvas.findByRole("button", { name: "Confirmar" });
    const programar = () => canvas.getByRole("button", { name: /Programar entrega/ });
    const llamada = confirmar.className;
    await expect(programar().className).not.toBe(llamada);
    await userEvent.click(confirmar);
    await waitFor(() =>
      expect(canvas.queryByRole("button", { name: "Confirmar" })).toBeNull(),
    );
    await expect(programar().className).toBe(llamada);
  },
};

/** The sales' figures, written alone: the framework's screen stays, and logistics' go after. */
const FichaConSusCifras = () => (
  <RecordScreen entity={facturas}>
    <RecordScreen.Metrics label="Estado de cuenta">
      <Metric label="Por cobrar" value="Bs 1.200,00" detail="vence en 5 días" tone="bad" />
    </RecordScreen.Metrics>
  </RecordScreen>
);

export const LasCifrasDeLaFicha: Story = {
  name: "Las cifras de la ficha, y las de otro contexto",
  render: () => <Aplicacion ficha={FichaConSusCifras} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const account = await canvas.findByRole("group", { name: "Estado de cuenta" });
    await expect(account).toHaveTextContent(/Por cobrar.*Por entregar/);
    await expect(canvas.getByRole("textbox", { name: "Nota" })).toBeVisible();
  },
};

const FichaSinLugar = () => (
  <RecordScreen entity={facturas}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Fields names={["notes"]} />
    </RecordScreen.Paper>
  </RecordScreen>
);

export const UnaFichaSinLugarLoAvisa: Story = {
  name: "Una ficha que no dice dónde lo avisa",
  render: () => <Aplicacion ficha={FichaSinLugar} />,
  beforeEach: () => {
    const warn = spyOn(console, "warn").mockImplementation(() => undefined);
    return () => warn.mockRestore();
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("textbox", { name: "Nota" });
    await expect(canvas.queryByText("Sin seguro")).toBeNull();
    // Its action and its link have their place whatever the paper says.
    await canvas.findByRole("button", { name: /Programar entrega/ });
    await waitFor(() =>
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining("logistica.seguro, logistica.entregas"),
      ),
    );
  },
};

let seRompe = true;
const reporter = memoryReporter();
function Mapa(): ReactNode {
  if (seRompe) throw new Error("the map could not be read");
  return <p>El mapa de la entrega</p>;
}
const conUnaRota: ApplicationModule = {
  ...logistica,
  additions: [
    ...(logistica.additions ?? []),
    recordPoint(facturas).add({ id: "logistica.mapa", Block: Mapa }),
    recordPoint(facturas).add({
      id: "logistica.rutas",
      links: () => {
        throw new Error("the routes could not be read");
      },
    }),
    // An action with a name already taken: only it is left out.
    recordPoint(facturas).add({ id: "logistica.repetida", Actions: Programar }),
  ],
};

export const UnaPiezaRotaSeRompeSola: Story = {
  name: "Una pieza rota se rompe sola",
  render: () => <Aplicacion otros={[conUnaRota]} />,
  beforeEach: () => {
    seRompe = true;
    configureProcess({ reporter });
    return () => configureProcess();
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const alert = await canvas.findByRole("alert");
    await expect(alert).toHaveTextContent("No se pudo mostrar esta parte");
    await expect(alert).toHaveTextContent("logistica.mapa");
    await expect(reporter.reports.map((one) => one.about.useCase).sort()).toEqual([
      "piece logistica.mapa",
      "piece logistica.repetida",
      "piece logistica.rutas",
    ]);
    // The others are there, and the invoice is still written in.
    await expect(canvas.getByText(`Cómo llega ${FACTURA}`)).toBeVisible();
    await expect(canvas.getByRole("button", { name: /Programar entrega/ })).toBeVisible();
    await expect(canvas.getByRole("button", { name: /Entregas/ })).toBeVisible();
    const nota = canvas.getByRole("textbox", { name: "Nota" });
    await userEvent.type(nota, "con cuidado");

    seRompe = false;
    await userEvent.click(canvas.getByRole("button", { name: "Reintentar" }));
    await expect(await canvas.findByText("El mapa de la entrega")).toBeVisible();
    await expect(nota).toHaveDisplayValue("con cuidado");
  },
};

export const NadaSobreUnaQueNoExiste: Story = {
  name: "Nada sobre una que todavía no existe",
  render: () => <Aplicacion nueva />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("textbox", { name: "Nota" });
    await expect(canvas.queryByText("Sin seguro")).toBeNull();
    await expect(canvas.queryByRole("button", { name: /Programar entrega/ })).toBeNull();
  },
};
