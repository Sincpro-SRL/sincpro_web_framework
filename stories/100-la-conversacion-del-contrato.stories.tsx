import {
  defineEntity,
  memoryTransport,
  operation,
  type OperationTransport,
  restOperations,
} from "@sincpro/client-framework";
import type { EntityMessage } from "@sincpro/client-framework/conversations";
import {
  entityView,
  RecordScreen,
  useConversationSource,
  UserWorkspace,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/100 · La conversación que publica el backend",
  parameters: {
    docs: {
      description: {
        component:
          "Cuando el backend guarda la conversación de un registro (sincpro_framework `RecordConversation`), su entidad generada trae `timeline`, `post_message`, `edit_message`, `change_message` y `react_to_message`, y la conversación sale de ahí: **`useConversationSource(entidad, { viewer, notes })`**. La aplicación no escribe ninguna fuente: solo dice quién lee y si escribe notas. Se lee sin los hechos del historial, por páginas; editar es `edit_message`, borrar y fijar `change_message`, reaccionar `react_to_message`. Con `notices` en el proveedor, se vuelve a leer cuando otro escribe.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const of = (identity: string, role: string, query = false) =>
  operation({
    identity,
    role,
    query,
    entities: ["Factura"],
    targets: { Factura: "id" },
    rest: { method: query ? "GET" : "POST", path: `/conversation/${identity}` },
  });

/** The invoices, with the conversation a generated entity carries. */
const facturasConversadas = defineEntity({
  name: "Factura",
  boundedContext: "ventas",
  collection: facturas.collection,
  record: facturas.record,
  conversation: {
    timeline: of("ventas.QueryFacturaTimeline", "timeline", true),
    post_message: of("ventas.CommandPublicarMensajeFactura", "post_message"),
    edit_message: of("ventas.CommandEditarMensajeFactura", "edit_message"),
    change_message: of("ventas.CommandCambiarMensajeFactura", "change_message"),
    react_to_message: of("ventas.CommandReaccionarMensajeFactura", "react_to_message"),
  },
});

const CONVERSACION = new Set([
  "ventas.QueryFacturaTimeline",
  "ventas.CommandPublicarMensajeFactura",
  "ventas.CommandEditarMensajeFactura",
  "ventas.CommandCambiarMensajeFactura",
  "ventas.CommandReaccionarMensajeFactura",
]);

/**
 * The backend's conversation, in memory: its operations answered as sincpro_framework answers
 * them — the messages newest first, each as its changes left it.
 */
function conversacionEnMemoria(base: OperationTransport): OperationTransport {
  const mensajes: EntityMessage[] = [
    {
      id: "m-1",
      author: "ana",
      author_display: "Ana Ruiz",
      created_at: "2026-12-05T14:10:00Z",
      body: "El cliente pide la factura con el NIT nuevo.",
      reactions: [],
    },
    {
      id: "m-2",
      author: "josefa",
      author_display: "Josefa Muñoz",
      created_at: "2026-12-05T14:30:00Z",
      body: "Lo corrijo antes de emitirla.",
      internal: true,
      reactions: [],
    },
  ];
  let siguiente = 2;
  const answer = (input: Record<string, unknown>, identity: string): unknown => {
    if (identity === "ventas.QueryFacturaTimeline")
      return {
        entries: [...mensajes].reverse().map((one) => ({ id: one.id, message: { ...one } })),
        cursor: null,
      };
    if (identity === "ventas.CommandPublicarMensajeFactura") {
      siguiente += 1;
      const nuevo: EntityMessage = {
        id: `m-${String(siguiente)}`,
        author: "yo",
        author_display: "Vos",
        created_at: new Date().toISOString(),
        body: String(input["body"] ?? ""),
        internal: input["internal"] === true,
        reactions: [],
      };
      mensajes.push(nuevo);
      return { message: nuevo };
    }
    const uno = mensajes.find((each) => each.id === input["message_id"]);
    if (uno === undefined) return null;
    if (identity === "ventas.CommandEditarMensajeFactura")
      Object.assign(uno, { body: input["body"], edited_at: new Date().toISOString() });
    if (identity === "ventas.CommandReaccionarMensajeFactura") {
      const emoji = String(input["emoji"] ?? "");
      const otras = (uno.reactions ?? []).filter((each) => each.emoji !== emoji);
      uno.reactions =
        input["remove"] === true ? otras : [...otras, { emoji, count: 1, by: ["yo"] }];
    }
    if (identity === "ventas.CommandCambiarMensajeFactura") {
      const action = input["action"];
      if (action === "delete") uno.deleted_at = new Date().toISOString();
      if (action === "restore") uno.deleted_at = null;
      if (action === "pin" || action === "unpin") uno.pinned = action === "pin";
    }
    return { message: uno };
  };
  return {
    ...base,
    call: (async (
      op: { identity: string },
      input: Record<string, unknown>,
      options?: unknown,
    ) => {
      if (CONVERSACION.has(op.identity)) {
        await new Promise((resolve) => setTimeout(resolve, 40));
        return answer(input, op.identity);
      }
      return base.call(op as never, input as never, options as never);
    }) as OperationTransport["call"],
  };
}

function Ficha() {
  const source = useConversationSource(facturasConversadas, { viewer: "yo", notes: true });
  return (
    <RecordScreen<Factura>
      entity={facturas}
      conversation={source === undefined ? undefined : { source, author: "Vos" }}
    />
  );
}

function App() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(
    () => conversacionEnMemoria(restOperations(transport)),
    [transport],
  );
  const views = useMemo(
    () => [entityView(facturas, { operations, name: "Facturas", record: Ficha })],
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

/**
 * **Desde el contrato.** La conversación de la factura sale de su entidad: los comentarios del
 * backend, la nota interna, y lo que se escribe llega como `post_message`.
 */
export const DesdeElContrato: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText("El cliente pide la factura con el NIT nuevo.", undefined, {
        timeout: 10000,
      }),
    ).toBeVisible();
    await expect(canvas.getByText("Lo corrijo antes de emitirla.")).toBeVisible();
    await expect(
      canvas.getByRole("button", { name: /Registrar una nota/ }),
    ).toBeInTheDocument();

    const caja = canvas.getByRole("textbox", { name: "Enviar mensaje" });
    await userEvent.type(caja, "Ya está corregido{Enter}");
    /* Asked again each time: the server's message takes the place of the one drawn at once. */
    await waitFor(() => expect(canvas.getByText("Ya está corregido")).toBeVisible());
  },
};
