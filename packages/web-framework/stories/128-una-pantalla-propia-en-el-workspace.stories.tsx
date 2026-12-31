import {
  memoryTransport,
  type OperationTransport,
  restOperations,
} from "@sincpro/client-framework";
import {
  EntityPicker,
  EntityTags,
  entityView,
  screenView,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Field } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { CONTACTOS_TABLAS, personaMeta, personas } from "./support/contactos";
import { servidorVentas } from "./support/servidor";
import { clienteMeta, CLIENTES, clientes } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/128 · Una pantalla propia en el workspace",
  parameters: {
    docs: {
      description: {
        component:
          "Un asistente, una configuración o un tablero no son la lista ni la ficha de una entidad: son una vista escrita a mano. Con `screenView` esa vista recibe lo mismo que las de `entityView`: el registro elegido se abre en el workspace y «Buscar más…» es la lista de la entidad, para elegir uno o **varios**. Y lo elegido llega con su registro, no solo con su clave: `EntityTags.onChange(claves, registros)`, como `EntityPicker.onChange(clave, registro)` — la pantalla que guarda un nombre al lado de cada clave no lo pregunta de nuevo.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

type Named = { id: string; name: string };

/** A meeting called by hand: it keeps the name beside each key, for its own title. */
function CallMeeting() {
  const [customer, setCustomer] = useState<Named | null>(null);
  const [guests, setGuests] = useState<readonly Named[]>([
    { id: "U-0001", name: "Quien ya estaba" },
  ]);
  return (
    <div className="grid max-w-xl gap-3 p-4">
      <h1>Convocar una reunión</h1>
      <Field label="Cliente">
        <EntityPicker
          entity={clientes}
          value={customer?.id}
          onChange={(id, chosen) => setCustomer({ id, name: chosen?.name ?? id })}
        />
      </Field>
      <Field label="Invitados">
        <EntityTags
          entity={personas}
          value={guests.map((guest) => guest.id)}
          onChange={(keys, chosen) =>
            setGuests(keys.map((id) => ({ id, name: chosen.get(id)?.name ?? id })))
          }
        />
      </Field>
      <p aria-label="Resumen">
        {customer === null ? "Sin cliente" : customer.name}:{" "}
        {guests.map((guest) => guest.name).join(", ")}
      </p>
    </div>
  );
}

const callMeeting = screenView({
  domain: "agenda",
  kind: "convocar",
  title: () => "Convocar",
  load: async () => CallMeeting,
});

/** Customers past the picker's first page: it has not read them, so it asks for the chosen one. */
const MORE_CUSTOMERS = Array.from({ length: 12 }, (_, index) => ({
  ...CLIENTES[0]!,
  id: `C-1${String(index).padStart(2, "0")}`,
  name: `Sucursal ${index + 1}`,
}));
const LAST = MORE_CUSTOMERS.at(-1)!;

/** A server that takes its time to say who that customer is, asked by its key. */
const slowByKey = (operations: OperationTransport): OperationTransport => ({
  call: async (operation, input, options) => {
    if (JSON.stringify(input).includes(`"${LAST.id}"`))
      await new Promise((done) => setTimeout(done, 1_500));
    return operations.call(operation, input, options);
  },
});

function App({ slow = false }: { slow?: boolean }) {
  const operations = useMemo(() => {
    const server = servidorVentas();
    const fast = restOperations(
      memoryTransport(
        {
          ...server.tables,
          ...CONTACTOS_TABLAS,
          "/clientes": {
            ...server.tables["/clientes"]!,
            rows: [...CLIENTES, ...MORE_CUSTOMERS],
          },
        },
        { latency: 20, handle: server.handle },
      ),
    );
    return slow ? slowByKey(fast) : fast;
  }, [slow]);
  const views = useMemo(
    () => [
      callMeeting,
      entityView(clientes, { operations, name: "Clientes" }),
      entityView(personas, { operations, name: "Personas" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        views={views}
        entities={[clientes, personas]}
        start={{ domain: "agenda", kind: "convocar" }}
        metas={{ [clientes.key]: clienteMeta, [personas.key]: personaMeta }}
      />
    </div>
  );
}

const summary = (canvasElement: HTMLElement) =>
  within(canvasElement).getByLabelText("Resumen");

/** «Buscar más…» abre la lista de la entidad para elegir varios, y cada uno llega con su nombre —
 *  también el que ya estaba. */
export const VariosConSuNombre: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByRole("heading", { name: "Convocar una reunión" });
    await userEvent.type(canvas.getByRole("combobox", { name: /Invitados/ }), "Jorge Mamani");
    await userEvent.click(await page.findByRole("option", { name: /^Buscar más…/ }));
    const chooser = within(await canvas.findByRole("dialog", { name: /Personas/ }));
    await userEvent.click(await chooser.findByText("Jorge Mamani 4"));
    await userEvent.click(chooser.getByText("Jorge Mamani 60"));
    await userEvent.click(await chooser.findByRole("button", { name: "Agregar (2)" }));
    await waitFor(() =>
      expect(summary(canvasElement)).toHaveTextContent(/Jorge Mamani 4, Jorge Mamani 60$/),
    );
    await expect(summary(canvasElement)).not.toHaveTextContent("Quien ya estaba");
    await expect(summary(canvasElement)).not.toHaveTextContent(/U-\d/);
  },
};

/** Uno solo, desde la lista del workspace: contesta con su registro, como si se hubiera elegido
 *  en el campo. */
export const UnoConSuNombre: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "Convocar una reunión" });
    await userEvent.click(canvas.getByRole("button", { name: "Buscar en todos" }));
    const chooser = await canvas.findByRole("dialog", { name: /Clientes/ });
    // The workspace's modal, which moves and opens records; not a window of the picker's own.
    await expect(chooser).toHaveClass("sc-modal");
    await userEvent.click(await within(chooser).findByText("Ferretería El Progreso"));
    await waitFor(() =>
      expect(summary(canvasElement)).toHaveTextContent(/^Ferretería El Progreso:/),
    );
  },
};

/** Se arrepiente enseguida: lo último que eligió es lo que queda, aunque el servidor conteste
 *  después por el anterior. */
export const VuelveAElegirEnseguida: Story = {
  render: () => <App slow />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByRole("heading", { name: "Convocar una reunión" });
    await userEvent.click(canvas.getByRole("button", { name: "Buscar en todos" }));
    const chooser = await canvas.findByRole("dialog", { name: /Clientes/ });
    await userEvent.click(await within(chooser).findByText(LAST.name));
    await waitFor(() => expect(canvas.queryByRole("dialog")).toBeNull());
    await userEvent.type(canvas.getByRole("combobox", { name: /Cliente/ }), "Globex");
    await userEvent.click(await page.findByRole("option", { name: /^Globex Bolivia/ }));
    await waitFor(() => expect(summary(canvasElement)).toHaveTextContent(/^Globex Bolivia:/));
    await new Promise((done) => setTimeout(done, 1_800));
    await expect(summary(canvasElement)).toHaveTextContent(/^Globex Bolivia:/);
  },
};
