import {
  AnsweredByServer,
  apiOf,
  BoundedContext,
  boundedContextOperations,
  configureProcess,
  memoryTransport,
  operation,
  type OperationTransport,
  restOperations,
} from "@sincpro/client-framework";
import { memoryTracer } from "@sincpro/client-framework/testing";
import {
  CommandButton,
  dirtyOf,
  EntityList,
  entityView,
  FrameworkProvider,
  RecordField,
  Refused,
  SincproApp,
  useListing,
  useRecord,
  useServiceCommand,
} from "@sincpro/web-framework";
import { Button, Record, Skeleton } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/134 · Todo pasa por la capa de servicio",
  parameters: {
    docs: {
      description: {
        component:
          "Una regla de la aplicación —«con el mes cerrado no se escribe»— se pone **una vez**, en su bounded context, y vale para lo que se escribió a mano y para lo que dibuja el framework: el botón propio (`useServiceCommand(ventas.factura.confirmar)`), el `CommandButton` y el «Guardar» de la ficha. Al proveedor se le dan las operaciones del contexto (`operations={boundedContextOperations(ventasBoundedContext)}`): cada lectura y cada escritura es un caso de uso suyo. El servidor contesta todas (`AnsweredByServer.of(operations)`) hasta que la aplicación escribe la suya en ese mismo lugar.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** What the generator would write of the sales contract: its operations, by name. */
const operations = {
  QueryListarFacturas: facturas.operations.search,
  QueryLeerFactura: facturas.operations.get!,
  CommandEditarFactura: facturas.operations.edit!,
  CommandPrevisualizarFactura: facturas.operations.preview!,
  QueryLeerHistoria: facturas.operations.events!,
  CommandConfirmarFactura: operation<{ id: string }, null>(
    facturas.operations.commands.confirmar!,
  ),
  CommandAnularFactura: facturas.operations.commands.anular!,
  QueryListarClientes: clientes.operations.search,
  QueryLeerCliente: clientes.operations.get!,
};

class MesCerrado extends Error {
  static readonly failureKind = "domain";
}

/** «ventas» over its own server in memory, with the application's one rule. */
function ventas() {
  const servidor = servidorVentas();
  const transport = memoryTransport(servidor.tables, {
    latency: 20,
    handle: servidor.handle,
    draft: servidor.draft,
  });
  const mes = { cerrado: true };
  const ventasBoundedContext = new BoundedContext<{ server: OperationTransport }>("ventas")
    .addDependency("server", restOperations(transport))
    .extend(AnsweredByServer.of(operations))
    .interceptor((command, next, run) => {
      const { operation } = run.execution;
      if (mes.cerrado && operation?.query === false && operation.role !== "preview")
        throw new MesCerrado("El mes está cerrado");
      return next(command);
    });
  const operaciones = boundedContextOperations(ventasBoundedContext);
  const cliente = apiOf(
    { factura: { confirmar: operations.CommandConfirmarFactura } },
    operaciones,
  );
  return { mes, operaciones, cliente };
}

/** A draft invoice (i = 6: draft, cash). */
const BORRADOR = "F-2026-0007";
const METAS = { [facturas.key]: facturaMeta, [clientes.key]: clienteMeta };

/** What the framework draws and what is written by hand, side by side, over the same record. */
function Ficha({ cliente }: Pick<ReturnType<typeof ventas>, "cliente">) {
  const factura = useRecord<Factura>(facturas, BORRADOR);
  const confirmar = useServiceCommand(cliente.factura.confirmar);
  if (factura.status !== "ready") return <Skeleton rows={4} label="Cargando la factura" />;
  const { record, edit } = factura;
  return (
    <Record
      identity={{ title: record.number, subtitle: record.customer.name }}
      dirty={dirtyOf(factura)}
      error={edit.failure === null ? undefined : String((edit.failure as Error).message)}
    >
      <Record.Rail>
        <Record.Actions>
          <CommandButton
            entity={facturas}
            command="confirmar"
            id={BORRADOR}
            label="Confirmar"
            onDone={factura.reload}
          />
          <Button
            size="sm"
            role="secondary"
            disabled={confirmar.busy}
            onClick={() => void confirmar.execute({ id: BORRADOR })}
          >
            Confirmar, a mano
          </Button>
        </Record.Actions>
      </Record.Rail>
      <Record.Paper layout="horizontal">
        <div className="flex max-w-xl flex-col gap-3 p-4">
          {confirmar.error ? <Refused error={confirmar.error} /> : null}
          <RecordField record={factura} name="notes" />
        </div>
      </Record.Paper>
    </Record>
  );
}

function Facturas() {
  const listing = useListing<Factura>(facturas, { pageSize: 5 });
  return <EntityList listing={listing} columns={["number", "customer", "state"]} />;
}

function UnaPantalla({ servicio }: { servicio: ReturnType<typeof ventas> }) {
  const [cerrado, setCerrado] = useState(true);
  return (
    <FrameworkProvider operations={servicio.operaciones} metas={METAS} locale="es">
      <div className="flex flex-col gap-4 bg-ground p-6">
        <div>
          <Button
            size="sm"
            role="ghost"
            onClick={() => {
              servicio.mes.cerrado = !cerrado;
              setCerrado(!cerrado);
            }}
          >
            {cerrado ? "Abrir el mes" : "Cerrar el mes"}
          </Button>
        </div>
        <Ficha cliente={servicio.cliente} />
        <Facturas />
      </div>
    </FrameworkProvider>
  );
}

/** The spans of the run: what each thing on the screen executed. */
const traza = { tracer: memoryTracer() };

export const LaMismaReglaEscritaUnaVez: Story = {
  beforeEach: () => {
    traza.tracer = memoryTracer();
    configureProcess({ tracer: traza.tracer });
    return () => configureProcess();
  },
  render: function Render() {
    const servicio = useMemo(ventas, []);
    return <UnaPantalla servicio={servicio} />;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);

    // Written by hand: a method of the client.
    await userEvent.click(await canvas.findByRole("button", { name: "Confirmar, a mano" }));
    await expect(await canvas.findByText("El mes está cerrado")).toBeVisible();

    // Drawn by the framework: the entity's Command, which says it in its own window…
    await userEvent.click(canvas.getByRole("button", { name: "Confirmar" }));
    const ventana = await page.findByRole("dialog");
    // The window fades in: it is in the document before it is visible.
    await waitFor(() =>
      expect(within(ventana).getByText("El mes está cerrado")).toBeVisible(),
    );
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());

    // …and the record's «Guardar».
    await userEvent.type(canvas.getByRole("textbox", { name: "Nota" }), "Entregar el lunes");
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(canvas.getAllByText("El mes está cerrado")).toHaveLength(2));

    // Open, the same gesture saves: what was typed was never lost.
    await userEvent.click(canvas.getByRole("button", { name: "Abrir el mes" }));
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    await expect(await canvas.findByDisplayValue("Entregar el lunes")).toBeVisible();

    // Every reading and every write of the screen is a use case of «ventas», and none is two.
    const casos = traza.tracer.spans.map((span) => span.name);
    await expect(casos.filter((name) => !name.startsWith("ventas/"))).toEqual([]);
    await expect(casos).toContain("ventas/QueryListarFacturas");
    await expect(casos.filter((name) => name === "ventas/CommandEditarFactura")).toHaveLength(
      2,
    );
  },
};

export const EnElWorkspaceTambien: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "El workspace entero —la ventana, la ficha que dibuja el framework, su «Guardar»— sobre las operaciones del contexto, sin que la pantalla sepa de la regla.",
      },
    },
  },
  render: function Render() {
    const [{ mes, operaciones }] = useState(ventas);
    const vistas = useMemo(
      () => [entityView(facturas, { operations: operaciones, name: "Facturas" })],
      [operaciones],
    );
    return (
      <div className="flex h-dvh min-h-0 flex-col bg-ground">
        <Button size="sm" role="ghost" onClick={() => (mes.cerrado = false)}>
          Abrir el mes
        </Button>
        <SincproApp
          operations={operaciones}
          views={vistas}
          entities={[facturas, clientes]}
          metas={METAS}
          start={facturas.ref(BORRADOR)}
        />
      </div>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.type(
      await canvas.findByRole("textbox", { name: "Nota" }),
      "Entregar el lunes",
    );
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    await expect((await page.findAllByText(/El mes está cerrado/))[0]).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Abrir el mes" }));
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    await expect(await canvas.findByDisplayValue("Entregar el lunes")).toBeVisible();
  },
};
