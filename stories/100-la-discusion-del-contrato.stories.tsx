import {
  memoryTransport,
  operation,
  type OperationTransport,
  restOperations,
} from "@sincpro/client-framework";
import {
  type DiscussionComment,
  entityView,
  RecordScreen,
  SincproApp,
  useDiscussion,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/100 · La discusión que publica el backend",
  parameters: {
    docs: {
      description: {
        component:
          "Cuando el backend guarda la conversación de un registro (sincpro_framework `EntityDiscussion`), su entidad generada trae `timeline`, `post_comment` y `amend_comment`, y la conversación sale de ahí: **`useDiscussion(entidad, { viewer, notes })`**. La aplicación no escribe ninguna fuente: solo dice quién lee y si escribe notas. Se lee sin los hechos del historial, por páginas, y cada cambio — editar, borrar, fijar, reaccionar — es una enmienda del comentario.",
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
    rest: { method: query ? "GET" : "POST", path: `/discussion/${identity}` },
  });

/** The invoices, with the discussion a generated entity carries. */
const facturasDiscutidas = {
  ...facturas,
  operations: {
    ...facturas.operations,
    timeline: of("ventas.QueryFacturaTimeline", "timeline", true),
    post_comment: of("ventas.CommandComentarFactura", "post_comment"),
    amend_comment: of("ventas.CommandEnmendarComentario", "amend_comment"),
  },
};

const DISCUSION = new Set([
  "ventas.QueryFacturaTimeline",
  "ventas.CommandComentarFactura",
  "ventas.CommandEnmendarComentario",
]);

/**
 * The backend's discussion, in memory: the three operations answered as sincpro_framework
 * answers them — the comments newest first, each as its amendments left it.
 */
function discusionEnMemoria(base: OperationTransport): OperationTransport {
  const comentarios: DiscussionComment[] = [
    {
      id: "c-1",
      actor: "ana",
      author_name: "Ana Ruiz",
      created_at: "2026-12-05T14:10:00Z",
      body: "El cliente pide la factura con el NIT nuevo.",
      reactions: [],
    },
    {
      id: "c-2",
      actor: "josefa",
      author_name: "Josefa Muñoz",
      created_at: "2026-12-05T14:30:00Z",
      body: "Lo corrijo antes de emitirla.",
      internal: true,
      reactions: [],
    },
  ];
  let siguiente = 2;
  const answer = (input: Record<string, unknown>, identity: string): unknown => {
    if (identity === "ventas.QueryFacturaTimeline")
      return { events: [...comentarios].reverse().map((one) => ({ ...one })), cursor: null };
    if (identity === "ventas.CommandComentarFactura") {
      siguiente += 1;
      const nuevo: DiscussionComment = {
        id: `c-${String(siguiente)}`,
        actor: "yo",
        author_name: "Vos",
        created_at: new Date().toISOString(),
        body: String(input["body"] ?? ""),
        internal: input["internal"] === true,
        reactions: [],
      };
      comentarios.push(nuevo);
      return { comment: nuevo };
    }
    const uno = comentarios.find((each) => each.id === input["comment_id"]);
    if (uno === undefined) return null;
    const emoji = String(input["emoji"] ?? "");
    const otras = (uno.reactions ?? []).filter((each) => each.emoji !== emoji);
    switch (input["amendment"]) {
      case "edited":
        Object.assign(uno, { body: input["body"], edited_at: new Date().toISOString() });
        break;
      case "deleted":
        uno.deleted_at = new Date().toISOString();
        break;
      case "restored":
        uno.deleted_at = null;
        break;
      case "pinned":
      case "unpinned":
        uno.pinned = input["amendment"] === "pinned";
        break;
      case "reacted":
        uno.reactions = [...otras, { emoji, count: 1, by: ["yo"] }];
        break;
      case "unreacted":
        uno.reactions = otras;
        break;
    }
    return { comment: uno };
  };
  return {
    ...base,
    call: (async (
      op: { identity: string },
      input: Record<string, unknown>,
      options?: unknown,
    ) => {
      if (DISCUSION.has(op.identity)) {
        await new Promise((resolve) => setTimeout(resolve, 40));
        return answer(input, op.identity);
      }
      return base.call(op as never, input as never, options as never);
    }) as OperationTransport["call"],
  };
}

function Ficha() {
  const source = useDiscussion(facturasDiscutidas, { viewer: "yo", notes: true });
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
    () => discusionEnMemoria(restOperations(transport)),
    [transport],
  );
  const views = useMemo(
    () => [entityView(facturas, { operations, name: "Facturas", record: Ficha })],
    [operations],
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

/**
 * **Desde el contrato.** La conversación de la factura sale de su entidad: los comentarios del
 * backend, la nota interna, y lo que se escribe llega como `post_comment`.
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
    await expect(await canvas.findByText("Ya está corregido")).toBeVisible();
  },
};
