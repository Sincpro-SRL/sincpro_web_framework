import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type {
  ConversationMessage,
  ConversationSource,
} from "@sincpro/client-framework/conversations";
import {
  entityView,
  RecordConversation,
  RecordScreen,
  UserWorkspace,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/99 · Conversar sobre un registro",
  parameters: {
    docs: {
      description: {
        component:
          "La conversación de un registro, declarada una vez: la aplicación da **cómo se lee y se escribe** (`ConversationSource`, sus propias rutas, como da `uploads`) y el framework pone lo demás — los mensajes junto al historial en la actividad del registro, la caja con adjuntos, el mensaje que aparece **antes de que el servidor conteste**, «No se envió · Reintentar», editar, borrar con «Deshacer», fijar y reaccionar, y volver a leer cuando el registro se escribe. Un hecho del historial que ES un mensaje se muestra una sola vez.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** An invoice's conversation, in memory: the application's own routes, as cauor has them. */
function conversacionEnMemoria() {
  const guardados = new Map<string, ConversationMessage[]>();
  let siguiente = 1;
  let fallarElProximo = false;
  const espera = () => new Promise((resolve) => setTimeout(resolve, 60));
  const de = (id: string) => {
    if (!guardados.has(id)) {
      guardados.set(id, [
        {
          id: "m-1",
          author: "Ana Ruiz",
          authorId: "ana",
          at: "2026-12-05T14:10:00Z",
          body: "El cliente pide la factura con el NIT nuevo.",
        },
        {
          id: "m-2",
          author: "Josefa Muñoz",
          authorId: "josefa",
          at: "2026-12-05T14:30:00Z",
          body: "Lo corrijo antes de emitirla.",
          internal: true,
        },
      ]);
    }
    return guardados.get(id)!;
  };
  const source: ConversationSource = {
    async read(id) {
      await espera();
      /* Copies, as a wire would answer: the screen never holds the server's objects. */
      return { messages: de(id).map((one) => ({ ...one })), notes: true };
    },
    async post(id, post) {
      await espera();
      if (fallarElProximo) {
        fallarElProximo = false;
        throw new Error("sin conexión");
      }
      siguiente += 1;
      de(id).push({
        id: `m-${String(siguiente + 10)}`,
        author: "Vos",
        authorId: "yo",
        mine: true,
        at: new Date().toISOString(),
        body: post.text,
        internal: post.internal,
        files: post.files.map((file, i) => ({
          id: `f-${String(siguiente)}-${String(i)}`,
          name: file.name,
          size: file.size,
          type: file.type,
        })),
      });
    },
    async edit(id, message, body) {
      await espera();
      const one = de(id).find((each) => each.id === message.id);
      if (one !== undefined) Object.assign(one, { body, editedAt: new Date().toISOString() });
    },
    async remove(id, message) {
      await espera();
      const one = de(id).find((each) => each.id === message.id);
      if (one !== undefined) one.deleted = true;
    },
    async restore(id, message) {
      await espera();
      const one = de(id).find((each) => each.id === message.id);
      if (one !== undefined) one.deleted = false;
    },
    async pin(id, message, pinned) {
      await espera();
      const one = de(id).find((each) => each.id === message.id);
      if (one !== undefined) one.pinned = pinned;
    },
  };
  return { source, fallarElProximo: () => (fallarElProximo = true) };
}

const CONVERSACION = conversacionEnMemoria();

function fichaCon(conversacion: ReturnType<typeof conversacionEnMemoria>) {
  return function FichaConConversacion() {
    return (
      <RecordScreen<Factura>
        entity={facturas}
        conversation={{ source: conversacion.source, author: "Vos", attach: { max: 5 } }}
      />
    );
  };
}

function App({ ficha }: { ficha: () => ReactNode }) {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [entityView(facturas, { operations, name: "Facturas", record: ficha })],
    [operations, ficha],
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
 * **En la ficha.** Los mensajes y la nota interna están en la actividad, junto al historial.
 * Lo que se envía aparece al instante; si el servidor no contesta queda «No se envió» con
 * «Reintentar», y lo escrito no se pierde.
 */
const EN_LA_FICHA = fichaCon(CONVERSACION);

export const EnLaFicha: Story = {
  render: () => <App ficha={EN_LA_FICHA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText("El cliente pide la factura con el NIT nuevo.", undefined, {
        timeout: 10000,
      }),
    ).toBeVisible();
    await expect(canvas.getByText("Lo corrijo antes de emitirla.")).toBeVisible();
    /* The reader may log notes: the source said so. */
    await expect(
      canvas.getByRole("button", { name: /Registrar una nota/ }),
    ).toBeInTheDocument();

    const caja = canvas.getByRole("textbox", { name: "Enviar mensaje" });
    await userEvent.type(caja, "Ya está corregido{Enter}");
    /* Asked again each time: the server's message takes the place of the one drawn at once. */
    await waitFor(() => expect(canvas.getByText("Ya está corregido")).toBeVisible());

    /* The next one fails: it stays, with its words, and is sent again. */
    CONVERSACION.fallarElProximo();
    await userEvent.type(caja, "¿La reenvío al cliente?{Enter}");
    await expect(await canvas.findByText("No se envió")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(canvas.queryByText("No se envió")).toBeNull());
    await waitFor(() => expect(canvas.getByText("¿La reenvío al cliente?")).toBeVisible());
  },
};

function Portal() {
  return (
    <div className="mx-auto max-w-(--container-activity) p-4">
      <RecordConversation
        source={CONVERSACION.source}
        id="F-2026-0007"
        author="Vos"
        label="Conversación de tu factura"
        message={{ label: "Mensaje al colegio", hint: "Lo lee el colegio." }}
      />
    </div>
  );
}

function AppPortal() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [entityView(facturas, { operations, name: "Facturas", record: Portal })],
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
 * **Sola, en un portal.** Donde no se muestra el historial — el portal de un cliente —, la
 * conversación sola: `RecordConversation` con la misma fuente, y el mensaje en las palabras de
 * la aplicación (`message`): a quién llega y quién lo lee.
 */
export const SolaEnUnPortal: Story = {
  render: () => <AppPortal />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole(
        "region",
        { name: /Conversación de tu factura/ },
        { timeout: 10000 },
      ),
    ).toBeVisible();
    await expect(
      await canvas.findByText("El cliente pide la factura con el NIT nuevo."),
    ).toBeVisible();
    /* The message in the application's words, with who reads it. */
    await expect(canvas.getByRole("textbox", { name: "Mensaje al colegio" })).toBeVisible();
    await expect(canvas.getByText("Lo lee el colegio.")).toBeVisible();
  },
};

const GESTION = conversacionEnMemoria();
const GESTIONAR = fichaCon(GESTION);

/**
 * **Gestionar lo escrito.** Lo propio se edita en su lugar y queda «(editado)»; se borra sin
 * preguntar y el aviso ofrece «Deshacer», porque la fuente sabe devolverlo (`restore`).
 */
export const EditarYBorrarConDeshacer: Story = {
  render: () => <App ficha={GESTIONAR} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const caja = await canvas.findByRole(
      "textbox",
      { name: "Enviar mensaje" },
      { timeout: 10000 },
    );
    await userEvent.type(caja, "Primera versión{Enter}");
    await waitFor(() => expect(canvas.getByText("Primera versión")).toBeVisible());

    const [editar] = await canvas.findAllByRole(
      "button",
      { name: "Editar" },
      { timeout: 10000 },
    );
    await userEvent.click(editar!);
    const edicion = await canvas.findByRole("textbox", { name: "Editar el mensaje" });
    await userEvent.clear(edicion);
    await userEvent.type(edicion, "Versión corregida{Enter}");
    await waitFor(() => expect(canvas.getByText("Versión corregida")).toBeVisible());
    await expect(canvas.getByText("(editado)")).toBeVisible();

    const [barra] = await canvas.findAllByRole("toolbar", {
      name: /Acciones del mensaje de Vos/,
    });
    await userEvent.click(within(barra!).getByRole("button", { name: "Más acciones" }));
    await userEvent.click(await page.findByRole("menuitem", { name: "Eliminar" }));
    await expect(await canvas.findByText("Se eliminó este mensaje")).toBeVisible();
    await userEvent.click(await page.findByRole("button", { name: "Deshacer" }));
    await waitFor(() => expect(canvas.getByText("Versión corregida")).toBeVisible());
  },
};
