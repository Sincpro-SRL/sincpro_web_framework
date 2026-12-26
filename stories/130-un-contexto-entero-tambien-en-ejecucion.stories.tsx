import { memoryTransport, restOperations } from "@sincpro/client-framework";
import { useWorkspace } from "@sincpro/web-composer";
import {
  AdditionsProvider,
  type BoundedContextScreens,
  entityView,
  extensionPoint,
  Isolated,
  recordPoint,
  SincproApp,
  useAdded,
  useScreenRecord,
} from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentType, lazy, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { entregas, FACTURA, tablaDeEntregas } from "./support/logistica";
import { servidorVentas } from "./support/servidor";
import { facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/130 · Un contexto entero, también en ejecución",
  parameters: {
    docs: {
      description: {
        component:
          "Una aplicación se arma con sus contextos delimitados, cada uno en un solo valor: sus vistas, sus entidades con sus modelos, sus hechos y lo que suma a los demás (`SincproApp boundedContexts`). Está entero o no está. La lista puede cambiar mientras la aplicación corre —otro plan, otro rol—: lo que se suma aparece en las fichas abiertas y lo que se estaba escribiendo queda como estaba.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

function Entregas() {
  const { record } = useScreenRecord(facturas);
  return <p>Cómo llega {record.number}</p>;
}
/** Its code comes when it is first drawn, not with the application's. */
const Mapa = lazy(async () => {
  await new Promise((done) => setTimeout(done, 50));
  return { default: () => <p>El mapa, llegado al dibujarse</p> };
});

function Aplicacion() {
  const { operations, ventas, logistica } = useMemo(() => {
    const { tables, handle } = servidorVentas();
    const operations = restOperations(
      memoryTransport({ ...tables, ...tablaDeEntregas() }, { latency: 20, handle }),
    );
    const ventas: BoundedContextScreens = {
      name: "ventas",
      entities: [facturas],
      metas: metasOfTables(tables),
      views: [entityView(facturas, { operations, name: "Facturas" })],
    };
    const logistica: BoundedContextScreens = {
      name: "logistica",
      entities: [entregas],
      metas: metasOfTables(tablaDeEntregas()),
      views: [entityView(entregas, { operations, name: "Entregas" })],
      additions: [
        recordPoint(facturas).add({ id: "logistica.entregas", Block: Entregas }),
        recordPoint(facturas).add({ id: "logistica.mapa", Block: Mapa }),
      ],
    };
    return { operations, ventas, logistica };
  }, []);
  const workspace = useWorkspace();
  const [conLogistica, setConLogistica] = useState(false);
  return (
    <SincproApp
      operations={operations}
      workspace={workspace}
      boundedContexts={conLogistica ? [ventas, logistica] : [ventas]}
      start={facturas.ref(FACTURA)}
      bar={
        <div className="flex gap-2 p-2">
          <Button size="sm" onClick={() => setConLogistica((now) => !now)}>
            {conLogistica ? "Quitar logística" : "Sumar logística"}
          </Button>
          <Button size="sm" onClick={() => workspace.push(entregas.ref())}>
            Ir a entregas
          </Button>
        </div>
      }
    />
  );
}

export const SeSumaConLaFichaAbierta: Story = {
  name: "Se suma con la ficha abierta",
  render: () => <Aplicacion />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nota = await canvas.findByRole("textbox", { name: "Nota" });
    await userEvent.type(nota, "a medio escribir");
    await expect(canvas.queryByText(`Cómo llega ${FACTURA}`)).toBeNull();

    await userEvent.click(canvas.getByRole("button", { name: "Sumar logística" }));
    await expect(await canvas.findByText(`Cómo llega ${FACTURA}`)).toBeVisible();
    await expect(await canvas.findByText("El mapa, llegado al dibujarse")).toBeVisible();
    // The same box, with what was typed: nothing was drawn again from nothing.
    await expect(canvas.getByRole("textbox", { name: "Nota" })).toBe(nota);
    await expect(nota).toHaveDisplayValue("a medio escribir");

    await userEvent.click(canvas.getByRole("button", { name: "Quitar logística" }));
    await waitFor(() => expect(canvas.queryByText(`Cómo llega ${FACTURA}`)).toBeNull());
    await expect(canvas.getByRole("textbox", { name: "Nota" })).toBe(nota);
    await expect(nota).toHaveDisplayValue("a medio escribir");
  },
};

export const SuListaTraeSuModelo: Story = {
  name: "Su lista trae su modelo",
  render: () => <Aplicacion />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("textbox", { name: "Nota" });
    await userEvent.click(canvas.getByRole("button", { name: "Sumar logística" }));
    await userEvent.click(canvas.getByRole("button", { name: "Ir a entregas" }));
    // Its model came after the application started: without it, rows and no columns.
    await expect(await canvas.findByRole("columnheader", { name: /Destino/ })).toBeVisible();
    await expect(await canvas.findByText("Almacén norte")).toBeVisible();
  },
};

/* A place of the application's own, in a face with no workspace: a portal's home. */

const inicio = extensionPoint<{ Vista: ComponentType }>("portal.inicio");
const sumadoAlInicio = [
  inicio.add({ id: "logistica.pendientes", Vista: () => <li>Una entrega por llegar</li> }),
  inicio.add({
    id: "ventas.saldo",
    before: "logistica.pendientes",
    Vista: () => <li>Tu saldo está al día</li>,
  }),
];

function Inicio() {
  const piezas = useAdded(inicio);
  return (
    <ul aria-label="Inicio" className="p-4">
      {piezas.map(({ id, Vista }) => (
        <Isolated key={id} id={id}>
          <Vista />
        </Isolated>
      ))}
    </ul>
  );
}

export const UnLugarPropio: Story = {
  name: "Un lugar propio, sin workspace",
  render: () => (
    <AdditionsProvider additions={sumadoAlInicio}>
      <Inicio />
    </AdditionsProvider>
  ),
  play: async ({ canvasElement }) => {
    const items = within(canvasElement).getAllByRole("listitem");
    await expect(items.map((one) => one.textContent)).toEqual([
      "Tu saldo está al día",
      "Una entrega por llegar",
    ]);
  },
};
