import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  type ApplicationRoutes,
  type EntityPages,
  GlobalContext,
  ListScreen,
  RecordScreen,
  useListing,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { cuentas, servidorPersonas, socios } from "./support/personas";
import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/136 · Con tus propias rutas",
  parameters: {
    docs: {
      description: {
        component:
          "La lista y la ficha del framework en las páginas de la aplicación, con **su** enrutador y sin el espacio de trabajo: ni ventanas, ni menú, ni `UserWorkspace`. Al proveedor se le dice dónde vive cada entidad, en qué dirección está la persona y cómo se navega —`routes={{ pages, path, navigate }}`—, y cada pantalla se escribe sola: `<RecordScreen entity={facturas} />`. La ficha se abre y vuelve por esas direcciones, el nombre de una fila es un enlace de verdad, y **lo que no tiene página no se ofrece**.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const ENTIDADES = [facturas, clientes, socios, cuentas];

/** The servers of the application: sales, and people. */
const SERVIDORES = {
  ventas: () => ({
    ...servidorVentas(),
    metas: { [facturas.key]: facturaMeta, [clientes.key]: clienteMeta },
  }),
  personas: () => {
    const servidor = servidorPersonas();
    return { ...servidor, draft: undefined, metas: metasOfTables(servidor.tables) };
  },
};

const FACTURAS: EntityPages = {
  entity: facturas,
  name: "Facturas",
  list: "/facturas",
  record: "/facturas/:id",
};
const CLIENTES: EntityPages = {
  entity: clientes,
  name: "Clientes",
  list: "/clientes",
  record: "/clientes/:id",
};
const SOCIOS: EntityPages = {
  entity: socios,
  name: "Socios",
  list: "/socios",
  record: "/socios/:id",
  create: "/socios/nuevo",
};

/** The application's router. Here it is a path in the state; in yours, react-router's or Next's. */
function useEnrutador(inicio: string) {
  const [historia, setHistoria] = useState([inicio]);
  const navigate: ApplicationRoutes["navigate"] = (path, { replace = false } = {}) =>
    setHistoria((antes) => [...(replace ? antes.slice(0, -1) : antes), path]);
  return { path: historia.at(-1) ?? inicio, navigate };
}

function Facturas() {
  return (
    <ListScreen
      listing={useListing(facturas, { pageSize: 6 })}
      columns={["number", "customer", "state", "amount_total"]}
    />
  );
}

function Clientes() {
  return <ListScreen listing={useListing(clientes, { pageSize: 6 })} />;
}

/** Its invoices hang off it: the same list, under its cut. */
function UnCliente() {
  return (
    <RecordScreen
      entity={clientes}
      links={({ id, name }) => [
        {
          icon: FileText,
          label: "Sus facturas",
          list: facturas,
          where: { field: "customer_id", operator: "=", value: id },
          title: name,
        },
      ]}
    />
  );
}

function Socios() {
  return <ListScreen listing={useListing(socios, { pageSize: 6 })} />;
}

/** What each page of the application draws. */
const PAGINAS: readonly [RegExp, () => ReactNode][] = [
  [/^\/facturas$/, () => <Facturas />],
  [/^\/facturas\/.+/, () => <RecordScreen entity={facturas} />],
  [/^\/clientes$/, () => <Clientes />],
  [/^\/clientes\/.+/, () => <UnCliente />],
  [/^\/socios$/, () => <Socios />],
  [/^\/socios\/.+/, () => <RecordScreen entity={socios} />],
  [/^\/$/, () => <p className="text-meta">Esta página es de la aplicación.</p>],
];

function Aplicacion({
  inicio,
  pages,
  datos = "ventas",
  ...rutas
}: { inicio: string; datos?: keyof typeof SERVIDORES } & Pick<
  ApplicationRoutes,
  "pages" | "onUnsaved" | "onTitle"
>) {
  const servidor = useMemo(() => SERVIDORES[datos](), [datos]);
  const operations = useMemo(
    () =>
      restOperations(
        memoryTransport(servidor.tables, {
          latency: 20,
          handle: servidor.handle,
          draft: servidor.draft,
        }),
      ),
    [servidor],
  );
  const { path, navigate } = useEnrutador(inicio);
  const pagina = PAGINAS.find(([donde]) => donde.test(path.split("?")[0] ?? ""))?.[1];
  return (
    <GlobalContext
      operations={operations}
      metas={servidor.metas}
      entities={ENTIDADES}
      language="es"
      routes={{ pages, path, navigate, ...rutas }}
    >
      <div className="flex min-h-dvh flex-col bg-ground">
        <nav
          aria-label="Aplicación"
          className="flex gap-4 border-b border-line bg-surface p-3"
        >
          {[
            ["Inicio", "/"],
            ["Facturas", "/facturas"],
            ["Clientes", "/clientes"],
          ].map(([nombre, donde]) => (
            <button key={donde} type="button" onClick={() => navigate(donde ?? "/")}>
              {nombre}
            </button>
          ))}
          <output aria-label="Dirección" className="ml-auto text-meta text-muted">
            {path}
          </output>
        </nav>
        <main className="flex min-h-0 flex-1 flex-col p-4">{pagina?.()}</main>
      </div>
    </GlobalContext>
  );
}

const direccionDe = (canvasElement: HTMLElement) =>
  within(canvasElement).getByRole("status", { name: "Dirección" }).textContent;

const migas = (canvasElement: HTMLElement) =>
  within(within(canvasElement).getByRole("navigation", { name: /^Dónde está/ }));

export const DeLaListaALaFichaYDeVuelta: Story = {
  render: () => <Aplicacion inicio="/facturas" pages={[FACTURAS, CLIENTES]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const direccion = () => direccionDe(canvasElement);

    // The name of a row is a link of the browser's, to that record's page.
    const [primera, segunda] = await canvas.findAllByRole("link", { name: /^F-2026-/ });
    const numero = primera!.textContent!;
    const siguiente = segunda!.textContent!;
    await expect(primera).toHaveAttribute("href", `/facturas/${numero}`);
    await userEvent.click(primera!);
    await expect(
      await canvas.findByRole("heading", { level: 1, name: numero }),
    ).toBeVisible();
    await expect(direccion()).toContain(`/facturas/${numero}`);

    // It walks the list it was opened from, and its customer has a page too.
    await userEvent.click(canvas.getByRole("button", { name: /siguiente/i }));
    await expect(
      await canvas.findByRole("heading", { level: 1, name: siguiente }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /^Abrir/ }));
    await waitFor(() => expect(direccion()).toMatch(/^\/clientes\/C-/));
    await expect(await canvas.findByText("Ciudad")).toBeVisible();
    const cliente = canvas.getByRole("heading", { level: 1 }).textContent!;

    // Its invoices: the same page, under a cut its address carries. A reload keeps it.
    await userEvent.click(await canvas.findByRole("button", { name: /Sus facturas/ }));
    await waitFor(() => expect(direccion()).toMatch(/^\/facturas\?scope=/));
    await waitFor(() => expect(migas(canvasElement).getByText(cliente)).toBeVisible());
    const suyas = await canvas.findAllByRole("link", { name: /^F-2026-/ });
    for (const una of suyas) await expect(una.closest("tr")).toHaveTextContent(cliente);

    // Back by its crumb: the whole list's page.
    await userEvent.click(migas(canvasElement).getByRole("link", { name: "Facturas" }));
    await waitFor(() => expect(direccion()).toBe("/facturas"));
  },
};

export const UnoNuevoQuedaEnSuDireccion: Story = {
  render: () => <Aplicacion datos="personas" inicio="/socios" pages={[SOCIOS]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "Nuevo" }));
    await expect(direccionDe(canvasElement)).toBe("/socios/nuevo");
    await userEvent.type(
      await canvas.findByRole("textbox", { name: "Nombre" }),
      "Rosa Mamani",
    );
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    // Stored, the page is the record's: a reload opens it again, never an empty form.
    await waitFor(() =>
      expect(direccionDe(canvasElement)).toMatch(/^\/socios\/(?!nuevo)[\w-]+$/),
    );
    await expect(
      await canvas.findByRole("heading", { level: 1, name: "Rosa Mamani" }),
    ).toBeVisible();
  },
};

export const LoQueNoTienePaginaNoSeOfrece: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Los clientes no tienen página en esta aplicación, y las facturas no se crean desde ella: el cliente de la factura es un dato, no un enlace, y la lista no ofrece «Nuevo».",
      },
    },
  },
  render: () => <Aplicacion inicio="/facturas" pages={[FACTURAS]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const [primera] = await canvas.findAllByRole("link", { name: /^F-2026-/ });
    await expect(canvas.queryByRole("button", { name: "Nuevo" })).toBeNull();
    await userEvent.click(primera!);
    await canvas.findByRole("textbox", { name: "Nota" });
    await expect(canvas.queryByRole("button", { name: /^Abrir/ })).toBeNull();
  },
};

const preguntar = fn(() => true);
const sinGuardar = fn();
const titulo = fn();

export const LoQueNoSeGuardoSePregunta: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Con algo escrito sin guardar, salir pregunta, y la pestaña no se cierra sin avisar. Si la aplicación da `onUnsaved`, es ella quien retiene su enrutador (`useBlocker`) y el framework no pregunta.",
      },
    },
  },
  beforeEach: () => {
    const { confirm } = window;
    window.confirm = preguntar;
    preguntar.mockClear();
    titulo.mockClear();
    return () => {
      window.confirm = confirm;
    };
  },
  render: () => (
    <Aplicacion inicio="/facturas/F-2026-0007" pages={[FACTURAS]} onTitle={titulo} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const volver = () => migas(canvasElement).getByRole("link", { name: "Facturas" });
    await userEvent.type(await canvas.findByRole("textbox", { name: "Nota" }), "El lunes");
    await expect(titulo).toHaveBeenLastCalledWith("F-2026-0007");

    preguntar.mockReturnValueOnce(false);
    await userEvent.click(volver());
    await expect(preguntar).toHaveBeenCalledWith(
      "Lo que escribiste no está guardado. ¿Salir igual?",
    );
    await expect(direccionDe(canvasElement)).toBe("/facturas/F-2026-0007");
    await expect(canvas.getByRole("textbox", { name: "Nota" })).toHaveValue("El lunes");

    await userEvent.click(volver());
    await waitFor(() => expect(direccionDe(canvasElement)).toBe("/facturas"));
    await expect(preguntar).toHaveBeenCalledTimes(2);
  },
};

export const LaAplicacionRetieneSuEnrutador: Story = {
  render: () => (
    <Aplicacion inicio="/facturas/F-2026-0007" pages={[FACTURAS]} onUnsaved={sinGuardar} />
  ),
  beforeEach: () => {
    sinGuardar.mockClear();
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: "Nota" }), "El lunes");
    await expect(sinGuardar).toHaveBeenLastCalledWith(true);
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(sinGuardar).toHaveBeenLastCalledWith(false));
  },
};
