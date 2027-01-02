import { defineMeta, field, TransportError } from "@sincpro/client-framework";
import type { Uploads } from "@sincpro/client-framework/files";
import type { Uploaded } from "@sincpro/client-framework/server";
import type { AnyRecord } from "@sincpro/criteria";
import { RecordField, useRecord } from "@sincpro/web-framework";
import { Button, Callout } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { compuerta } from "./support/compuerta";
import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";
import { microfonoDePrueba } from "./support/microfono";

const meta: Meta = {
  title: "Casos de uso/76 · Subir un archivo desde el registro",
  parameters: {
    docs: {
      description: {
        component:
          "Un campo de archivo o de foto (`widget: file` / `image`) se **cambia en el registro**: se suelta, se pega o se elige, y viaja con su progreso, se cancela y se reintenta — sin «guardar primero, después subir». sincpro_framework no recibe un archivo dentro de un Command (#364): un Command **de la aplicación** pide un id de subida para ese registro y ese campo (`GlobalContext uploads`), el framework manda los bytes ahí (`uploadTo`, client-framework 2.7) y el campo queda con lo que la aplicación contestó (`value`: el archivo como el registro lo va a tener —clave, nombre, tipo y tamaño—, que es lo que recibe el `Edit` del framework) — el registro queda modificado como con cualquier campo. Si el servicio no lo acepta, el campo dice **por qué** con las palabras de la tabla, según el motivo y lo que el backend dijo (`FILE_TYPE_NOT_ALLOWED` y los tipos que acepta, `FILE_TOO_LARGE` y su límite) — nunca lo que la pantalla cree que un archivo puede ser. Sin `uploads`, el campo solo se lee (historia 68).",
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
    foto: field.embedded(archivoMeta, {
      label: "Foto general",
      nullable: true,
      widget: "image",
    }),
    mensaje: field.embedded(archivoMeta, {
      label: "Mensaje a los socios",
      nullable: true,
      widget: "file",
    }),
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

/** What the application's Command was asked. */
const pedidos: string[] = [];
/** What each save stored. */
const guardados: AnyRecord[] = [];
/** The file as the record will hold it: what the framework's `Edit` takes — never an id. */
const subido = (key: string, { name, type, size }: File) => ({
  key,
  name,
  content_type: type,
  size,
});
const uploads: Uploads = {
  publish: async (file, { entity: owner, id, field: where }) => {
    pedidos.push(`${owner}/${id}/${where}: ${file.name}`);
    return {
      link: `/files/uploads/up-${pedidos.length}`,
      value: subido(`up-${pedidos.length}`, file),
    };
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
  const organo = useRecord(organos.record, "o1");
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

/** A file the screen asks for its way: a voice note, up to a minute and a half. */
function SuMensaje() {
  const organo = useRecord(organos.record, "o1");
  if (organo.record === null) return <p className="text-meta text-muted">…</p>;
  return (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      <RecordField
        record={organo}
        name="mensaje"
        file={{ microphone: { maxSeconds: 90 }, accept: "audio/*" }}
      />
      <p className="text-meta text-muted">
        mensaje: {JSON.stringify(organo.edit.values["mensaje"] ?? null)}
      </p>
      <p className="text-meta text-muted">
        {organo.edit.unsaved ? "Falta algo por guardar" : "Nada pendiente"}
      </p>
    </div>
  );
}

/** The same record with a name to write and its «Guardar», which waits for the file. */
function OrganoConGuardar() {
  const organo = useRecord(organos.record, "o1");
  if (organo.record === null) return <p className="text-meta text-muted">…</p>;
  const { edit } = organo;
  return (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      {edit.conflict ? (
        <Callout tone="warn" title="Alguien lo guardó antes">
          <Button size="sm" onClick={edit.takeTheirs}>
            Leer lo que guardó
          </Button>
        </Callout>
      ) : null}
      <RecordField record={organo} name="nombre" />
      <RecordField record={organo} name="foto" />
      <div>
        <Button
          role="primary"
          busy={edit.isSaving}
          disabled={!edit.dirty}
          onClick={() => void edit.save()}
        >
          Guardar
        </Button>
      </div>
    </div>
  );
}

function Directorio({
  upload = guardar,
  publica = uploads,
  choca = false,
  children = <Organo />,
}: {
  /** Where a file goes; by default the field takes the id it answers. */
  publica?: Uploads;
  /** Somebody else saved it first: every save meets their version. */
  choca?: boolean;
  upload?: (link: string, file: Blob) => Uploaded | Promise<Uploaded>;
  children?: ReactNode;
}) {
  const [tables] = useState(() => structuredClone(TABLES));
  const [handle] = useState(() => (_method: string, route: string, body: unknown) => {
    const { values } = body as { values: AnyRecord };
    if (choca)
      throw new TransportError(route, 409, {
        kind: "conflict",
        reason: "STALE_AGGREGATE",
        next_step: "refresh_and_retry",
        retryable: false,
        errors: [],
        extensions: {},
      });
    guardados.push(values);
    const [row] = tables["/organos"].rows;
    return { organo: Object.assign(row!, values) };
  });
  return (
    <Escenario
      tables={tables}
      handle={handle}
      entities={[organos]}
      latency={20}
      uploads={publica}
      upload={upload}
    >
      {children}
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
    // A picture may be taken here: the phone's camera, or this machine's.
    await expect(canvas.getByRole("button", { name: /Tomar foto/ })).toBeVisible();
    const foto = new File(["\x89PNG"], "Directorio 2026.png", { type: "image/png" });
    await userEvent.upload(input(canvasElement), foto);
    // Asked for THIS record and field; the field holds the file the save writes, and shows it by
    // its name — the record is dirty, as with any field.
    await expect(
      await canvas.findByText(`foto: ${JSON.stringify(subido("up-1", foto))} · modificado`),
    ).toBeVisible();
    await expect(pedidos).toEqual(["Organo/o1/foto: Directorio 2026.png"]);
    await expect(canvas.getByText("Directorio 2026.png")).toBeVisible();
  },
};

/** Lo que se cuenta hablando: se graba en el campo, se escucha y se sube como cualquier archivo
 *  (`RecordField file={{ microphone }}`). */
export const GrabarUnaNotaDeVoz: Story = {
  render: () => (
    <Directorio
      upload={(link, file) => ({ key: link, size: file.size, content_type: file.type })}
    >
      <SuMensaje />
    </Directorio>
  ),
  beforeEach: () => {
    pedidos.length = 0;
    const microfono = microfonoDePrueba();
    return microfono.devolver;
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const boton = (name: string) => canvas.findByRole("button", { name });
    const grabar = await boton("Grabar una nota de voz");
    await expect(input(canvasElement).accept).toBe("audio/*");
    await userEvent.click(grabar);
    await expect(await canvas.findByText(/^0:0\d de 1:30$/)).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await userEvent.click(await boton("Detener"));
    // Nada se subió todavía: primero se escucha.
    await expect(await canvas.findByLabelText("Lo que se grabó")).toBeVisible();
    await expect(pedidos).toEqual([]);
    await userEvent.click(await boton("Usar la grabación"));
    await expect(
      await canvas.findByText(/^mensaje: \{"key":"up-1","name":"Nota de voz/),
    ).toBeVisible();
    await expect(pedidos).toEqual([
      expect.stringMatching(/^Organo\/o1\/mensaje: Nota de voz .*\.(webm|m4a)$/),
    ]);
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
        canvas.getByText(/Este tipo de archivo no se acepta \(se acepta .*png, .*jpeg\)/i),
      ).toBeVisible(),
    );
    // Nothing changed in the record, and the refused one is not offered again: another is chosen.
    await expect(canvas.getByText(/· sin cambios$/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Enviar de nuevo" })).toBeNull();
    await expect(canvas.getByRole("button", { name: "Foto general Cambiar" })).toBeVisible();
  },
};

export const QuitarElQueSeAcabaDeSubir: Story = {
  render: () => <Directorio />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // What is stored may be changed, not taken away: that is the backend's to say.
    await expect(await canvas.findByText("Directorio 2024.jpg")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Foto general Cambiar" })).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Quitar" })).toBeNull();
    for (const name of ["primera.png", "segunda.png"]) {
      await userEvent.upload(
        input(canvasElement),
        new File(["\x89PNG"], name, { type: "image/png" }),
      );
      // There once it stopped travelling: until then the button is «Cancelar».
      await canvas.findByRole("button", { name: "Quitar" });
      await expect(canvas.getByText(name)).toBeVisible();
    }
    // Taken back, the field holds what the record has — not the one sent before it.
    await userEvent.click(canvas.getByRole("button", { name: "Quitar" }));
    await expect(await canvas.findByText("Directorio 2024.jpg")).toBeVisible();
    await expect(canvas.getByText(/· sin cambios$/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Quitar" })).toBeNull();
  },
};

/** The first time the connection drops; the second it arrives. */
function conUnCorte(): typeof guardar {
  let cortes = 1;
  return (link, file) => {
    if (cortes-- > 0) throw new TransportError(link, null, null);
    return guardar(link, file);
  };
}

/** The application's Command says no: its sentence is the reason, and the same file again would
 *  be refused again. */
function elAnioEstaCerrado(link: string): Uploaded {
  throw new TransportError(link, 403, {
    kind: "permission_denied",
    reason: "YEAR_CLOSED",
    detail: "La gestión 2024 está cerrada: su foto ya no se cambia.",
    next_step: "fix_request",
    retryable: false,
    errors: [],
    extensions: {},
  });
}

const enCamino = compuerta();

export const GuardarMientrasSube: Story = {
  beforeEach: () => () => enCamino.abrir(),
  render: () => (
    <Directorio
      upload={async (link, file) => {
        await enCamino.pasar();
        return guardar(link, file);
      }}
    >
      <OrganoConGuardar />
    </Directorio>
  ),
  play: async ({ canvasElement }) => {
    pedidos.length = 0;
    const canvas = within(canvasElement);
    const guardarBoton = () => canvas.getByRole("button", { name: "Guardar" });
    await userEvent.type(await canvas.findByRole("textbox", { name: "Órgano" }), " 2026");
    enCamino.cerrar();
    await userEvent.upload(
      input(canvasElement),
      new File(["\x89PNG"], "Directorio 2026.png", { type: "image/png" }),
    );
    await waitFor(() => expect(enCamino.esperando()).toBe(1));
    // Saved without waiting, the record would be stored with the old picture.
    await userEvent.click(guardarBoton());
    await expect(guardarBoton()).toHaveAttribute("aria-busy", "true");
    enCamino.abrir();
    await waitFor(() => expect(guardarBoton()).toBeDisabled());
    await expect(guardados.at(-1)).toMatchObject({
      nombre: "Directorio 2026",
      foto: { key: "up-1", name: "Directorio 2026.png" },
    });
  },
};

/** The application's Command puts the file in the record by itself: the field takes no value. */
const loGuardaSola: Uploads = { publish: async () => ({ link: "/files/uploads/directo" }) };

export const SubirNoBorraLoEscrito: Story = {
  beforeEach: () => () => enCamino.abrir(),
  render: () => (
    <Directorio
      publica={loGuardaSola}
      upload={async (link, file) => {
        await enCamino.pasar();
        return guardar(link, file);
      }}
      choca
    >
      <OrganoConGuardar />
    </Directorio>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nombre = () => canvas.findByRole("textbox", { name: "Órgano" });
    await userEvent.type(await nombre(), " 2026");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await canvas.findByText("Alguien lo guardó antes");
    // The file goes in by itself and the record would be read again: not over a conflict.
    enCamino.cerrar();
    await userEvent.upload(
      input(canvasElement),
      new File(["\x89PNG"], "Directorio 2026.png", { type: "image/png" }),
    );
    await canvas.findByRole("progressbar");
    enCamino.abrir();
    await waitFor(() => expect(canvas.queryByRole("progressbar")).toBeNull());
    await expect(await nombre()).toHaveValue("Directorio 2026");
    // Reading theirs is the person's to ask, and it is what drops what they typed.
    await userEvent.click(canvas.getByRole("button", { name: "Leer lo que guardó" }));
    await waitFor(async () => expect(await nombre()).toHaveValue("Directorio"));
  },
};

export const LaAplicacionNoLoAcepta: Story = {
  render: () => <Directorio upload={elAnioEstaCerrado} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Directorio 2024.jpg");
    await userEvent.upload(
      input(canvasElement),
      new File(["\x89PNG"], "Directorio 2026.png", { type: "image/png" }),
    );
    await expect(await canvas.findByText(/La gestión 2024 está cerrada/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Enviar de nuevo" })).toBeNull();
    // What the record holds is still what is seen.
    await expect(canvas.getByText("Directorio 2024.jpg")).toBeVisible();
  },
};

export const SeCortoLaConexion: Story = {
  render: function Render() {
    const [upload] = useState(conUnCorte);
    return <Directorio upload={upload} />;
  },
  play: async ({ canvasElement }) => {
    pedidos.length = 0;
    const canvas = within(canvasElement);
    await canvas.findByText("Directorio 2024.jpg");
    await userEvent.upload(
      input(canvasElement),
      new File(["\x89PNG"], "Directorio 2026.png", { type: "image/png" }),
    );
    // The file was not at fault: the same one goes again, with a link of its own.
    await userEvent.click(await canvas.findByRole("button", { name: "Enviar de nuevo" }));
    await canvas.findByRole("button", { name: "Quitar" });
    await expect(canvas.getByText("Directorio 2026.png")).toBeVisible();
    await expect(pedidos).toEqual([
      "Organo/o1/foto: Directorio 2026.png",
      "Organo/o1/foto: Directorio 2026.png",
    ]);
  },
};

/** En un campo vacío, el que no llegó se ve por su nombre: se manda de nuevo o se quita. */
export const ElQueNoLlegoSeQuita: Story = {
  render: () => (
    <Directorio upload={elAnioEstaCerrado}>
      <SuMensaje />
    </Directorio>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("Nada pendiente");
    await userEvent.upload(
      input(canvasElement),
      new File(["OggS"], "Saludo.ogg", { type: "audio/ogg" }),
    );
    await expect(await canvas.findByText(/La gestión 2024 está cerrada/)).toBeVisible();
    await expect(canvas.getByText("Saludo.ogg")).toBeVisible();
    // No está en el registro, y tampoco se deja atrás sin decirlo.
    await expect(canvas.getByText("mensaje: null")).toBeVisible();
    await expect(await canvas.findByText("Falta algo por guardar")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Quitar" }));
    await expect(await canvas.findByText("Nada pendiente")).toBeVisible();
    await expect(canvas.queryByText("Saludo.ogg")).toBeNull();
    await expect(canvas.queryByText(/está cerrada/)).toBeNull();
  },
};
