import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  entityView,
  RecordScreen,
  RelatedRecord,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { DataField, FormSection } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/95 · La vista, sin pasarla de mano en mano",
  parameters: {
    docs: {
      description: {
        component:
          "Una ficha dentro de una vista no recibe `api` ni `resource`: `<RecordScreen entity={facturas}>` los lee de la vista en que se dibuja (`useView()` de web-composer), y un bloque de adentro abre su relación con `<RelatedRecord entity={clientes} value={…} />`, sin que nadie se la pase. Dados a mano, mandan los dados.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** A block three layers down: it opens the customer without receiving the workspace. */
function ElCliente() {
  const { record } = useScreenRecord(facturas);
  return (
    <div data-testid="el-cliente">
      <FormSection title="Cliente">
        <DataField
          label="Cliente"
          value={<RelatedRecord entity={clientes} value={record.customer_id} />}
        />
      </FormSection>
    </div>
  );
}

/** The screen takes no props: the view it is drawn in says which record and where. */
function Ficha() {
  return (
    <RecordScreen<Factura> entity={facturas}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <ElCliente />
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
      entityView(facturas, { operations, name: "Facturas", record: () => <Ficha /> }),
      entityView(clientes, { operations, name: "Clientes" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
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

export const UnaFichaSinProps: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The record the view was opened with, read without being handed down.
    await waitFor(() => expect(canvas.getAllByText(/F-2026-0007/).length).toBeGreaterThan(0));
    // Its customer, read by its key and named; a press opens it in the workspace — the API the
    // block never received.
    const bloque = await canvas.findByTestId("el-cliente");
    const enlace = await within(bloque).findByRole("link");
    await waitFor(() => expect(enlace.textContent).not.toMatch(/^C-/));
    await userEvent.click(enlace);
    await expect(await canvas.findByRole("dialog")).toBeVisible();
  },
};
