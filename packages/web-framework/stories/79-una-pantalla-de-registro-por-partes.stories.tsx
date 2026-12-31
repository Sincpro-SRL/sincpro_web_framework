import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  Action,
  entityView,
  RecordScreen,
  UserWorkspace,
  useScreenColumns,
  useScreenRecord,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Mail } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/79 · Una pantalla de registro por partes",
  parameters: {
    docs: {
      description: {
        component:
          "Una pantalla propia se escribe con **las partes** de `RecordScreen`: `Rail` (migas, paginador y acciones), `Paper`, `Notices`, `Fields`, `Pages`, `Audit`, `Activity`. Lo que no se escribe no está; lo que se escribe vacío trae lo del framework. Un bloque de la aplicación lee el registro con `useScreenRecord`, sin guardas de «cargando» ni «falló»: la pantalla dibuja a sus hijos sólo cuando el registro está leído.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The application's own block, inside the screen: it reads the record the screen holds. */
function Encabezado() {
  const factura = useScreenRecord(facturas);
  // Laid out as the screen's form is: two columns on a page.
  const columnas = useScreenColumns();
  return (
    <p className="text-meta">
      Pantalla por partes · {factura.record.number} · {columnas} columnas
    </p>
  );
}

/** An invoice screen by parts: the framework's rail, its own block, two chosen fields. */
function FacturaPorPartes() {
  return (
    <RecordScreen
      entity={facturas}
      subtitle={(factura) => `Factura de ${factura.customer.name}`}
    >
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Notices />
        <Encabezado />
        <RecordScreen.Fields names={["due_date", "notes"]} />
        <RecordScreen.Audit />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

function App({ record }: { record: () => ReactNode }) {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 40, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, {
        operations,
        name: "Facturas",
        record,
      }),
      entityView(clientes, { operations, name: "Clientes" }),
    ],
    [operations, record],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref()}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const LaPantallaSeEscribePorPartes: Story = {
  render: () => <App record={FacturaPorPartes} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–50");
    const [first] = canvas.getAllByText(/^F-2026-\d{4}$/);
    const number = first!.textContent ?? "";
    await userEvent.click(first!);
    // The application's block reads the record the screen holds.
    await expect(
      await canvas.findByText(`Pantalla por partes · ${number} · 2 columnas`),
    ).toBeVisible();
    // The line under its name is the screen's.
    await expect(await canvas.findByText(/^Factura de /)).toBeVisible();
    // The rail written empty brings the framework's: where it stands in the list it came from.
    await expect(await canvas.findByText("1 / 64")).toBeVisible();
    // Only the fields written are there.
    await expect(canvas.getByRole("textbox", { name: "Nota" })).toBeVisible();
    await expect(canvas.queryByRole("textbox", { name: "Nombre del cliente" })).toBeNull();
    // A part is the framework's whole behaviour: typing is unsaved work, «Guardar» appears.
    await userEvent.type(canvas.getByRole("textbox", { name: "Nota" }), " por partes");
    await expect(await canvas.findByRole("button", { name: "Guardar" })).toBeVisible();
  },
};

/** A rail of the screen's choosing: only the pager, no crumbs. */
function FacturaSoloPaginador() {
  return (
    <RecordScreen entity={facturas}>
      <RecordScreen.Rail>
        <RecordScreen.Pager />
      </RecordScreen.Rail>
      <RecordScreen.Paper />
    </RecordScreen>
  );
}

export const LoQueNoSeEscribeNoEsta: Story = {
  render: () => <App record={FacturaSoloPaginador} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–50");
    const [first] = canvas.getAllByText(/^F-2026-\d{4}$/);
    await userEvent.click(first!);
    // The pager it wrote, and the paper written empty: the model's whole form.
    await expect(await canvas.findByText("1 / 64")).toBeVisible();
    await expect(
      await canvas.findByRole("textbox", { name: "Nombre del cliente" }),
    ).toBeVisible();
    // The history beside the paper was not written: it is not there, open or folded.
    await expect(canvasElement.querySelector("[data-activity]")).toBeNull();
  },
};

/** A record that adds an action only where the application sends mail: not here. */
const HAY_CORREO: boolean = false;

function FacturaQueSeAvisa() {
  return (
    <RecordScreen entity={facturas}>
      {HAY_CORREO && (
        <RecordScreen.Actions>
          <Action id="avisar" label="Avisar" icon={Mail} run={() => Promise.resolve()} />
        </RecordScreen.Actions>
      )}
    </RecordScreen>
  );
}

/** **Una condición que no se cumple no vacía el registro.** Lo único que escribe la pantalla suma a
 *  la de siempre: donde no va, la ficha sigue entera. */
export const UnaCondicionQueNoSeCumple: Story = {
  render: () => <App record={FacturaQueSeAvisa} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("1–50");
    const [first] = canvas.getAllByText(/^F-2026-\d{4}$/);
    await userEvent.click(first!);
    // The rail and the model's whole form: the default screen.
    await expect(await canvas.findByText("1 / 64")).toBeVisible();
    await expect(
      await canvas.findByRole("textbox", { name: "Nombre del cliente" }),
    ).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Avisar" })).toBeNull();
  },
};
