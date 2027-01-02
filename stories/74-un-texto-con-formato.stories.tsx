import { defineMeta, field, TransportError } from "@sincpro/client-framework";
import type { Uploads } from "@sincpro/client-framework/files";
import { factsOf, RecordField, useRecord } from "@sincpro/web-framework";
import { Record as Sheet } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/74 · Un texto con formato",
  parameters: {
    docs: {
      description: {
        component:
          "Un campo cuyo widget es `html` (`Widget.HTML` de sincpro_framework, #371; hasta entonces `presentation(widgets=…)`) se **escribe** con el editor de web-ui y se **lee** limpio de todo lo que ejecuta — sin `as` en cada pantalla. Cuánto ofrece el editor, qué videos admite y si el backend limpia lo que guarda (`sanitized`) se dicen una vez (`RichTextSettingsProvider`). Las **fotos** van adonde la aplicación manda los archivos (`uploads`): su Command pide un id de subida para ESE registro y ese campo, el framework manda los bytes y la foto entra con su dirección (`src`); si el backend la rechaza, el editor dice por qué con las palabras de la tabla (`FILE_TOO_LARGE` y su límite). Un campo que el modelo no marca se pide en código, por referencia: `as={richTextControl}`.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const avisoMeta = defineMeta({
  aggregate: "Aviso",
  identity: "id",
  display: "titulo",
  fields: {
    id: field.text({ label: "ID", readonly: true }),
    titulo: field.text({ label: "Título" }),
    cuerpo: field.text({ label: "Cuerpo", widget: "html" }),
  },
});

const BODY =
  '<h2>Asamblea ordinaria</h2><p>Se convoca a la <b>asamblea</b> del jueves.</p><img src="x" onerror="window.roto = true"><script>window.roto = true</script>';

const TABLES = {
  "/avisos": {
    meta: avisoMeta,
    rows: [{ id: "A-1", titulo: "Convocatoria", cuerpo: BODY }],
  },
};

const leidos = restEntity("portal:aviso", { list: "/avisos" });
const avisos = restEntity("portal:aviso", { list: "/avisos", edit: "PUT /avisos/{id}" });

/* A picture, made in the browser so the story renders offline. */
async function foto(name: string): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 8;
  const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), "image/png"));
  return new File([blob], name, { type: "image/png" });
}

/** Every picture the application's Command published, by record and field. */
const publicadas: string[] = [];
const uploads: Uploads = {
  publish: async (file, { entity: owner, id, field: where }) => {
    publicadas.push(`${owner}/${id}/${where}`);
    return {
      link: `/files/uploads/${file.name}`,
      src: `/media/avisos/${file.name}`,
      alt: "Foto",
    };
  },
};

/** The service keeps a picture, or refuses one too large — as sincpro_framework answers. */
function guardar(link: string, file: Blob) {
  if (link.endsWith("pesada.png"))
    throw new TransportError(link, 413, {
      kind: "invalid",
      reason: "FILE_TOO_LARGE",
      next_step: "fix_request",
      retryable: false,
      errors: [],
      extensions: { max_bytes: 5 * 1024 * 1024 },
    });
  return { key: link, size: file.size, content_type: "image/png" };
}

function Leido() {
  const aviso = useRecord(leidos.record, "A-1");
  if (aviso.record === null) return <p className="text-meta text-muted">…</p>;
  return (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      <RecordField record={aviso} name="cuerpo" />
      <Sheet identity={{ title: "Aviso" }}>
        <Sheet.Paper>
          <Sheet.Facts
            fields={factsOf(aviso.record, aviso.meta, ["cuerpo"], { locale: "es" })}
          />
        </Sheet.Paper>
      </Sheet>
    </div>
  );
}

function Editado() {
  const aviso = useRecord(avisos.record, "A-1");
  if (aviso.record === null) return <p className="text-meta text-muted">…</p>;
  return (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      <RecordField record={aviso} name="cuerpo" />
      <pre data-testid="html" className="text-micro whitespace-pre-wrap">
        {String(aviso.edit.values["cuerpo"])}
      </pre>
    </div>
  );
}

export const SeLeeLimpio: Story = {
  render: () => (
    <Escenario tables={TABLES} entities={[leidos]} latency={20}>
      <Leido />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Read — in its field and as a fact of the record —: its headings and its emphasis, as
    // HTML, never its tags as text.
    await waitFor(() =>
      expect(canvas.getAllByRole("heading", { name: "Asamblea ordinaria" })).toHaveLength(2),
    );
    await expect(canvas.getAllByText("asamblea", { selector: "b, strong" })).toHaveLength(2);
    // Nothing that runs: no script, no handler.
    await expect(canvasElement.querySelector("script")).toBeNull();
    await expect(canvasElement.querySelector("[onerror]")).toBeNull();
    await expect((window as { roto?: boolean }).roto).toBeUndefined();
    await expect(canvas.queryByText(/<h2>/)).toBeNull();
  },
};

export const SeEscribeConSusFotos: Story = {
  render: () => (
    <Escenario
      tables={TABLES}
      entities={[avisos]}
      latency={20}
      richText={{ toolbar: "full" }}
      uploads={uploads}
      upload={guardar}
    >
      <Editado />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    publicadas.length = 0;
    const canvas = within(canvasElement);
    // The editor, by its field's label — the model's widget asked for it, the screen did not.
    const editor = await canvas.findByRole("textbox", { name: "Cuerpo" }, { timeout: 8000 });
    await expect(editor).toHaveAttribute("contenteditable", "true");
    await expect(canvas.getByRole("button", { name: "Insertar imagen" })).toBeVisible();
    // A picture: published for THIS record and field, sent, and in the text by its address.
    const archivo = canvasElement.querySelector<HTMLInputElement>('input[type="file"]');
    if (archivo === null) throw new Error("no file input");
    await userEvent.upload(archivo, await foto("plaza.png"));
    await waitFor(() =>
      expect(canvas.getByTestId("html")).toHaveTextContent(
        '<img src="/media/avisos/plaza.png" alt="Foto">',
      ),
    );
    await expect(publicadas).toEqual(["Aviso/A-1/cuerpo"]);
    // One the service refuses: why, in the copy's words, with the limit it said.
    await userEvent.upload(archivo, await foto("pesada.png"));
    await expect(await canvas.findByRole("alert")).toHaveTextContent(
      "El archivo pesa más de 5 MB.",
    );
  },
};
