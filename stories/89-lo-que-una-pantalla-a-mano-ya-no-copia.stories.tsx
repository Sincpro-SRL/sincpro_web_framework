import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { ViewProps } from "@sincpro/web-composer";
import {
  entityView,
  RecordField,
  RecordScreen,
  SincproApp,
  useRecordNotices,
  useRecordScreen,
} from "@sincpro/web-framework";
import { Record } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentType, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/89 · Lo que una pantalla a mano ya no copia",
  parameters: {
    docs: {
      description: {
        component:
          "Una pantalla que escribe el árbol de web-ui entero (`useRecordScreen` + `Record`) recibe los **avisos del registro** del framework con `useRecordNotices` — los mismos que dibuja `RecordScreen.Notices`, en el lugar que web-ui les da —, sin copiarlos. Y `RecordScreen.Actions visible` dice **cuántas acciones quedan a la vista** en la barra: las demás esperan en «Más».",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** A draft invoice (i = 6: draft, cash). */
const BORRADOR = "F-2026-0007";

function App({
  ficha,
  borrador = false,
}: {
  ficha: ComponentType<ViewProps>;
  borrador?: boolean;
}) {
  const servidor = useMemo(() => {
    const s = servidorVentas();
    if (borrador) s.keepDraft(BORRADOR, { notes: "Llamar al cliente" });
    return s;
  }, [borrador]);
  const transport = useMemo(
    () =>
      memoryTransport(servidor.tables, {
        latency: 20,
        handle: servidor.handle,
        draft: servidor.draft,
      }),
    [servidor],
  );
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [entityView(facturas, { operations, name: "Facturas", record: ficha })],
    [operations, ficha],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref(BORRADOR)}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

/** The whole tree written by hand; the notices are the framework's. */
function FacturaAMano(props: ViewProps) {
  const pantalla = useRecordScreen(facturas, props);
  const avisos = useRecordNotices(pantalla.reading);
  if (pantalla.reading.status !== "ready") return null;
  return (
    <Record {...pantalla.record}>
      {avisos}
      <Record.Paper>
        <RecordField record={pantalla.reading} name="notes" />
      </Record.Paper>
    </Record>
  );
}

export const LosAvisosEnUnaPantallaAMano: Story = {
  render: () => <App ficha={FacturaAMano} borrador />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByDisplayValue("Llamar al cliente")).toBeVisible();
    // The draft that came back: one notice in the rail's indicator, as `RecordScreen` draws it.
    const indicador = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>("[data-record-notices]");
      expect(found).not.toBeNull();
      return found!;
    });
    await expect(indicador).toHaveTextContent("1 aviso");
  },
};

/** Three actions of its own: one in sight, the rest in «Más». (With nothing typed: unsaved work
 *  shows «Guardar / Descartar» in place of the actions.) */
function FacturaConUnaALaVista(props: ViewProps) {
  return (
    <RecordScreen
      entity={facturas}
      {...props}
      actions={() => [
        { id: "a", label: "Avisar", onSelect: () => undefined },
        { id: "b", label: "Duplicar", onSelect: () => undefined },
        { id: "c", label: "Imprimir", onSelect: () => undefined },
      ]}
    >
      <RecordScreen.Rail>
        <RecordScreen.Actions visible={1} />
      </RecordScreen.Rail>
      <RecordScreen.Paper />
    </RecordScreen>
  );
}

export const CuantasAccionesALaVista: Story = {
  render: () => <App ficha={FacturaConUnaALaVista} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByRole("button", { name: "Avisar" })).toBeVisible();
    // Only one in sight: «Imprimir» waits in «Más».
    await expect(canvas.queryByRole("button", { name: "Imprimir" })).toBeNull();
    await userEvent.click(await canvas.findByRole("button", { name: /Más/ }));
    await waitFor(() =>
      expect(within(document.body).getByRole("menuitem", { name: "Imprimir" })).toBeVisible(),
    );
  },
};
