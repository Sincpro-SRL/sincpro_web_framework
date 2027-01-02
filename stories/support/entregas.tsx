import {
  defineMeta,
  field,
  memoryTransport,
  type ResourceRef,
  restOperations,
  TransportError,
} from "@sincpro/client-framework";
import type { StoredFileValue } from "@sincpro/client-framework/fields";
import type { Uploads } from "@sincpro/client-framework/files";
import type { Uploaded } from "@sincpro/client-framework/server";
import type { AnyRecord } from "@sincpro/criteria";
import { useWorkspace, type ViewProps } from "@sincpro/web-composer";
import { EntityRecord, entityView, UserWorkspace } from "@sincpro/web-framework";
import { useEffect, useMemo } from "react";
import { within } from "storybook/test";

import { metasOfTables, restEntity } from "./entidad";

/** Las entregas de un almacén y su servicio: cada una con sus fotos y sus papeles, varios de
 *  cada uno (`list[StoredFile]`). Historias 126 y 127. */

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

const entregaMeta = defineMeta({
  aggregate: "Entrega",
  identity: "id",
  display: "guia",
  fields: {
    id: field.text({ label: "ID", readonly: true }),
    guia: field.text({ label: "Guía" }),
    fotos: field.embedded(archivoMeta, { label: "Fotos", many: true, widget: "image" }),
    papeles: field.embedded(archivoMeta, { label: "Papeles", many: true, widget: "file" }),
    version: field.integer({ label: "Versión", readonly: true }),
  },
});

const cajaMeta = defineMeta({
  aggregate: "Caja",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    contenido: field.text({ label: "Contenido" }),
  },
});

/** Un reclamo se llama por el código que le pone quien lo escribe. */
const reclamoMeta = defineMeta({
  aggregate: "Reclamo",
  identity: "codigo",
  display: "codigo",
  fields: {
    codigo: field.text({ label: "Código" }),
    motivo: field.text({ label: "Motivo" }),
    cajas: field.one2many(
      "Caja",
      { identifiedBy: "reclamo_id", definition: cajaMeta },
      { label: "Cajas" },
    ),
    fotos: field.embedded(archivoMeta, { label: "Fotos", many: true, widget: "image" }),
  },
});

/** Un acta se firma al crearla: después no se toca. */
const actaMeta = { ...reclamoMeta, aggregate: "Acta" };

const dibujo = (name: string, color: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480"><rect width="640" height="480" fill="${color}"/><text x="40" y="250" font-size="44" fill="white">${name}</text></svg>`,
  )}`;

const guardado = (name: string, color: string): StoredFileValue => ({
  key: `entregas/${name}`,
  name,
  content_type: "image/svg+xml",
  size: 180_000,
  url: dibujo(name, color),
});

export const PORTON = guardado("Portón.svg", "steelblue");
export const CAJA = guardado("Caja golpeada.svg", "indianred");
export const SELLO = guardado("Sello.svg", "seagreen");

const TABLES = {
  "/entregas": {
    meta: entregaMeta,
    rows: [
      { id: "e1", guia: "GR-0418", fotos: [PORTON, CAJA, SELLO], papeles: [], version: 1 },
      { id: "e2", guia: "GR-0419", fotos: [], papeles: [], version: 1 },
    ] as AnyRecord[],
  },
  "/reclamos": { meta: reclamoMeta, rows: [] as AnyRecord[] },
  "/actas": { meta: actaMeta, rows: [] as AnyRecord[] },
};

export const entregas = restEntity("almacen:entrega", {
  list: "/entregas",
  edit: "PUT /entregas/{id}",
});
const reclamos = restEntity("almacen:reclamo", {
  list: "/reclamos",
  create: "POST /reclamos",
  edit: "PUT /reclamos/{id}",
});
const actas = restEntity("almacen:acta", { list: "/actas", create: "POST /actas" });

/** Lo que el servicio hace con cada subida: esperar, rechazarla, cortarse. */
type Llegada = (link: string, file: Blob) => Promise<void> | void;

/** El servicio, y lo que se le pidió: qué se subió y qué quedó guardado en cada registro. */
export function servicio({
  llegada = () => undefined,
  guarda = () => undefined,
  poneSolo = false,
}: {
  llegada?: Llegada;
  /** Lo que hace con cada guardado antes de anotarlo: esperar, rechazarlo. */
  guarda?: () => Promise<void> | void;
  /** Al llegar un archivo lo pone en el registro él mismo, sin esperar el guardado. */
  poneSolo?: boolean;
} = {}) {
  const tables = structuredClone(TABLES);
  const subidos = new Map<string, StoredFileValue>();
  const guardados: AnyRecord[] = [];
  const uploads: Uploads = {
    publish: async (file, { entity }) => {
      const id = `up-${subidos.size + 1}`;
      const suyo = {
        key: `entregas/${id}`,
        name: file.name,
        content_type: file.type,
        size: file.size,
      };
      subidos.set(id, { ...suyo, url: dibujo(file.name, "slategray") });
      if (poneSolo) return { link: `/files/uploads/${id}` };
      // El acta se crea con un Command de la aplicación, que nombra la subida; lo demás se guarda
      // con el `Edit` del framework, que recibe el archivo como el registro lo va a tener.
      return { link: `/files/uploads/${id}`, value: entity === "Acta" ? id : suyo };
    },
  };
  const upload = async (link: string, file: Blob): Promise<Uploaded> => {
    await llegada(link, file);
    if (poneSolo) {
      const row = tables["/entregas"].rows.find(({ id }) => id === "e1")!;
      row["fotos"] = [...(row["fotos"] as unknown[]), subidos.get(link.split("/").at(-1)!)];
      row["version"] = Number(row["version"]) + 1;
    }
    return { key: link, size: file.size, content_type: file.type };
  };
  /** Cada subida —por su id o por su clave—, el archivo que llegó con ella y dónde se ve. */
  const llegado = (one: unknown) =>
    [...subidos].find(
      ([id, { key }]) => id === one || key === (one as { key?: string } | null)?.key,
    )?.[1] ?? one;
  const conSusArchivos = (values: AnyRecord): AnyRecord =>
    Object.fromEntries(
      Object.entries(values).map(([name, value]) => [
        name,
        Array.isArray(value) ? value.map(llegado) : value,
      ]),
    );
  const handle = async (method: string, route: string, body: unknown) => {
    await guarda();
    const [, tabla, clave] = route.split("/");
    const rows: AnyRecord[] = tables[`/${tabla}` as keyof typeof TABLES].rows;
    if (method === "POST") {
      const nuevo = structuredClone(body as AnyRecord);
      guardados.push(nuevo);
      rows.push({ ...conSusArchivos(nuevo), version: 1 });
      return { codigo: nuevo["codigo"] };
    }
    const { values, origin_version } = body as { values: AnyRecord; origin_version?: number };
    // Una nueva nace con el id que le dio la pantalla.
    const nueva = {
      id: clave,
      guia: "",
      fotos: [],
      papeles: [],
      version: 0,
    };
    const row =
      rows.find(({ id, codigo }) => (id ?? codigo) === clave) ?? rows[rows.push(nueva) - 1]!;
    if ((origin_version ?? 0) !== row["version"])
      throw new TransportError(route, 409, {
        kind: "conflict",
        reason: "STALE_AGGREGATE",
        next_step: "refresh_and_retry",
        retryable: false,
        errors: [],
        extensions: {},
      });
    // `Edit` lee cada archivo como `StoredFile`: el id de una subida no es uno.
    for (const [name, value] of Object.entries(values))
      if (Array.isArray(value) && value.some((one) => typeof one === "string"))
        throw new TransportError(route, 422, {
          kind: "invalid",
          reason: "INVALID_VALUE",
          detail: `Entrega.${name}: Input should be a valid dictionary or instance of StoredFile`,
          next_step: "fix_request",
          retryable: false,
          errors: [],
          extensions: {},
        });
    guardados.push(structuredClone(values));
    const version = Number(row["version"]) + 1;
    return { entrega: { ...Object.assign(row, conSusArchivos(values), { version }) } };
  };
  return { tables, uploads, upload, handle, guardados };
}

export type Servicio = ReturnType<typeof servicio>;

/** Las entregas llegan de a muchas: guardada una, la siguiente. */
const Entrega = (props: ViewProps) => (
  <EntityRecord {...props} entity={entregas} saveAndNew />
);

export function App({ de, abre }: { de: Servicio; abre: ResourceRef }) {
  const { operations, transport } = useMemo(() => {
    const memoria = memoryTransport(de.tables, { handle: de.handle, upload: de.upload });
    return { transport: memoria, operations: restOperations(memoria) };
  }, [de]);
  const views = useMemo(
    () => [
      entityView(entregas, { operations, name: "Entregas", record: Entrega }),
      entityView(reclamos, { operations, name: "Reclamos" }),
      entityView(actas, { operations, name: "Actas" }),
    ],
    [operations],
  );
  const workspace = useWorkspace();
  useEffect(() => {
    workspace.push(abre);
  }, [workspace, abre]);
  return (
    <UserWorkspace
      workspace={workspace}
      operations={operations}
      transport={transport}
      uploads={de.uploads}
      views={views}
      entities={[entregas, reclamos, actas]}
      metas={metasOfTables(de.tables)}
    />
  );
}

export const CON_FOTOS = entregas.ref("e1");
export const SIN_FOTOS = entregas.ref("e2");
export const LISTA = entregas.ref();
export const NUEVA = entregas.newRef();
export const RECLAMO_NUEVO = reclamos.newRef();
export const ACTA_NUEVA = actas.newRef();

/** Una tanda de la cámara: `IMG_1.png`, `IMG_2.png`… */
export const tanda = (cuantas: number) =>
  Array.from(
    { length: cuantas },
    (_, at) => new File(["\x89PNG"], `IMG_${at + 1}.png`, { type: "image/png" }),
  );

export const input = (root: HTMLElement) => {
  const found = root.querySelector<HTMLInputElement>('input[type="file"]');
  if (found === null) throw new Error("no hay dónde dar un archivo");
  return found;
};
type Canvas = ReturnType<typeof within>;
export const filas = (canvas: Canvas) =>
  within(canvas.getByRole("list", { name: "Fotos" })).getAllByRole("listitem");
/** Los nombres, en el orden en que se ven. */
export const nombres = (canvas: Canvas) =>
  filas(canvas).map((una) => within(una).getByText(/\.(svg|png|pdf)$/).textContent);
export const filaDe = (canvas: Canvas, name: string) =>
  within(filas(canvas).find((una) => within(una).queryByText(name) !== null)!);
