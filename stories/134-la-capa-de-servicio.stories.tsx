import {
  AnsweredByServer,
  apiOf,
  ApplicationService,
  bindableOperations,
  BoundedContext,
  boundedContextOperations,
  Command,
  commandOf,
  configureProcess,
  memoryTransport,
  operation,
  type OperationOptions,
  type OperationTransport,
  type RemoteOperation,
  restOperations,
} from "@sincpro/client-framework";
import { memoryTracer } from "@sincpro/client-framework/testing";
import {
  CommandButton,
  dirtyOf,
  EntityList,
  entityView,
  GlobalContext,
  RecordField,
  Refused,
  ServiceButton,
  useCollection,
  useRecord,
  UserWorkspace,
  useServiceCommand,
} from "@sincpro/web-framework";
import { Button, Record, Skeleton } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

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
  QueryListarFacturas: facturas.collection.search,
  QueryLeerFactura: facturas.record.get,
  CommandEditarFactura: facturas.record.save,
  CommandPrevisualizarFactura: facturas.record.preview,
  QueryLeerHistoria: facturas.record.history,
  CommandConfirmarFactura: operation<{ id: string }, null>(
    facturas.record.commands.confirmar,
  ),
  CommandAnularFactura: facturas.record.commands.anular,
  QueryListarClientes: clientes.collection.search,
  QueryLeerCliente: clientes.record.get,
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
  const factura = useRecord(facturas.record, BORRADOR);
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
            definition={facturas.record}
            command={facturas.record.commands.confirmar}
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
  const collection = useCollection(facturas.collection, { pageSize: 5 });
  return (
    <EntityList
      entity={facturas}
      collection={collection}
      columns={["number", "customer", "state"]}
    />
  );
}

function UnaPantalla({ servicio }: { servicio: ReturnType<typeof ventas> }) {
  const [cerrado, setCerrado] = useState(true);
  return (
    <GlobalContext operations={servicio.operaciones} metas={METAS} language="es">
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
    </GlobalContext>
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
        <UserWorkspace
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

/** What the generator would write of the payments contract. */
const cobranza = {
  CommandCobrarCuota: operation<{ cuota: string }, { recibo: string }>({
    identity: "pagos.CommandCobrarCuota",
    role: "command",
    query: false,
    entities: ["Cuota"],
    targets: { Cuota: "cuota" },
  }),
};

class CuotaRechazada extends Error {
  static readonly failureKind = "domain";
}

class CommandPagarCuotas extends Command<string> {
  constructor(readonly cuotas: readonly string[]) {
    super();
  }
}

/** One after another: what was paid stays paid though the next one is refused. */
class PagarCuotas extends ApplicationService<CommandPagarCuotas, string> {
  async execute({ cuotas }: CommandPagarCuotas) {
    const recibos: string[] = [];
    for (const cuota of cuotas) {
      const { recibo } = await this.featureBus.execute(
        commandOf(cobranza.CommandCobrarCuota, { cuota }),
      );
      recibos.push(recibo);
    }
    return recibos.join(" y ");
  }
}

/** «pagos» over a server that charges once per key, as sincpro_framework's does, and whose bank
 *  refuses each of `rechazadas` the first time. */
function pagos(rechazadas: readonly string[], anotar: (que: string) => void) {
  const pendientes = new Set(rechazadas);
  const recibos = new Map<string, string>();
  const server = bindableOperations({
    call: async <T,>(_asked: RemoteOperation, input: unknown, options?: OperationOptions) => {
      const { cuota } = input as { cuota: string };
      const clave = options?.idempotencyKey ?? "";
      const recibo = recibos.get(clave) ?? `R-${recibos.size + 1}`;
      if (pendientes.delete(cuota)) {
        anotar(`${cuota}: rechazada por el banco`);
        throw new CuotaRechazada(`El banco rechazó la cuota de ${cuota}`);
      }
      anotar(`${cuota}: ${recibos.has(clave) ? "ya estaba cobrada" : "cobrada"}, ${recibo}`);
      recibos.set(clave, recibo);
      return { recibo } as T;
    },
  });
  return new BoundedContext<{ server: OperationTransport }>("pagos")
    .addDependency("server", server)
    .extend(AnsweredByServer.of(cobranza))
    .appService(CommandPagarCuotas, PagarCuotas);
}

function Pagos() {
  const [recibido, setRecibido] = useState<readonly string[]>([]);
  const [pagosBoundedContext] = useState(() =>
    pagos(["febrero", "abril"], (que) => setRecibido((antes) => [...antes, que])),
  );
  const pagar = useServiceCommand(pagosBoundedContext, CommandPagarCuotas);
  return (
    <GlobalContext operations={boundedContextOperations(pagosBoundedContext)}>
      <div className="flex max-w-xl flex-col gap-4 bg-ground p-6">
        <div className="flex gap-3">
          <Button
            size="sm"
            disabled={pagar.busy}
            onClick={() => void pagar.execute(new CommandPagarCuotas(["enero", "febrero"]))}
          >
            Pagar enero y febrero
          </Button>
          <ServiceButton
            label="Pagar marzo y abril"
            run={(_asked, gesture) =>
              pagosBoundedContext.execute(new CommandPagarCuotas(["marzo", "abril"]), gesture)
            }
          />
        </div>
        {pagar.error ? <Refused error={pagar.error} /> : null}
        {pagar.response ? <p className="text-meta">Recibos {pagar.response}</p> : null}
        <ol aria-label="Lo que recibió el servidor" className="list-decimal pl-5 text-meta">
          {recibido.map((que, at) => (
            <li key={at}>{que}</li>
          ))}
        </ol>
      </div>
    </GlobalContext>
  );
}

export const ApretarDeNuevoNoCobraDosVeces: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Pagar dos cuotas es **un gesto**. El banco rechaza la segunda, y la persona aprieta otra vez: se repite el caso de uso entero, y cada cobro sale con la clave que tuvo — la del gesto, qué paso es y qué se pide —, así que el servidor reconoce la primera y contesta el recibo que ya dio. Vale igual con `useServiceCommand` y con `ServiceButton`, que le pasa el gesto a `run` para dárselo a `execute(command, gesture)`.",
      },
    },
  },
  render: () => <Pagos />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const recibido = () =>
      within(canvas.getByRole("list", { name: "Lo que recibió el servidor" }))
        .queryAllByRole("listitem")
        .map((one) => one.textContent);

    // By hand: the use case and its state.
    const enero = await canvas.findByRole("button", { name: "Pagar enero y febrero" });
    await userEvent.click(enero);
    await expect(await canvas.findByText(/rechazó la cuota de febrero/)).toBeVisible();
    await userEvent.click(enero);
    await expect(await canvas.findByText("Recibos R-1 y R-2")).toBeVisible();
    await expect(recibido()).toEqual([
      "enero: cobrada, R-1",
      "febrero: rechazada por el banco",
      "enero: ya estaba cobrada, R-1",
      "febrero: cobrada, R-2",
    ]);

    // The framework's button, which hands its gesture to `run`.
    const marzo = canvas.getByRole("button", { name: "Pagar marzo y abril" });
    await userEvent.click(marzo);
    await expect(await page.findByText(/rechazó la cuota de abril/)).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(page.queryByRole("dialog")).toBeNull());
    await userEvent.click(marzo);
    await waitFor(() =>
      expect(recibido().slice(4)).toEqual([
        "marzo: cobrada, R-3",
        "abril: rechazada por el banco",
        "marzo: ya estaba cobrada, R-3",
        "abril: cobrada, R-4",
      ]),
    );

    // It answered: pressing again is another payment.
    await userEvent.click(enero);
    await waitFor(() => expect(recibido().slice(8)[0]).toBe("enero: cobrada, R-5"));
  },
};
