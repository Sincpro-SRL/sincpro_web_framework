import { memoryTransport, type Method, restOperations } from "@sincpro/client-framework";
import { Action, entityView, RecordScreen, SincproApp } from "@sincpro/web-framework";
import { FormStyleProvider, Record, ViewStyleProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { cuentas, servidorPersonas, SOCIA, type Socio, socios } from "./support/personas";

const meta: Meta = {
  title: "Casos de uso/108 · Lo escrito no se pierde",
  parameters: {
    docs: {
      description: {
        component:
          "En una ficha con varios registros, cada uno se edita por su cuenta. Mientras hay algo escrito sin guardar en uno de ellos, nada de lo que pasa alrededor lo borra: ni mirar otra pestaña, ni achicar la ventana, ni una lectura del registro principal que falla, ni una acción de su propio bloque.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const LaCuenta = () => (
  <RecordScreen.Aggregate
    entity={cuentas}
    title="Cuenta de acceso"
    id={(socio: Socio) => socio.id}
  >
    <RecordScreen.Fields names={["usuario", "clave"]} />
  </RecordScreen.Aggregate>
);

const EnPestanas = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Pages>
        <Record.Page id="cuenta" label="Cuenta">
          <LaCuenta />
        </Record.Page>
        <Record.Page id="contacto" label="Contacto">
          <RecordScreen.Fields names={["email", "telefono"]} />
        </Record.Page>
      </RecordScreen.Pages>
    </RecordScreen.Paper>
  </RecordScreen>
);

const EnColumnas = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Columns side={<LaCuenta />}>
        <RecordScreen.Fields names={["nombre", "documento"]} />
      </RecordScreen.Columns>
    </RecordScreen.Paper>
  </RecordScreen>
);

const ConUnaAccion = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Actions>
      <Action id="levantar" label="Levantar observación" primary command="levantar" />
    </RecordScreen.Actions>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Fields names={["nombre", "documento"]} />
      <LaCuenta />
    </RecordScreen.Paper>
  </RecordScreen>
);

const SuPropioBloque = () => (
  <RecordScreen entity={cuentas}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Aggregate entity={cuentas} title="Cuenta de acceso">
        <RecordScreen.BlockActions>
          <Action id="restablecer" label="Restablecer contraseña" command="restablecer" />
        </RecordScreen.BlockActions>
        <RecordScreen.Fields names={["usuario", "clave"]} />
      </RecordScreen.Aggregate>
    </RecordScreen.Paper>
  </RecordScreen>
);

const NO_RESPONDE = {
  status: 503,
  kind: "unavailable" as const,
  reason: "DOWN",
  detail: "El registro no responde.",
  errors: [],
  extensions: {},
  retryable: true,
  next_step: "retry_later" as const,
};

function App({
  ficha,
  deCuenta = false,
  cae = false,
}: {
  ficha: () => ReactNode;
  /** It opens the account, not the member. */
  deCuenta?: boolean;
  /** The member stops being readable once a Command ran on it. */
  cae?: boolean;
}) {
  const servidor = useMemo(() => servidorPersonas(), []);
  const operations = useMemo(() => {
    let caido = false;
    const handle = (method: Method, route: string, body: unknown): unknown => {
      if (cae && route.endsWith("/levantar")) caido = true;
      return servidor.handle(method, route, body);
    };
    const refuse = (route: string) =>
      caido && !route.endsWith("/levantar") && route.startsWith("/socios")
        ? NO_RESPONDE
        : undefined;
    return restOperations(memoryTransport(servidor.tables, { latency: 20, handle, refuse }));
  }, [servidor, cae]);
  const views = useMemo(
    () => [
      entityView(socios, { operations, name: "Socios", record: ficha }),
      entityView(cuentas, { operations, name: "Cuentas", record: ficha }),
    ],
    [operations, ficha],
  );
  return (
    <ViewStyleProvider value="modern">
      <FormStyleProvider value="dense">
        <div data-testid="ventana" className="flex h-dvh min-h-0 flex-col bg-ground">
          <SincproApp
            operations={operations}
            views={views}
            entities={[socios, cuentas]}
            start={(deCuenta ? cuentas : socios).ref(SOCIA)}
            metas={metasOfTables(servidor.tables)}
          />
        </div>
      </FormStyleProvider>
    </ViewStyleProvider>
  );
}

const descripcion = (story: string) => ({ docs: { description: { story } } });

/** Types a new user name in the account's block, and leaves it there. */
async function escribirEnLaCuenta(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  await userEvent.click(await canvas.findByRole("button", { name: "Editar" }));
  const usuario = await canvas.findByRole("textbox", { name: "Usuario" });
  await userEvent.clear(usuario);
  await userEvent.type(usuario, "maria.nueva");
}

async function sigueEscrito(canvasElement: HTMLElement) {
  await waitFor(() =>
    expect(within(canvasElement).getByRole("textbox", { name: "Usuario" })).toHaveValue(
      "maria.nueva",
    ),
  );
}

export const AlMirarOtraPestana: Story = {
  parameters: descripcion(
    "Lo de cada pestaña se pide al abrirla y queda abierto: al volver, lo escrito sigue ahí.",
  ),
  render: () => <App ficha={EnPestanas} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await escribirEnLaCuenta(canvasElement);
    await userEvent.click(canvas.getByRole("tab", { name: "Contacto" }));
    await canvas.findByRole("textbox", { name: "Correo" });
    await expect(canvas.queryByRole("textbox", { name: "Usuario" })).toBeNull();
    await userEvent.click(canvas.getByRole("tab", { name: "Cuenta" }));
    await sigueEscrito(canvasElement);
  },
};

export const AlAchicarLaVentana: Story = {
  parameters: descripcion("El costado pasa abajo, con lo que se estaba escribiendo en él."),
  render: () => <App ficha={EnColumnas} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await escribirEnLaCuenta(canvasElement);
    const usuario = canvas.getByRole("textbox", { name: "Usuario" });
    const nombre = canvas.getByRole("textbox", { name: "Nombre" });
    const alCostado = () =>
      usuario.getBoundingClientRect().left > nombre.getBoundingClientRect().right;
    await expect(alCostado()).toBe(true);
    canvas.getByTestId("ventana").style.width = "420px";
    await waitFor(() =>
      expect(
        canvas.getByRole("textbox", { name: "Usuario" }).getBoundingClientRect().top,
      ).toBeGreaterThan(
        canvas.getByRole("textbox", { name: "Nombre" }).getBoundingClientRect().bottom,
      ),
    );
    await sigueEscrito(canvasElement);
  },
};

export const SiElPrincipalNoSePuedeLeer: Story = {
  parameters: descripcion(
    "Después de una acción, el registro principal se lee de nuevo; si falla, la ficha queda como estaba y lo dice arriba, con «Reintentar».",
  ),
  render: () => <App ficha={ConUnaAccion} cae />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await escribirEnLaCuenta(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Levantar observación" }));
    await canvas.findByRole("button", { name: "Reintentar" });
    await sigueEscrito(canvasElement);
  },
};

export const LasAccionesDelBloqueEsperan: Story = {
  parameters: descripcion(
    "Mientras hay algo escrito, primero se guarda o se descarta: «Restablecer contraseña» espera.",
  ),
  render: () => <App ficha={SuPropioBloque} deCuenta />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const restablecer = await canvas.findByRole("button", { name: "Restablecer contraseña" });
    await expect(restablecer).toBeEnabled();
    await userEvent.type(canvas.getByRole("textbox", { name: "Usuario" }), "x");
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Restablecer contraseña" })).toBeDisabled(),
    );
  },
};
