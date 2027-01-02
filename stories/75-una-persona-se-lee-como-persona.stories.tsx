import { defineMeta, field, type ResourceRef } from "@sincpro/client-framework";
import {
  factsOf,
  RecordField,
  RecordOpeningProvider,
  useRecord,
} from "@sincpro/web-framework";
import { Record as Sheet } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { contactoMeta, CONTACTOS, contactos } from "./support/contactos";
import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/75 · Una persona se lee como persona",
  parameters: {
    docs: {
      description: {
        component:
          "Una relación a una entidad declarada como persona (`entity(…, { summary: { person: true } })`) se **lee** como la persona: su cara —la foto que trae el registro, si no sus iniciales— y su nombre (`UserChip` de web-ui), en un campo y en un hecho del registro. Los selectores ya la elegían por su cara; leída, era un enlace más. Al tocarla se abre su tarjeta con «Abrir», que lleva a su registro donde la vista diga (`RecordOpening`); sin un lugar donde abrirla, es solo la cara y el nombre — un chip que no lleva a ningún lado no es un botón.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** A contact with a photo: a person or a company, both read by their face. */
const ANDINA = CONTACTOS.find((one) => one.image !== "")!;

const tareaMeta = defineMeta({
  aggregate: "Tarea",
  identity: "id",
  display: "titulo",
  fields: {
    id: field.text({ label: "ID", readonly: true }),
    titulo: field.text({ label: "Tarea" }),
    responsable_id: field.text({ label: "Responsable (código)" }),
    responsable: field.many2one(
      "Contacto",
      { identifiedBy: "responsable_id", definition: contactoMeta },
      { label: "Responsable" },
    ),
  },
});

const tareas = restEntity("crm:tarea", { list: "/tareas" });

const TABLES = {
  "/tareas": {
    meta: tareaMeta,
    rows: [
      {
        id: "T-1",
        titulo: "Llamar por la cotización",
        responsable_id: ANDINA.id,
        responsable: ANDINA,
      },
    ],
  },
  "/contactos": { meta: contactoMeta, rows: CONTACTOS },
};

function Tarea({ opened }: { opened?: (ref: ResourceRef) => void }) {
  const tarea = useRecord(tareas.record, "T-1");
  if (tarea.record === null) return <p className="text-meta text-muted">…</p>;
  const body = (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      <RecordField record={tarea} name="responsable" />
      <Sheet identity={{ title: "Tarea" }}>
        <Sheet.Paper>
          <Sheet.Facts
            fields={factsOf(tarea.record, tarea.meta, ["responsable"], { locale: "es" })}
          />
        </Sheet.Paper>
      </Sheet>
    </div>
  );
  return opened === undefined ? (
    body
  ) : (
    <RecordOpeningProvider value={{ open: (ref) => opened(ref), targets: ["page"] }}>
      {body}
    </RecordOpeningProvider>
  );
}

function ConDondeAbrir() {
  const [abierto, setAbierto] = useState<string | null>(null);
  return (
    <>
      <Tarea opened={(ref) => setAbierto(`${ref.domain}:${ref.kind}/${ref.id}`)} />
      {abierto === null ? null : <p className="px-6">abierto: {abierto}</p>}
    </>
  );
}

export const SuCaraYSuNombre: Story = {
  render: () => (
    <Escenario tables={TABLES} entities={[tareas, contactos]} latency={20}>
      <Tarea />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // In the field and in the fact: the person's face — the photo the record holds — and name.
    const nombres = await canvas.findAllByText(ANDINA.name);
    await expect(nombres).toHaveLength(2);
    const caras = canvasElement.querySelectorAll(`img[src="${ANDINA.image}"]`);
    await expect(caras).toHaveLength(2);
    // Nowhere to open it: not a button, never a link that leads nowhere.
    await expect(canvas.queryByRole("button", { name: ANDINA.name })).toBeNull();
    await expect(canvas.queryByRole("link", { name: ANDINA.name })).toBeNull();
  },
};

export const AbreSuRegistro: Story = {
  render: () => (
    <Escenario tables={TABLES} entities={[tareas, contactos]} latency={20}>
      <ConDondeAbrir />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [chip] = await canvas.findAllByRole("button", { name: ANDINA.name });
    await userEvent.click(chip!);
    // Its card, with «Abrir»: the person's record, where the view says.
    const tarjeta = within(canvasElement.ownerDocument.body);
    const abrir = await tarjeta.findByRole("button", { name: /Abrir/ });
    await waitFor(() => expect(abrir).toBeVisible());
    await userEvent.click(abrir);
    await expect(await canvas.findByText(`abierto: crm:contacto/${ANDINA.id}`)).toBeVisible();
  },
};
