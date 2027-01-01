import { memoryTransport, type ResourceRef, restOperations } from "@sincpro/client-framework";
import {
  Action,
  EntityList,
  entityView,
  type OpenedEntity,
  RecordScreen,
  useCollection,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { FormSection, ViewStyleProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { CheckCheck, Undo2 } from "lucide-react";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import {
  COBRO,
  type Cobro,
  cobros,
  type Mensualidad,
  mensualidades,
  OCTUBRE,
  servidorCobros,
} from "./support/cobros";
import { metasOfTables } from "./support/entidad";

const meta: Meta = {
  title: "Casos de uso/105 · Un registro con sus varios",
  parameters: {
    docs: {
      description: {
        component:
          "Un pago cubre N cuotas. La misma plantilla se abre por el pago o por una de sus cuotas y muestra lo mismo: el pago (`RecordScreen.Aggregate`) y, dentro de él, la lista de sus cuotas con las acciones de cada una. Aprobar el pago o quitarle una cuota cambia los dos agregados: la ficha, el total y la lista se releen.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The dues of the payment around it, wherever that payment is drawn. */
function CuotasDelPago() {
  const { record: cobro } = useScreenRecord(cobros);
  const criteria = useMemo(
    () => ({ selection: { field: "cobro_id", operator: "=", value: cobro.id } }) as const,
    [cobro.id],
  );
  const collection = useCollection(mensualidades.collection, { criteria });
  return (
    <FormSection title="Cuotas que cubre" columns={1}>
      <EntityList
        entity={mensualidades}
        collection={collection}
        embedded
        search={false}
        columns={["mes", "estado", "monto"]}
      >
        <EntityList.RowActions>
          <Action
            id="quitar"
            label="Quitar del pago"
            icon={Undo2}
            when={(cuota: Mensualidad) => cuota.estado === "EN_REVISION"}
            command={mensualidades.record.commands.quitar}
          />
        </EntityList.RowActions>
      </EntityList>
    </FormSection>
  );
}

function FichaDeCobranza({ entity }: { entity: OpenedEntity }) {
  return (
    <RecordScreen entity={entity}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Aggregate
          entity={cobros}
          title="Pago"
          id={(cuota: Mensualidad) => cuota.cobro_id}
          absent={<p>Esta cuota todavía no tiene un pago.</p>}
        >
          <RecordScreen.Actions>
            <Action
              id="aprobar"
              label="Aprobar"
              icon={CheckCheck}
              primary
              when={(cobro: Cobro) => cobro.estado === "EN_REVISION"}
              command={cobros.record.commands.aprobar}
            />
          </RecordScreen.Actions>
          <RecordScreen.Fields names={["detalle", "total"]} />
          <CuotasDelPago />
        </RecordScreen.Aggregate>
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

const FichaDelPago = () => <FichaDeCobranza entity={cobros} />;
const FichaDeLaCuota = () => <FichaDeCobranza entity={mensualidades} />;

function App({
  start,
  estilo = "traditional",
}: {
  start: ResourceRef;
  estilo?: "traditional" | "modern";
}) {
  const servidor = useMemo(() => servidorCobros(), []);
  const transport = useMemo(
    () => memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle }),
    [servidor],
  );
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(cobros, { operations, name: "Pagos", record: FichaDelPago }),
      entityView(mensualidades, { operations, name: "Cuotas", record: FichaDeLaCuota }),
    ],
    [operations],
  );
  return (
    <ViewStyleProvider value={estilo}>
      <div className="flex h-dvh min-h-0 flex-col bg-ground">
        <UserWorkspace
          operations={operations}
          transport={transport}
          views={views}
          entities={[cobros, mensualidades]}
          start={start}
          metas={metasOfTables(servidor.tables)}
        />
      </div>
    </ViewStyleProvider>
  );
}

export const EntrarPorElPago: Story = {
  render: () => <App start={cobros.ref(COBRO)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getAllByText("En revisión")).toHaveLength(4));
    // The screen's action settles the payment and its dues: the list hears it.
    await userEvent.click(canvas.getByRole("button", { name: "Aprobar" }));
    await waitFor(() => expect(canvas.getAllByText("Pagada")).toHaveLength(3));
    await expect(await canvas.findByText("Aprobado")).toBeVisible();
  },
};

export const EntrarPorUnaCuota: Story = {
  render: () => <App start={mensualidades.ref(OCTUBRE)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "Octubre de 2026" });
    // The due has no step of its own: the payment's is the screen's call to action.
    await canvas.findByRole("button", { name: "Aprobar" });
    await canvas.findByText("Noviembre de 2026");
    await waitFor(() => expect(canvas.getByText(/75/)).toBeVisible());
    // A row's action changes the payment too: its total is read again.
    const fila = canvas.getByText("Noviembre de 2026").closest("tr")!;
    await userEvent.hover(fila);
    await userEvent.click(within(fila).getByRole("button", { name: "Quitar del pago" }));
    await waitFor(() => expect(canvas.queryByText("Noviembre de 2026")).toBeNull());
    await waitFor(() => expect(canvas.getByText(/50/)).toBeVisible());
  },
};

export const EstiloModerno: Story = {
  render: () => <App start={mensualidades.ref(OCTUBRE)} estilo="modern" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Noviembre de 2026");
    const pago = within(canvas.getByRole("heading", { name: "Pago" }).closest("section")!);
    await canvas.findByRole("button", { name: "Aprobar" });
    await expect(pago.queryByRole("button", { name: "Aprobar" })).toBeNull();
  },
};
