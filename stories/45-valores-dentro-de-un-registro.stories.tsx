import { defineMeta, field, TransportError } from "@sincpro/client-framework";
import type { Method } from "@sincpro/client-framework/server";
import { RecordField, useRecord } from "@sincpro/web-framework";
import { Button, FormSection } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/45 · Valores dentro de un registro",
  parameters: {
    docs: {
      description: {
        component:
          'Una **lista de valores dentro del registro** — los canales de un proyecto, los componentes de un inventario: `field.embedded(definición, { many: true })`, sin modelo propio ni id — se escribe igual que las líneas de una factura: `<RecordField name="channels" />` dibuja el editor de líneas de web-ui (agregar, editar en la celda, quitar con «Deshacer», reordenar), cada línea con su clave local, y la lista entera vuelve por el guardado del registro. Un **valor suelto** — el recibo de una entrega, con quién lo emitió adentro — se escribe por sus campos, y lo que el servidor rechaza de uno se dice **en ese campo**.',
      },
    },
  },
};

export default meta;
type Story = StoryObj;

/** A channel of a project: a value, no identity of its own. */
const channelMeta = defineMeta({
  aggregate: "Channel",
  identity: "",
  fields: {
    name: field.text({ label: { default: "Name", es: "Nombre" } }),
    url: field.text({ label: { default: "Address", es: "Dirección" } }),
  },
});

const projectMeta = defineMeta({
  aggregate: "Project",
  identity: "id",
  display: "title",
  fields: {
    id: field.text(),
    title: field.text({ label: { default: "Title", es: "Título" } }),
    channels: field.embedded(channelMeta, {
      many: true,
      label: { default: "Channels", es: "Canales" },
    }),
  },
});

// It can be stored (`save`): a record of an entity nothing can write is drawn read only.
const projects = restEntity("project:project", {
  list: "/projects",
  edit: "PUT /projects/{id}",
});

const PROJECTS = [
  {
    id: "p1",
    title: "Consola",
    channels: [
      { name: "#general", url: "https://chat.example.com/general" },
      { name: "#alertas", url: "https://chat.example.com/alertas" },
    ],
  },
];

function Project() {
  const project = useRecord(projects.record, "p1");
  if (project.record === null) return <p className="text-meta text-muted">…</p>;
  const channels = project.edit.values["channels"];
  return (
    // Wide enough for web-ui's table (640 px and up): narrower, the lines are cards.
    <div className="flex max-w-4xl flex-col gap-3 p-6">
      <RecordField record={project} name="channels" />
      <p className="text-meta text-muted">
        {`canales: ${Array.isArray(channels) ? channels.length : 0} · sin guardar: ${project.edit.dirty ? "sí" : "no"}`}
      </p>
    </div>
  );
}

export const UnaListaDeValoresSeEscribeComoLineas: Story = {
  render: () => <Project />,
  decorators: [
    (Story) => (
      <Escenario
        tables={{ "/projects": { meta: projectMeta, rows: PROJECTS } }}
        entities={[projects]}
      >
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The values the record holds, as lines — not an empty field.
    // As a cell — the line also names itself to a screen reader with the same words.
    await expect((await canvas.findAllByRole("cell", { name: "#general" }))[0]).toBeVisible();
    await expect(canvas.getByText("canales: 2 · sin guardar: no")).toBeVisible();
    // A new value is a line written in the table — every field of a value fits a cell — and
    // the record holds it until it is saved.
    await userEvent.click(canvas.getByRole("button", { name: "Agregar una línea" }));
    const name = await canvas.findByRole("textbox", { name: "Nombre" });
    await waitFor(() => expect(name).toHaveFocus());
    await userEvent.type(name, "#ventas");
    await userEvent.keyboard("{Enter}");
    await expect((await canvas.findAllByRole("cell", { name: "#ventas" }))[0]).toBeVisible();
    await waitFor(() =>
      expect(canvas.getByText("canales: 3 · sin guardar: sí")).toBeVisible(),
    );
  },
};

/** A receipt, and inside it who gave it: a value within a value. */
const issuerMeta = defineMeta({
  aggregate: "Issuer",
  identity: "",
  fields: { tax_id: field.text({ label: "NIT" }) },
});
const receiptMeta = defineMeta({
  aggregate: "Receipt",
  identity: "",
  fields: {
    number: field.text({ label: "N.º de recibo" }),
    issuer: field.embedded(issuerMeta, { label: "Emisor" }),
  },
});
const deliveryMeta = defineMeta({
  aggregate: "Delivery",
  identity: "id",
  display: "place",
  fields: {
    id: field.text({ readonly: true }),
    place: field.text({ label: "Lugar" }),
    insured: field.boolean({ label: "Con seguro" }),
    receipt: field.embedded(receiptMeta, { label: "Recibo" }),
  },
});
const deliveries = restEntity("warehouse:delivery", {
  list: "/deliveries",
  edit: "PUT /deliveries/{id}",
});
const DELIVERIES = [
  {
    id: "E-1",
    place: "Senkata",
    insured: false,
    receipt: { number: "0042", issuer: { tax_id: "1020703023" } },
  },
];

/** The save is refused: of a field, of a part of one, and of a part of that part. */
function refuseTheSave(method: Method, route: string): unknown {
  if (method !== "PUT") return undefined;
  throw new TransportError(route, 422, {
    kind: "invalid",
    reason: "VALIDATION",
    detail: "La entrega no se puede guardar.",
    errors: [
      { pointer: "#/values/insured", detail: "Con ese monto va asegurada." },
      { pointer: "#/values/receipt/number", detail: "Ese recibo ya se usó." },
      { pointer: "#/values/receipt/issuer/tax_id", detail: "Ese NIT no existe." },
    ],
    extensions: {},
    retryable: false,
    next_step: "fix_request",
  });
}

function Delivery() {
  const delivery = useRecord(deliveries.record, "E-1");
  if (delivery.record === null) return <p className="text-meta text-muted">…</p>;
  return (
    <div className="flex max-w-2xl flex-col gap-4 p-6">
      <FormSection>
        <RecordField record={delivery} name="place" />
        <RecordField record={delivery} name="insured" />
        <RecordField record={delivery} name="receipt" />
      </FormSection>
      <Button onClick={() => void delivery.edit.save()}>Guardar</Button>
    </div>
  );
}

export const LoRechazadoSeDiceEnSuCampo: Story = {
  render: () => <Delivery />,
  decorators: [
    (Story) => (
      <Escenario
        tables={{ "/deliveries": { meta: deliveryMeta, rows: DELIVERIES } }}
        entities={[deliveries]}
        handle={refuseTheSave}
      >
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // A value inside the receipt is written by its own field, as the receipt's number is.
    const number = await canvas.findByRole("textbox", { name: "N.º de recibo" });
    const issuer = canvas.getByRole("textbox", { name: "NIT" });
    await expect(number).toHaveValue("0042");
    await expect(issuer).toHaveValue("1020703023");

    // Each refusal beside what it is about: the checkbox's under it, the receipt's in its number.
    await userEvent.type(canvas.getByRole("textbox", { name: "Lugar" }), " Sur");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    const insured = canvas.getByRole("checkbox", { name: "Con seguro" });
    await waitFor(() =>
      expect(insured).toHaveAccessibleDescription("Con ese monto va asegurada."),
    );
    await expect(number).toHaveAccessibleDescription("Ese recibo ya se usó.");
    await expect(number).toBeInvalid();
    await expect(issuer).toHaveAccessibleDescription("Ese NIT no existe.");

    // Written again, only that one stops being wrong: the rest is still to correct.
    await userEvent.type(number, "3");
    await expect(number).toBeValid();
    await expect(issuer).toBeInvalid();
    await expect(insured).toHaveAccessibleDescription("Con ese monto va asegurada.");
  },
};
