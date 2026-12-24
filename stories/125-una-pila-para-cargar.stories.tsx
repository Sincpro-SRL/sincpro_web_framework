import {
  memoryTransport,
  type ResourceRef,
  restOperations,
  type Transport,
  TransportError,
} from "@sincpro/client-framework";
import { useWorkspace, type ViewProps } from "@sincpro/web-composer";
import {
  EntityList,
  EntityRecord,
  entityView,
  SincproApp,
  useListing,
} from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useEffect, useMemo } from "react";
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
          "Treinta comprobantes sobre el escritorio, y para cada uno había que guardar, volver a la lista y apretar «Nuevo». **`saveAndNew`** pone «Guardar y nuevo» al lado de «Guardar» mientras el registro no existe: guarda éste, dice cuál fue —con «Abrir» por si había algo más que hacerle— y deja el siguiente en su lugar, con el cursor en lo primero que falta escribir. Una función dice con qué empieza el siguiente a partir del que se guardó: `(factura) => ({ customer_id: factura.customer_id })`. Lo que el servidor rechaza se queda como estaba, y un registro que otro campo pidió no lo ofrece: ahí se espera ése, no una pila.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const CAMPOS = ["customer_id", "payment", "notes"];

/** Del mismo cliente suele haber varias seguidas: la siguiente ya lo trae. */
const delMismoCliente = ({ customer_id }: Factura) => ({ customer_id });

function Ficha(props: ViewProps) {
  return (
    <EntityRecord {...props} entity={facturas} fields={CAMPOS} saveAndNew={delMismoCliente} />
  );
}

/** La lista de clientes con un botón que pide una factura, como lo hace un campo. */
function Clientes({ api }: ViewProps) {
  return (
    <>
      <Button onClick={() => api.pick(facturas.newRef(), () => undefined, { to: "modal" })}>
        Pedir una factura
      </Button>
      <EntityList listing={useListing(clientes)} api={api} title="Clientes" />
    </>
  );
}

const escrituras = compuerta();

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

function App({ abre, rechaza = false }: { abre: ResourceRef; rechaza?: boolean }) {
  const servidor = useMemo(servidorVentas, []);
  const operations = useMemo(() => {
    const memoria = memoryTransport(servidor.tables, { handle: servidor.handle });
    const send: Transport["send"] = async (method, path, ...rest) => {
      if (method === "POST" && path === "/facturas") {
        await escrituras.pasar();
        if (rechaza) throw new TransportError(path, 422, SIN_CREDITO);
      }
      return memoria.send(method, path, ...rest);
    };
    return restOperations({ ...memoria, send });
  }, [servidor, rechaza]);
  const views = useMemo(
    () => [
      entityView(facturas, { operations, name: "Facturas", record: Ficha }),
      entityView(clientes, { operations, name: "Clientes", list: Clientes }),
    ],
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
      views={views}
      entities={[facturas, clientes]}
      metas={metasOfTables(servidor.tables)}
    />
  );
}

const NUEVA = facturas.newRef();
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
      await userEvent.tab();
      const [mando] = visible(canvas, "Guardar y nuevo")!
        .getAttribute("aria-keyshortcuts")!
        .split("+");
      await userEvent.keyboard(`{${mando!}>}{Shift>}s{/Shift}{/${mando!}}`);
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
