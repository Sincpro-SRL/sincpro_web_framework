import {
  memoryTransport,
  type Method,
  type ResourceRef,
  restOperations,
  TransportError,
} from "@sincpro/client-framework";
import {
  EntityList,
  entityView,
  RecordScreen,
  useCollection,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { ViewStyleProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { cobros, servidorCobros } from "./support/cobros";
import { metasOfTables } from "./support/entidad";
import { cuentas, servidorPersonas, SOCIA, type Socio, socios } from "./support/personas";

const meta: Meta = {
  title: "Casos de uso/106 · Lo de todos los días, y lo demás",
  parameters: {
    docs: {
      description: {
        component:
          "Una ficha larga y pesada, sin «modo avanzado»: lo de todos los días a la vista y lo demás en secciones plegadas (`RecordScreen.Disclosure`) que dicen, cerradas, qué tienen. Lo que lee otra cosa —los pagos, la cuenta— **se pide recién al abrirla**. Cada persona encuentra abierto lo que dejó abierto, en todos los registros. Y una sección nunca esconde un problema: si el servidor rechaza uno de sus campos, se abre sola.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

function PagosDelSocio() {
  const { record } = useScreenRecord(socios);
  const criteria = useMemo(
    () => ({ selection: { field: "socio_id", operator: "=", value: record.id } }) as const,
    [record.id],
  );
  return (
    <EntityList
      entity={cobros}
      collection={useCollection(cobros.collection, { criteria })}
      embedded
      search={false}
      columns={["detalle", "estado", "total"]}
    />
  );
}

function FichaDelSocio() {
  return (
    <RecordScreen entity={socios}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Notices />
        <RecordScreen.Fields names={["nombre", "documento"]} />
        <RecordScreen.Disclosure
          id="contacto"
          title="Contacto"
          names={["email", "telefono"]}
          detail={(socio: Socio) => socio.telefono}
        />
        <RecordScreen.Disclosure id="pagos" title="Pagos">
          <PagosDelSocio />
        </RecordScreen.Disclosure>
        <RecordScreen.Disclosure id="cuenta" title="Cuenta de acceso">
          <RecordScreen.Aggregate entity={cuentas} id={(socio: Socio) => socio.id}>
            <RecordScreen.Fields names={["usuario", "clave", "ultimo_acceso"]} />
          </RecordScreen.Aggregate>
        </RecordScreen.Disclosure>
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

function FichaDeDosColumnas() {
  return (
    <RecordScreen entity={socios}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Notices />
        <RecordScreen.Columns
          side={
            <RecordScreen.Aggregate
              entity={cuentas}
              title="Cuenta de acceso"
              id={(socio: Socio) => socio.id}
            >
              <RecordScreen.Fields names={["usuario", "clave", "ultimo_acceso"]} />
            </RecordScreen.Aggregate>
          }
        >
          <RecordScreen.Fields names={["nombre", "documento", "email", "telefono"]} />
          <PagosDelSocio />
        </RecordScreen.Columns>
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

/** Every list the screen asked for, in order. */
const pedidas: string[] = [];
const observar = (route: string) => pedidas.push(route);

/** Refuses a save by a field that is folded away: a problem the person must see. */
function rechazar(_method: Method, route: string): unknown {
  if (!route.endsWith("/edit")) return undefined;
  throw new TransportError(route, 422, {
    kind: "invalid",
    reason: "VALIDATION",
    detail: "Revisa el correo.",
    errors: [{ pointer: "#/values/email", detail: "Ese correo ya es de otro socio." }],
    extensions: {},
    retryable: false,
    next_step: "fix_request",
  } as never);
}

function App({
  start,
  ficha = FichaDelSocio,
}: {
  start: ResourceRef;
  ficha?: () => ReactNode;
}) {
  const tables = useMemo(
    () => ({
      ...servidorPersonas().tables,
      "/cobros": servidorCobros().tables["/cobros"]!,
    }),
    [],
  );
  const operations = useMemo(
    () =>
      restOperations(
        memoryTransport(tables, { latency: 20, observe: observar, handle: rechazar }),
      ),
    [tables],
  );
  const views = useMemo(
    () => [
      entityView(socios, { operations, name: "Socios", record: ficha }),
      entityView(cuentas, { operations, name: "Cuentas" }),
      entityView(cobros, { operations, name: "Pagos" }),
    ],
    [operations, ficha],
  );
  return (
    <ViewStyleProvider value="modern">
      <div className="flex h-dvh min-h-0 flex-col bg-ground">
        <UserWorkspace
          operations={operations}
          views={views}
          entities={[socios, cuentas, cobros]}
          start={start}
          metas={metasOfTables(tables)}
        />
      </div>
    </ViewStyleProvider>
  );
}

const olvidar = () => {
  window.localStorage.clear();
  pedidas.length = 0;
};

export const SeCargaAlAbrir: Story = {
  beforeEach: olvidar,
  render: () => <App start={socios.ref(SOCIA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pagos = await canvas.findByRole("button", { name: /^Pagos/ });
    // Closed it says what it has, and nobody was asked for the rest.
    await expect(canvas.getByRole("button", { name: /Contacto.*71234560/ })).toBeVisible();
    await expect(pedidas.filter((route) => route.includes("cobros"))).toEqual([]);
    await expect(canvas.queryByText("Usuario")).toBeNull();
    await userEvent.click(pagos);
    await canvas.findByText("Transferencia del 3 de diciembre");
    await expect(pedidas.some((route) => route.includes("cobros"))).toBe(true);
    await expect(canvas.queryByText("Usuario")).toBeNull();
  },
};

export const QuedaComoLaDejaste: Story = {
  beforeEach: () => {
    olvidar();
    window.localStorage.setItem(`sincpro/record/${socios.key}/contacto`, "open");
  },
  render: () => <App start={socios.ref(SOCIA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const contacto = await canvas.findByRole("button", { name: /^Contacto/ });
    await waitFor(() => expect(contacto).toHaveAttribute("aria-expanded", "true"));
    await expect(canvas.getByRole("button", { name: /^Pagos/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await userEvent.click(contacto);
    await expect(
      window.localStorage.getItem(`sincpro/record/${socios.key}/contacto`),
    ).toBeNull();
  },
};

export const NuncaEscondeUnProblema: Story = {
  beforeEach: olvidar,
  render: () => <App start={socios.ref(SOCIA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: "Nombre" }), " V.");
    const contacto = canvas.getByRole("button", { name: /^Contacto/ });
    await expect(contacto).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    // The refused field is in the folded section: it opens, with the reason in it.
    await waitFor(() => expect(contacto).toHaveAttribute("aria-expanded", "true"));
    await waitFor(() =>
      expect(canvas.getByText("Ese correo ya es de otro socio.")).toBeVisible(),
    );
  },
};

export const EnDosColumnas: Story = {
  parameters: {
    docs: {
      description: {
        story:
          "Dos cosas que se leen juntas, una al lado de la otra (`RecordScreen.Columns`): el socio y sus pagos, y su cuenta. Donde la ficha está angosta —un teléfono, un panel—, la cuenta va debajo.",
      },
    },
  },
  beforeEach: olvidar,
  render: () => <App start={socios.ref(SOCIA)} ficha={FichaDeDosColumnas} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cuenta = await canvas.findByRole("heading", { name: "Cuenta de acceso" });
    const nombre = await canvas.findByRole("textbox", { name: "Nombre" });
    await waitFor(() =>
      expect(cuenta.getBoundingClientRect().left).toBeGreaterThan(
        nombre.getBoundingClientRect().right,
      ),
    );
  },
};
