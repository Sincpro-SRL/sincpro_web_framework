import { defineMeta, field, TransportError, type Uploaded } from "@sincpro/client-framework";
import { RecordField, type Uploads, useRecord } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/76 · Subir un archivo desde el registro",
  parameters: {
    docs: {
      description: {
        component:
          "Un campo de archivo o de foto (`widget: file` / `image`) se **cambia en el registro**: se suelta, se pega o se elige, y viaja con su progreso, se cancela y se reintenta — sin «guardar primero, después subir». sincpro_framework no recibe un archivo dentro de un Command (#364): un Command **de la aplicación** pide un id de subida para ese registro y ese campo (`FrameworkProvider uploads`), el framework manda los bytes ahí (`uploadTo`, client-framework 2.7) y el campo queda con lo que la aplicación contestó (`value`: el id que nombra el Command del guardado) — el registro queda modificado como con cualquier campo. Si el servicio no lo acepta, el campo dice **por qué** con las palabras de la tabla, según el motivo y lo que el backend dijo (`FILE_TYPE_NOT_ALLOWED` y los tipos que acepta, `FILE_TOO_LARGE` y su límite) — nunca lo que la pantalla cree que un archivo puede ser. Sin `uploads`, el campo solo se lee (historia 68).",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const archivoMeta = defineMeta({
  aggregate: "StoredFile",
  identity: "key",
  fields: {
    key: field.text({ label: "Clave" }),
    name: field.text({ label: "Nombre" }),
    content_type: field.text({ label: "Tipo" }),
    size: field.integer({ label: "Tamaño" }),
  },
});

const organoMeta = defineMeta({
  aggregate: "Organo",
  identity: "id",
  display: "nombre",
  fields: {
    id: field.text({ label: "ID", readonly: true }),
    nombre: field.text({ label: "Órgano" }),
    foto: {
      ...field.embedded(archivoMeta, { label: "Foto general", nullable: true }),
      widget: "image",
    },
  },
});

const TABLES = {
  "/organos": {
    meta: organoMeta,
    rows: [
      {
        id: "o1",
        nombre: "Directorio",
        foto: {
          key: "publico/organos/o1.jpg",
          name: "Directorio 2024.jpg",
          content_type: "image/jpeg",
          size: 120_000,
        },
      },
    ],
  },
};

const organos = restEntity("contenido:organo", {
  list: "/organos",
  edit: "PUT /organos/{id}",
});

/** What the application's Command was asked, and the id it answered. */
const pedidos: string[] = [];
const uploads: Uploads = {
  publish: async (file, { entity: owner, id, field: where }) => {
    pedidos.push(`${owner}/${id}/${where}: ${file.name}`);
    return { link: `/files/uploads/up-${pedidos.length}`, value: `up-${pedidos.length}` };
  },
};

/** The service: it keeps a picture, and refuses anything else as sincpro_framework does. */
function guardar(link: string, file: Blob): Uploaded {
  if (!file.type.startsWith("image/"))
    throw new TransportError(link, 422, {
      kind: "invalid",
      reason: "FILE_TYPE_NOT_ALLOWED",
      next_step: "fix_request",
      retryable: false,
      errors: [],
      extensions: { allowed: ["image/png", "image/jpeg"], found: file.type },
    });
  return { key: link, size: file.size, content_type: file.type };
}

function Organo() {
  const organo = useRecord(organos, "o1");
  if (organo.record === null) return <p className="text-meta text-muted">…</p>;
  return (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      <RecordField record={organo} name="foto" />
      <p className="text-meta text-muted">
        foto: {JSON.stringify(organo.edit.values["foto"])} ·{" "}
        {organo.edit.dirty ? "modificado" : "sin cambios"}
      </p>
    </div>
  );
}

function Directorio() {
  return (
    <Escenario
      tables={TABLES}
      entities={[organos]}
      latency={20}
      uploads={uploads}
      upload={guardar}
    >
      <Organo />
    </Escenario>
  );
}

const input = (root: HTMLElement) => {
  const found = root.querySelector<HTMLInputElement>('input[type="file"]');
  if (found === null) throw new Error("no file input");
  return found;
};

export const SeCambiaEnElRegistro: Story = {
  render: () => <Directorio />,
  play: async ({ canvasElement }) => {
    pedidos.length = 0;
    const canvas = within(canvasElement);
    // What it holds now, by the name it was sent with.
    await expect(await canvas.findByText("Directorio 2024.jpg")).toBeVisible();
    const foto = new File(["\x89PNG"], "Directorio 2026.png", { type: "image/png" });
    await userEvent.upload(input(canvasElement), foto);
    // Asked for THIS record and field; the field holds the id the save names, and shows the
    // file by its name — the record is dirty, as with any field.
    await expect(
      await canvas.findByText(`foto: ${JSON.stringify("up-1")} · modificado`),
    ).toBeVisible();
    await expect(pedidos).toEqual(["Organo/o1/foto: Directorio 2026.png"]);
    await expect(canvas.getByText("Directorio 2026.png")).toBeVisible();
  },
};

export const DicePorQueNoLoTomo: Story = {
  render: () => <Directorio />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Directorio 2024.jpg");
    const pdf = new File(["%PDF-1.7"], "acta.pdf", { type: "application/pdf" });
    await userEvent.upload(input(canvasElement), pdf, { applyAccept: false });
    // Why, in the copy's words, with what the backend said it takes.
    await waitFor(() =>
      expect(
        canvas.getByText(
          "Este tipo de archivo no se acepta (se acepta image/png, image/jpeg).",
        ),
      ).toBeVisible(),
    );
    // Nothing changed in the record.
    await expect(canvas.getByText(/· sin cambios$/)).toBeVisible();
  },
};
