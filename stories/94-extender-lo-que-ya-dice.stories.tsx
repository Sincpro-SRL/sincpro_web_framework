import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { ViewProps } from "@sincpro/web-composer";
import { Action, entityView, RecordScreen, SincproApp } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo } from "react";
import { expect, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/94 · Extender lo que el framework ya dice",
  parameters: {
    docs: {
      description: {
        component:
          'El nombre, la línea bajo él y la etiqueta de un registro se **extienden**: la función recibe lo que el framework diría (`standard`) y lo completa, en vez de reescribirlo. `subtitle={(c, tipo) => [tipo, "usuario " + c.id].join(" · ")}`.',
      },
    },
  },
};
export default meta;
type Story = StoryObj;

function FichaQueExtiende(props: ViewProps) {
  return (
    <RecordScreen<Factura>
      entity={facturas}
      {...props}
      // The framework's name (its number), and whose it is.
      title={(f, numero) => `${numero} · ${f.customer.name}`}
    >
      {/* Its own notices, decided on the record: written alone, they ADD to the default screen. */}
      <RecordScreen.Notice
        tone="warn"
        title="Factura por emitir"
        when={(f: Factura) => f.state === "draft"}
      >
        Todavía no tiene valor fiscal.
      </RecordScreen.Notice>
      <RecordScreen.Notice
        tone="bad"
        title="Factura anulada"
        when={(f: Factura) => f.state === "cancelled"}
      >
        No se cobra.
      </RecordScreen.Notice>
    </RecordScreen>
  );
}

function App({ Ficha = FichaQueExtiende }: { Ficha?: (props: ViewProps) => ReactNode }) {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, {
        operations,
        name: "Facturas",
        record: (props) => <Ficha {...props} />,
      }),
    ],
    [operations, Ficha],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref("F-2026-0007")}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const ElNombreSeCompleta: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Its number — what the framework says — and the customer the screen adds.
    await waitFor(() =>
      expect(canvas.getAllByText(/^F-2026-0007 · /).length).toBeGreaterThan(0),
    );
  },
};

export const UnAvisoPropioSinReescribir: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // A draft: its own notice, and the default screen kept — its fields are there.
    await expect(await canvas.findByText("Factura por emitir")).toBeVisible();
    await expect(canvas.queryByText("Factura anulada")).toBeNull();
    await expect(await canvas.findByText("Vence")).toBeVisible();
  },
};

/** A tree written by hand — its own paper — with its actions written at the top. */
function FichaConSuPapel(props: ViewProps) {
  return (
    <RecordScreen<Factura> entity={facturas} {...props}>
      <RecordScreen.Actions>
        <Action id="avisar" label="Avisar al cliente" run={async () => undefined} />
      </RecordScreen.Actions>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Fields title="El cobro" names={["due_date"]} />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

export const SusAccionesArribaDeSuArbol: Story = {
  render: () => <App Ficha={FichaConSuPapel} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The tree written is drawn — its one section —, and the action goes to the rail.
    await expect(await canvas.findByText("El cobro")).toBeVisible();
    await expect(
      await canvas.findByRole("button", { name: "Avisar al cliente" }),
    ).toBeVisible();
    // Once: the mark written at the top draws no second dock.
    await expect(canvas.getAllByRole("button", { name: "Avisar al cliente" })).toHaveLength(
      1,
    );
  },
};
