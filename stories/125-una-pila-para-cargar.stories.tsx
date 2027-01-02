import {
  memoryTransport,
  type ResourceRef,
  restOperations,
  TransportError,
} from "@sincpro/client-framework";
import type { Transport } from "@sincpro/client-framework/server";
import type { AnyRecord } from "@sincpro/criteria";
import { useWorkspace, type ViewProps } from "@sincpro/web-composer";
import { EntityList, EntityRecord, entityView, UserWorkspace } from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentType, useEffect, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { compuerta } from "./support/compuerta";
import { metasOfTables } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import { clientes, type Factura, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/125 · Una pila para cargar",
  parameters: {
    docs: {
      description: {
        component:
          "Treinta comprobantes sobre el escritorio, y para cada uno había que guardar, volver a la lista y apretar «Nuevo». **`saveAndNew`** pone «Guardar y nuevo» al lado de «Guardar» mientras el registro no existe: guarda éste, dice cuál fue —con «Abrir» por si había algo más que hacerle— y deja el siguiente en su lugar, con el cursor en lo primero que falta escribir, como la primera al abrirse. Una función dice con qué empieza el siguiente a partir del que se guardó: `(factura) => ({ customer_id: factura.customer_id })`. Lo que trae de la anterior nunca es cuál era: ni su número ni su versión, aunque la función los devuelva; y si la función falla, la que se guardó ya está guardada y se dice. Con la tecla, el monto en el que quedó el cursor entra como si se hubiera salido de él. Lo que el servidor rechaza se queda como estaba, y un registro que otro campo pidió no lo ofrece: ahí se espera ése, no una pila.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const CAMPOS = ["customer_id", "payment", "discount", "notes"] as const;

/** Del mismo cliente suele haber varias seguidas: la siguiente ya lo trae. */
const delMismoCliente = ({ customer_id }: Factura) => ({ customer_id });

function Ficha(props: ViewProps) {
  return (
    <EntityRecord {...props} entity={facturas} fields={CAMPOS} saveAndNew={delMismoCliente} />
  );
}

/** La función de la aplicación lee algo que la respuesta no trae. */
const ConUnaFuncionQueFalla = (props: ViewProps) => (
  <EntityRecord
    {...props}
    entity={facturas}
    fields={CAMPOS}
    saveAndNew={(una) => ({ notes: una.lines!.items[0]!.product })}
  />
);

/** La lista de clientes con un botón que pide una factura, como lo hace un campo. */
function Clientes({ api }: ViewProps) {
  return (
    <>
      <Button onClick={() => api.pick(facturas.newRef(), () => undefined, { to: "modal" })}>
        Pedir una factura
      </Button>
      <EntityList entity={clientes} api={api} title="Clientes" />
    </>
  );
}

const escrituras = compuerta();
/** Lo que se mandó a crear, una por factura. */
const creadas: AnyRecord[] = [];

const SIN_CREDITO = {
  status: 422,
  kind: "invalid" as const,
  reason: "VALIDATION",
  title: "La factura no se creó",
  errors: [{ pointer: "/customer_id", detail: "El cliente no tiene crédito." }],
  extensions: {},
  retryable: false,
  next_step: "fix_request" as const,
};

function App({
  abre,
  rechaza = false,
  ficha = Ficha,
}: {
  abre: ResourceRef;
  rechaza?: boolean;
  ficha?: ComponentType<ViewProps>;
}) {
  const servidor = useMemo(servidorVentas, []);
  const operations = useMemo(() => {
    const memoria = memoryTransport(servidor.tables, { handle: servidor.handle });
    const send: Transport["send"] = async (method, path, ...rest) => {
      if (method === "POST" && path === "/facturas") {
        await escrituras.pasar();
        if (rechaza) throw new TransportError(path, 422, SIN_CREDITO);
        creadas.push(rest[0] as AnyRecord);
      }
      return memoria.send(method, path, ...rest);
    };
    return restOperations({ ...memoria, send });
  }, [servidor, rechaza]);
  const views = useMemo(
    () => [
      entityView(facturas, { operations, name: "Facturas", record: ficha }),
      entityView(clientes, { operations, name: "Clientes", list: Clientes }),
    ],
    [operations, ficha],
  );
  const workspace = useWorkspace();
  useEffect(() => {
    workspace.push(abre);
  }, [workspace, abre]);
  return (
    <UserWorkspace
      workspace={workspace}
      operations={operations}
      views={views}
      entities={[facturas, clientes]}
      metas={metasOfTables(servidor.tables)}
    />
  );
}

const TELEFONO = {
  viewport: {
    options: {
      telefono: { name: "Teléfono", styles: { width: "390px", height: "844px" } },
    },
  },
};
const NUEVA = facturas.newRef();
const UNA_QUE_EXISTE = facturas.ref("F-2026-0064");
const LISTA_DE_CLIENTES = clientes.ref();

/** El botón que se ve: en un teléfono hay otro, escondido en el escritorio. */
const visible = (canvas: ReturnType<typeof within>, name: string) =>
  canvas
    .queryAllByRole("button", { name })
    .find((one: HTMLElement) => one.offsetParent !== null);
const cliente = (canvas: ReturnType<typeof within>) =>
  canvas.findByRole("combobox", { name: /Cliente/ });
const notas = (canvas: ReturnType<typeof within>) =>
  canvas.findByRole("textbox", { name: /^Nota/ });

/** «Guardar y nuevo» con su tecla, donde esté el cursor. */
async function conLaTecla(canvas: ReturnType<typeof within>) {
  const teclas = visible(canvas, "Guardar y nuevo")!.getAttribute("aria-keyshortcuts")!;
  const [mando] = teclas.split("+");
  await userEvent.keyboard(`{${mando!}>}{Shift>}s{/Shift}{/${mando!}}`);
}

/** Una nueva espera con el cursor en «Cliente», y su lista cerrada: se abre al escribir. */
async function esperaEnElCliente(canvas: ReturnType<typeof within>) {
  await waitFor(async () => expect(await cliente(canvas)).toHaveFocus());
  await expect(within(document.body).queryByRole("listbox")).toBeNull();
}

async function elegir(canvasElement: HTMLElement, nombre: RegExp) {
  await userEvent.click(await cliente(within(canvasElement)));
  await userEvent.click(
    await within(canvasElement.ownerDocument.body).findByRole("option", { name: nombre }),
  );
}

export const UnaTrasOtra: Story = {
  render: () => <App abre={NUEVA} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    await step("la primera se guarda y dice cuál fue", async () => {
      await esperaEnElCliente(canvas);
      await elegir(canvasElement, /Globex Bolivia/);
      await userEvent.type(await notas(canvas), "La primera");
      await userEvent.click(visible(canvas, "Guardar y nuevo")!);
      await expect(await pagina.findByText("Guardado · F-2026-0065")).toBeVisible();
    });
    await step("la siguiente está en su lugar, limpia y con el mismo cliente", async () => {
      await expect(canvas.getByRole("heading", { level: 1 })).toHaveTextContent(/nuevo/);
      await expect(await notas(canvas)).toHaveValue("");
      await expect(await cliente(canvas)).toHaveValue("Globex Bolivia");
      // El cursor, en lo primero que falta: el cliente y la forma de pago ya están.
      await waitFor(async () => expect(await notas(canvas)).toHaveFocus());
      // Lo que trae de la anterior no lo escribió nadie: no hay nada que guardar todavía.
      await expect(visible(canvas, "Guardar")).toBeUndefined();
    });
    await step("y se guarda sin soltar el teclado", async () => {
      await userEvent.type(await notas(canvas), "La segunda");
      await conLaTecla(canvas);
      await expect(await pagina.findByText("Guardado · F-2026-0066")).toBeVisible();
      // El aviso es uno: el de la anterior dejó su lugar.
      await waitFor(() => expect(pagina.queryByText("Guardado · F-2026-0065")).toBeNull());
      await waitFor(async () => expect(await notas(canvas)).toHaveValue(""));
    });
    await step("«Abrir» lleva a la que se guardó", async () => {
      await userEvent.click(pagina.getByRole("button", { name: "Abrir" }));
      await expect(
        await canvas.findByRole("heading", { level: 1, name: "F-2026-0066" }),
      ).toBeVisible();
      await expect(await notas(canvas)).toHaveValue("La segunda");
      // Una que ya existe no tiene siguiente.
      await userEvent.type(await notas(canvas), " bis");
      await expect(visible(canvas, "Guardar")).toBeVisible();
      await expect(visible(canvas, "Guardar y nuevo")).toBeUndefined();
    });
  },
};

export const LoRechazadoSeQueda: Story = {
  render: () => <App abre={NUEVA} rechaza />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await elegir(canvasElement, /Globex Bolivia/);
    await userEvent.type(await notas(canvas), "A crédito");
    await userEvent.click(visible(canvas, "Guardar y nuevo")!);
    // Nada empezó de nuevo: lo escrito sigue y el campo dice qué pasó.
    await expect(
      (await canvas.findAllByText("El cliente no tiene crédito."))[0],
    ).toBeVisible();
    await expect(await notas(canvas)).toHaveValue("A crédito");
    await expect(visible(canvas, "Guardar y nuevo")).toBeEnabled();
  },
};

export const LoEscritoMientrasSeGuardaba: Story = {
  render: () => <App abre={NUEVA} />,
  beforeEach: () => {
    escrituras.cerrar();
    return () => escrituras.abrir();
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await elegir(canvasElement, /Globex Bolivia/);
    await userEvent.type(await notas(canvas), "Uno");
    await userEvent.click(visible(canvas, "Guardar y nuevo")!);
    await waitFor(() => expect(escrituras.esperando()).toBe(1));
    await userEvent.type(await notas(canvas), " y algo más");
    await userEvent.tab();
    escrituras.abrir();
    // Es de la que se guardó: se queda en ella, sin guardar, y no pasa a la siguiente.
    await expect(
      await canvas.findByRole("heading", { level: 1, name: "F-2026-0065" }),
    ).toBeVisible();
    await expect(await notas(canvas)).toHaveValue("Uno y algo más");
    await expect(visible(canvas, "Guardar")).toBeEnabled();
  },
};

export const LaQuePidioUnCampo: Story = {
  render: () => <App abre={LISTA_DE_CLIENTES} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("button", { name: "Pedir una factura" }));
    const ventana = within(await pagina.findByRole("dialog"));
    await userEvent.type(await notas(ventana), "Una sola");
    await waitFor(() => expect(visible(ventana, "Guardar")).toBeVisible());
    await expect(visible(ventana, "Guardar y nuevo")).toBeUndefined();
  },
};

/** Un número se da cuando se sale de él, y la tecla no sale de ningún lado: entra igual. */
export const ElMontoEscritoAlFinal: Story = {
  render: () => <App abre={NUEVA} />,
  beforeEach: () => void (creadas.length = 0),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const descuento = () => canvas.findByRole("textbox", { name: /^Descuento/ });
    await elegir(canvasElement, /Globex Bolivia/);
    await userEvent.type(await notas(canvas), "Con descuento");
    await userEvent.clear(await descuento());
    await userEvent.type(await descuento(), "15");
    await conLaTecla(canvas);
    await waitFor(() => expect(creadas).toHaveLength(1));
    await expect(creadas[0]).toMatchObject({ notes: "Con descuento", discount: "15" });
    // Y no queda escrito en la caja de la siguiente.
    await waitFor(async () => expect(await notas(canvas)).toHaveValue(""));
    await expect(await descuento()).not.toHaveValue("15");
  },
};

/** Dónde quedaría el cursor, dado el tiempo que tarda en llegar. */
async function cursorEnLaFicha(canvasElement: HTMLElement) {
  await notas(within(canvasElement));
  await new Promise((listo) => setTimeout(listo, 300));
  return canvasElement.querySelector("article :focus");
}

/** Una que ya existe se abre para mirarla: lo que se teclea de paso no la cambia. */
export const UnaQueExisteSeMira: Story = {
  render: () => <App abre={UNA_QUE_EXISTE} />,
  play: async ({ canvasElement }) => {
    await expect(await cursorEnLaFicha(canvasElement)).toBeNull();
  },
};

/** En un teléfono el cursor trae el teclado, y tapa media ficha: lo pone la persona. */
export const EnElTelefono: Story = {
  parameters: TELEFONO,
  globals: { viewport: { value: "telefono", isRotated: false } },
  render: () => <App abre={NUEVA} />,
  play: async ({ canvasElement }) => {
    await expect(await cursorEnLaFicha(canvasElement)).toBeNull();
  },
};

/** La factura se guardó: que la función falle es de la aplicación, y no invita a guardar otra vez. */
export const SiLaFuncionFalla: Story = {
  render: () => <App abre={NUEVA} ficha={ConUnaFuncionQueFalla} />,
  play: async ({ canvasElement }) => {
    creadas.length = 0;
    // El error llega a quien los reporta, y acá se lo atiende: es el que se espera.
    const llegados: unknown[] = [];
    const atender = (evento: PromiseRejectionEvent) => {
      evento.preventDefault();
      evento.stopImmediatePropagation();
      llegados.push(evento.reason);
    };
    window.addEventListener("unhandledrejection", atender, { capture: true });
    try {
      const canvas = within(canvasElement);
      const pagina = within(canvasElement.ownerDocument.body);
      await elegir(canvasElement, /Globex Bolivia/);
      await userEvent.type(await notas(canvas), "Una sola vez");
      await userEvent.click(visible(canvas, "Guardar y nuevo")!);
      await expect(await pagina.findByText("Guardado · F-2026-0065")).toBeVisible();
      await esperaEnElCliente(canvas);
      await waitFor(async () => expect(await notas(canvas)).toHaveValue(""));
      await expect(visible(canvas, "Guardar")).toBeUndefined();
      await expect(creadas).toHaveLength(1);
      await waitFor(() => expect(llegados).toHaveLength(1));
    } finally {
      window.removeEventListener("unhandledrejection", atender, { capture: true });
    }
  },
};
