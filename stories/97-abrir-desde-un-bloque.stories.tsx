import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  entityView,
  RecordScreen,
  useCount,
  useOpen,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { SmartButton } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText } from "lucide-react";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { type Cliente, clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/97 · Abrir desde un bloque",
  parameters: {
    docs: {
      description: {
        component:
          "Un bloque de adentro —una cifra del panel, «las facturas de este cliente»— abre un lugar del espacio de trabajo con **`useOpen()`**: lo toma de la vista en que se dibuja, sin que su pantalla le pase `api` por cada capa. Los componentes de una aplicación no importan composer (`sincpro-client check`); el framework les da su `open`. Fuera de una vista el bloque se dibuja igual, y abrir desde él dice dónde debe estar.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** Three layers down: it counts the customer's invoices and opens them, under that cut. */
function SusFacturas() {
  const { record } = useScreenRecord(clientes);
  const open = useOpen();
  const suyas = useMemo(
    () => ({ field: "customer_id", operator: "=", value: record.id }) as const,
    [record.id],
  );
  const cuantas = useCount(facturas.collection, { selection: suyas });
  return (
    <SmartButton
      icon={FileText}
      label="Facturas"
      count={cuantas?.value}
      onClick={() => open(facturas.listRef(suyas, (record as Cliente).name))}
    />
  );
}

/** The customer's screen: no props, and nothing handed to the block. */
function FichaDeCliente() {
  return (
    <RecordScreen entity={clientes}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <SusFacturas />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

function App() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(clientes, { operations, name: "Clientes", record: FichaDeCliente }),
      entityView(facturas, { operations, name: "Facturas" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[clientes, facturas]}
        start={clientes.ref("C-001")}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const UnaCifraQueAbreSuLista: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const boton = await canvas.findByRole("button", { name: /Facturas/ });
    // Counted by the server before it is pressed.
    await waitFor(() => expect(boton.textContent).toMatch(/\d/));
    await userEvent.click(boton);
    // The invoices' list opens in the workspace, under the customer's cut.
    await waitFor(() =>
      expect(canvasElement.querySelector("tbody .sc-link-name")).not.toBeNull(),
    );
  },
};
