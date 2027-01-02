import { defineMeta, field } from "@sincpro/client-framework";
import { RecordLines } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { X } from "lucide-react";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

const meta: Meta = {
  title: "Casos de uso/46 · Actuar sobre una parte del registro",
  parameters: {
    docs: {
      description: {
        component:
          "Las **partes de un registro** — los miembros de un grupo, los tenants con los que se comparte un proyecto — no tienen ruta propia: se leen dentro del registro (`RecordLines`) y lo que las quita es un **comando del registro** (`useRecordCommand(proyectos.record, proyectos.record.commands.unshareProject)`). `rowActions` pone ese botón en la fila de cada parte; qué hace lo dice la pantalla.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

const shareMeta = defineMeta({
  aggregate: "Share",
  identity: "tenant_id",
  fields: {
    tenant_id: field.text({ label: { default: "Tenant", es: "Tenant" } }),
    name: field.text({ label: { default: "Name", es: "Nombre" } }),
  },
});

const projectMeta = defineMeta({
  aggregate: "Project",
  identity: "id",
  fields: {
    id: field.text(),
    shares: field.embedded(shareMeta, {
      many: true,
      label: { default: "Shared with", es: "Compartido con" },
    }),
  },
});

function Shares() {
  // What the record's Command would answer: the project without the share it removed.
  const [project, setProject] = useState({
    id: "p1",
    shares: [
      { tenant_id: "acme", name: "Acme Bolivia" },
      { tenant_id: "globex", name: "Globex" },
    ],
  });
  const [said, setSaid] = useState("");
  return (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      <RecordLines
        record={project}
        meta={projectMeta}
        name="shares"
        locale="es"
        rowActions={(share) => [
          {
            id: "unshare",
            label: "Quitar",
            icon: X,
            tone: "danger",
            onSelect: () => {
              setProject((now) => ({
                ...now,
                shares: now.shares.filter((one) => one.tenant_id !== share["tenant_id"]),
              }));
              setSaid(`quitado: ${String(share["tenant_id"])}`);
            },
          },
        ]}
      />
      <p className="text-meta text-muted">{said}</p>
    </div>
  );
}

export const CadaParteSeQuitaDesdeSuFila: Story = {
  render: () => <Shares />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const row = (await canvas.findByText("Globex")).closest("tr")!;
    await userEvent.click(within(row).getByRole("button", { name: "Quitar" }));
    await expect(await canvas.findByText("quitado: globex")).toBeVisible();
    await waitFor(() => expect(canvas.queryByText("Globex")).toBeNull());
    await expect(canvas.getByText("Acme Bolivia")).toBeVisible();
  },
};

/** Several parts at once: the screen says what is done to the chosen ones (`selectionActions`). */
function SharesChosen() {
  const [project, setProject] = useState({
    id: "p1",
    shares: [
      { tenant_id: "acme", name: "Acme Bolivia" },
      { tenant_id: "globex", name: "Globex" },
      { tenant_id: "initech", name: "Initech" },
    ],
  });
  const [said, setSaid] = useState("");
  return (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      <RecordLines
        record={project}
        meta={projectMeta}
        name="shares"
        locale="es"
        selectionActions={(chosen, clear) => [
          {
            id: "unshare",
            label: `Quitar ${chosen.length}`,
            icon: X,
            onSelect: () => {
              const gone = new Set(chosen.map((one) => one["tenant_id"]));
              setProject((now) => ({
                ...now,
                shares: now.shares.filter((one) => !gone.has(one.tenant_id)),
              }));
              setSaid(`quitados: ${[...gone].join(", ")}`);
              clear();
            },
          },
        ]}
      />
      <p className="text-meta text-muted">{said}</p>
    </div>
  );
}

export const VariasPartesALaVez: Story = {
  render: () => <SharesChosen />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Globex");
    const tick = (name: string) =>
      within(canvas.getByText(name).closest("tr")!).getByRole("checkbox");
    await userEvent.click(tick("Globex"));
    await userEvent.click(tick("Initech"));
    await userEvent.click(await canvas.findByRole("button", { name: /Quitar 2/ }));
    await expect(await canvas.findByText("quitados: globex, initech")).toBeVisible();
    await waitFor(() => expect(canvas.queryByText("Initech")).toBeNull());
    await expect(canvas.getByText("Acme Bolivia")).toBeVisible();
    // The choice went with the parts: nothing is chosen any more.
    await expect(canvas.queryByRole("button", { name: /Quitar \d/ })).toBeNull();
  },
};

const canalMeta = defineMeta({
  aggregate: "Canal",
  identity: "",
  fields: {
    tipo: field.text({ label: "Tipo" }),
    direccion: field.text({ label: "Dirección" }),
  },
});
const contactoMeta = defineMeta({
  aggregate: "Contacto",
  identity: "id",
  fields: { id: field.text(), canales: field.embedded(canalMeta, { many: true }) },
});
const CONTACTO = {
  id: "ana",
  canales: [
    { tipo: "Correo", direccion: "ana@example.com" },
    { tipo: "Correo", direccion: "ventas@example.com" },
  ],
};

/** Values of the record: nothing in them says which one is which. */
export const DosPartesSinIdentidad: Story = {
  name: "Dos partes sin identidad son dos: se elige una, no las dos",
  render: () => (
    <div className="max-w-xl p-6">
      <RecordLines
        record={CONTACTO}
        meta={contactoMeta}
        name="canales"
        locale="es"
        selectionActions={(elegidas) => [
          { id: "quitar", label: `Quitar ${elegidas.length}`, icon: X, onSelect: () => {} },
        ]}
      />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const casilla = (direccion: string) =>
      within(canvas.getByText(direccion).closest("tr")!).getByRole("checkbox");
    await canvas.findByText("ana@example.com");
    await userEvent.click(casilla("ana@example.com"));
    await canvas.findByRole("button", { name: /Quitar 1/ });
    await expect(casilla("ana@example.com")).toBeChecked();
    await expect(casilla("ventas@example.com")).not.toBeChecked();
  },
};
