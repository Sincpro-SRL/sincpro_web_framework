import {
  defineMeta,
  field,
  memoryTransport,
  type ResourceRef,
  restOperations,
  TransportError,
  type Uploaded,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { useWorkspace } from "@sincpro/web-composer";
import {
  entityView,
  SincproApp,
  type StoredFileValue,
  type Uploads,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables, restEntity } from "./support/entidad";

const meta: Meta = {
  title: "Casos de uso/126 · Las fotos de una entrega",
  parameters: {
    docs: {
      description: {
        component:
          "Un camión llega con dos cajas golpeadas: diez fotos, la guía y la factura, todo del mismo registro. sincpro_framework lo publica como el mismo campo de un archivo, pero **varios** (`list[StoredFile]`, `many`), y se dibujaba como una tabla de líneas para escribir a mano la clave de cada uno. Ahora se **suelta, se elige o se saca la tanda entera**: suben de a tres, cada una con su progreso; la que el servicio no acepta dice por qué y no frena a las demás, y la que se cortó se reintenta. Quedan **en el orden en que se dieron**, llegue la que llegue primero. Se miran una tras otra sin cerrar la ventana, se quitan con vuelta atrás, y el registro las guarda como cualquier campo. En la lista se ve la primera y cuántas más hay. `RecordField file={{ layout, camera, microphone, accept, max }}` dice cómo se piden.",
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

const entregaMeta = defineMeta({
  aggregate: "Entrega",
  identity: "id",
  display: "guia",
  fields: {
    id: field.text({ label: "ID", readonly: true }),
    guia: field.text({ label: "Guía" }),
    fotos: {
      ...field.embedded(archivoMeta, { label: "Fotos", many: true }),
      widget: "image",
    },
    papeles: {
      ...field.embedded(archivoMeta, { label: "Papeles", many: true }),
      widget: "file",
    },
  },
});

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

const PORTON = guardado("Portón.svg", "steelblue");
const CAJA = guardado("Caja golpeada.svg", "indianred");
const SELLO = guardado("Sello.svg", "seagreen");

const TABLES = {
  "/entregas": {
    meta: entregaMeta,
    rows: [
      { id: "e1", guia: "GR-0418", fotos: [PORTON, CAJA, SELLO], papeles: [] },
      { id: "e2", guia: "GR-0419", fotos: [], papeles: [] },
    ] as AnyRecord[],
  },
};

const entregas = restEntity("almacen:entrega", {
  list: "/entregas",
  edit: "PUT /entregas/{id}",
});

/** Lo que el servicio hace con cada subida: esperar, rechazarla, cortarse. */
type Llegada = (link: string, file: Blob) => Promise<void> | void;

/** El servicio, y lo que se le pidió: qué se subió y qué quedó guardado en cada registro. */
function servicio(llegada: Llegada = () => undefined) {
  const tables = structuredClone(TABLES);
  const subidos = new Map<string, StoredFileValue>();
  const guardados: AnyRecord[] = [];
  const uploads: Uploads = {
    publish: async (file) => {
      const id = `up-${subidos.size + 1}`;
      subidos.set(id, {
        key: `entregas/${id}`,
        name: file.name,
        content_type: file.type,
        size: file.size,
        url: dibujo(file.name, "slategray"),
      });
      return { link: `/files/uploads/${id}`, value: id };
    },
  };
  const upload = async (link: string, file: Blob): Promise<Uploaded> => {
    await llegada(link, file);
    return { key: link, size: file.size, content_type: file.type };
  };
  // El Command del guardado nombra las que ya estaban y el id de cada una nueva.
  const handle = (_method: string, route: string, body: unknown) => {
    const { values } = body as { values: AnyRecord };
    guardados.push(structuredClone(values));
    const { rows } = tables["/entregas"];
    // Una nueva nace con el id que le dio la pantalla.
    const nueva = { id: route.split("/").at(-1), guia: "", fotos: [], papeles: [] };
    const row = rows.find(({ id }) => id === nueva.id) ?? rows[rows.push(nueva) - 1]!;
    const listas = Object.entries(values).map(([name, value]) => [
      name,
      Array.isArray(value)
        ? value.map((one) => (typeof one === "string" ? subidos.get(one) : one))
        : value,
    ]);
    return { entrega: Object.assign(row, Object.fromEntries(listas)) };
  };
  return { tables, uploads, upload, handle, guardados };
}

type Servicio = ReturnType<typeof servicio>;

function App({ de, abre }: { de: Servicio; abre: ResourceRef }) {
  const { operations, transport } = useMemo(() => {
    const memoria = memoryTransport(de.tables, { handle: de.handle, upload: de.upload });
    return { transport: memoria, operations: restOperations(memoria) };
  }, [de]);
  const views = useMemo(
    () => [entityView(entregas, { operations, name: "Entregas" })],
    [operations],
  );
  const workspace = useWorkspace();
  useEffect(() => {
    workspace.push(abre);
  }, [workspace, abre]);
  return (
    <SincproApp
      workspace={workspace}
      operations={operations}
      transport={transport}
      uploads={de.uploads}
      views={views}
      entities={[entregas]}
      metas={metasOfTables(de.tables)}
    />
  );
}

const CON_FOTOS = entregas.ref("e1");
const SIN_FOTOS = entregas.ref("e2");
const LISTA = entregas.ref();
const NUEVA = entregas.newRef();

/** Una tanda de la cámara: `IMG_1.png`, `IMG_2.png`… */
const tanda = (cuantas: number) =>
  Array.from(
    { length: cuantas },
    (_, at) => new File(["\x89PNG"], `IMG_${at + 1}.png`, { type: "image/png" }),
  );

const input = (root: HTMLElement) => {
  const found = root.querySelector<HTMLInputElement>('input[type="file"]');
  if (found === null) throw new Error("no hay dónde dar un archivo");
  return found;
};
type Canvas = ReturnType<typeof within>;
const filas = (canvas: Canvas) =>
  within(canvas.getByRole("list", { name: "Fotos" })).getAllByRole("listitem");
/** Los nombres, en el orden en que se ven. */
const nombres = (canvas: Canvas) =>
  filas(canvas).map((una) => within(una).getByText(/\.(svg|png|pdf)$/).textContent);
const filaDe = (canvas: Canvas, name: string) =>
  within(filas(canvas).find((una) => within(una).queryByText(name) !== null)!);

const enCamino = new Map<string, () => void>();
const enOrden = (link: string) =>
  new Promise<void>((llegar) => enCamino.set(link.split("/").at(-1)!, llegar));
const deTanda = servicio(enOrden);

/** Cinco de una vez, y la última llega primero: quedan como se dieron. */
export const LaTandaEntera: Story = {
  render: () => <App de={deTanda} abre={CON_FOTOS} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    await step("las que trajo se ven por su foto, no por su clave", async () => {
      await canvas.findByRole("list", { name: "Fotos" });
      await expect(nombres(canvas)).toEqual(["Portón.svg", "Caja golpeada.svg", "Sello.svg"]);
      await expect(canvas.queryByText(/entregas\//)).toBeNull();
    });
    await step("suben de a tres", async () => {
      await userEvent.upload(input(canvasElement), tanda(5));
      await expect(await canvas.findAllByRole("progressbar")).toHaveLength(5);
      await waitFor(() => expect([...enCamino.keys()]).toEqual(["up-1", "up-2", "up-3"]));
    });
    await step("llegan en cualquier orden, y quedan en el que se dieron", async () => {
      for (const id of ["up-3", "up-1", "up-2"]) enCamino.get(id)!();
      await waitFor(() => expect([...enCamino.keys()]).toHaveLength(5));
      for (const id of ["up-5", "up-4"]) enCamino.get(id)!();
      await waitFor(() => expect(canvas.queryByRole("progressbar")).toBeNull());
      await expect(nombres(canvas)).toEqual([
        "Portón.svg",
        "Caja golpeada.svg",
        "Sello.svg",
        ...[1, 2, 3, 4, 5].map((at) => `IMG_${at}.png`),
      ]);
    });
    await step(
      "se guardan con el registro: las que había y el id de cada nueva",
      async () => {
        await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
        await waitFor(() => expect(deTanda.guardados).toHaveLength(1));
        await expect(deTanda.guardados[0]).toEqual({
          fotos: [PORTON, CAJA, SELLO, "up-1", "up-2", "up-3", "up-4", "up-5"],
        });
        await waitFor(() =>
          expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull(),
        );
        await expect(nombres(canvas)).toHaveLength(8);
      },
    );
  },
};

let cortada = true;
const conFallas = servicio((link, file) => {
  if (file.type === "application/pdf")
    throw new TransportError(link, 422, {
      kind: "invalid",
      reason: "FILE_TYPE_NOT_ALLOWED",
      next_step: "fix_request",
      retryable: false,
      errors: [],
      extensions: { allowed: ["image/png", "image/jpeg"], found: file.type },
    });
  if (link.endsWith("up-1") && cortada) {
    cortada = false;
    throw new TypeError("Failed to fetch");
  }
});

/** Una que no se acepta y una que se cortó no frenan a la tercera, y cada una dice lo suyo. */
export const UnaNoSeAceptaYOtraSeCorta: Story = {
  render: () => <App de={conFallas} abre={SIN_FOTOS} />,
  play: async ({ canvasElement, step }) => {
    cortada = true;
    const canvas = within(canvasElement);
    await canvas.findByRole("tab", { name: /Fotos/ });
    const [primera, segunda] = tanda(2) as [File, File];
    const pdf = new File(["%PDF-1.7"], "Factura.pdf", { type: "application/pdf" });
    await userEvent.upload(input(canvasElement), [primera, pdf, segunda], {
      applyAccept: false,
    });
    await step("cada una dice lo suyo", async () => {
      await expect(
        await canvas.findByText(
          "Este tipo de archivo no se acepta (se acepta image/png, image/jpeg).",
        ),
      ).toBeVisible();
      await waitFor(() => expect(canvas.queryByRole("progressbar")).toBeNull());
      await expect(nombres(canvas)).toEqual(["IMG_2.png", "IMG_1.png", "Factura.pdf"]);
    });
    await step("la que se cortó se reintenta, y vuelve a su lugar", async () => {
      await userEvent.click(
        filaDe(canvas, "IMG_1.png").getByRole("button", { name: /Reintentar/ }),
      );
      await waitFor(() =>
        expect(nombres(canvas)).toEqual(["IMG_1.png", "IMG_2.png", "Factura.pdf"]),
      );
    });
    await step("la que no se acepta se saca, y no va en el guardado", async () => {
      await userEvent.click(
        filaDe(canvas, "Factura.pdf").getByRole("button", { name: /Quitar|Cancelar/ }),
      );
      await waitFor(() => expect(nombres(canvas)).toEqual(["IMG_1.png", "IMG_2.png"]));
      await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
      await waitFor(() => expect(conFallas.guardados).toHaveLength(1));
      await expect(conFallas.guardados[0]?.["fotos"]).toHaveLength(2);
    });
  },
};

const deQuitar = servicio();

/** Quitar no pregunta: se deshace. Y hasta que se guarda, «Descartar» la trae. */
export const QuitarYVolverAtras: Story = {
  render: () => <App de={deQuitar} abre={CON_FOTOS} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    const quitar = () =>
      userEvent.click(
        filaDe(canvas, "Caja golpeada.svg").getByRole("button", { name: /Quitar/ }),
      );
    await canvas.findByRole("list", { name: "Fotos" });
    await quitar();
    await waitFor(() => expect(nombres(canvas)).toEqual(["Portón.svg", "Sello.svg"]));
    await userEvent.click(await pagina.findByRole("button", { name: "Deshacer" }));
    await waitFor(() =>
      expect(nombres(canvas)).toEqual(["Portón.svg", "Caja golpeada.svg", "Sello.svg"]),
    );
    // Todo quedó como estaba: no hay nada que guardar.
    await expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull();
    await quitar();
    await userEvent.click(await canvas.findByRole("button", { name: "Descartar" }));
    await waitFor(() => expect(nombres(canvas)).toHaveLength(3));
    // El aviso sigue ahí, y ya no hay nada que deshacer: no la pone dos veces.
    await userEvent.click(
      (await pagina.findAllByRole("button", { name: "Deshacer" })).at(-1)!,
    );
    await new Promise((listo) => setTimeout(listo, 100));
    await expect(nombres(canvas)).toHaveLength(3);
    await expect(deQuitar.guardados).toEqual([]);
  },
};

const deMirar = servicio();

/** En la lista, la primera y cuántas más; al abrirla se pasa por todas. */
export const EnLaLista: Story = {
  render: () => <App de={deMirar} abre={LISTA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    const fila = within(await canvas.findByRole("row", { name: /GR-0418/ }));
    await expect(fila.getByText("+2")).toBeVisible();
    await userEvent.click(fila.getByRole("button", { name: "Portón.svg" }));
    await expect(await pagina.findByText("1 / 3")).toBeInTheDocument();
    await userEvent.click(pagina.getByRole("button", { name: /Archivo siguiente/ }));
    const ventana = await pagina.findByRole("dialog", { name: "Caja golpeada.svg" });
    await waitFor(() => expect(within(ventana).getByText("2 / 3")).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(pagina.queryByRole("dialog")).toBeNull());
    // Mirar una foto no abrió el registro.
    await expect(canvas.getByRole("row", { name: /GR-0419/ })).toBeVisible();
  },
};

const queEsperan = new Map<string, () => void>();
const deEsperar = servicio(
  (link) => new Promise<void>((llegar) => queEsperan.set(link.split("/").at(-1)!, llegar)),
);

/** Mirar los papeles no corta las fotos que están subiendo, y guardar las espera a todas. */
export const OtraPestanaNoLasCorta: Story = {
  render: () => <App de={deEsperar} abre={SIN_FOTOS} />,
  play: async ({ canvasElement, step }) => {
    queEsperan.clear();
    const canvas = within(canvasElement);
    await canvas.findByRole("tab", { name: /Fotos/ });
    await userEvent.upload(input(canvasElement), tanda(3));
    await waitFor(() => expect(queEsperan.size).toBe(3));
    await step("en otra pestaña siguen subiendo", async () => {
      await userEvent.click(canvas.getByRole("tab", { name: /Papeles/ }));
      // Lo que sube es de las fotos: no aparece entre los papeles.
      await expect(canvas.queryAllByRole("progressbar")).toEqual([]);
      queEsperan.get("up-1")!();
      await userEvent.click(await canvas.findByRole("tab", { name: /Fotos/ }));
      await waitFor(() => expect(canvas.getAllByRole("progressbar")).toHaveLength(2));
      await expect(nombres(canvas)).toEqual(["IMG_1.png", "IMG_2.png", "IMG_3.png"]);
    });
    await step("el guardado espera, y la que se quita ya no se espera", async () => {
      await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
      await canvas.findByRole("button", { name: "Guardando…" });
      await userEvent.click(
        filaDe(canvas, "IMG_2.png").getByRole("button", { name: /Quitar|Cancelar/ }),
      );
      queEsperan.get("up-3")!();
      queEsperan.get("up-2")!();
      await waitFor(() => expect(deEsperar.guardados).toEqual([{ fotos: ["up-1", "up-3"] }]));
    });
  },
};

const deNacer = servicio();

/** Se da de alta con las fotos en la mano: no hay que guardarla vacía para poder ponerlas. */
export const UnaEntregaNueva: Story = {
  render: () => <App de={deNacer} abre={NUEVA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: "Guía" }), "GR-0420");
    await expect(canvas.getByRole("tab", { name: /Fotos/ })).toBeVisible();
    await userEvent.upload(input(canvasElement), tanda(2));
    await waitFor(() => expect(nombres(canvas)).toEqual(["IMG_1.png", "IMG_2.png"]));
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(deNacer.guardados.at(-1)).toMatchObject({
        guia: "GR-0420",
        fotos: ["up-1", "up-2"],
      }),
    );
    await canvas.findByRole("heading", { level: 1, name: "GR-0420" });
    await waitFor(() => expect(nombres(canvas)).toEqual(["IMG_1.png", "IMG_2.png"]));
  },
};
