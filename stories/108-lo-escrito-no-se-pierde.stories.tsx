import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { CallOptions } from "@sincpro/client-framework/contracts";
import { type Method, readRoute } from "@sincpro/client-framework/server";
import {
  Action,
  entityView,
  GlobalContext,
  RecordField,
  RecordScreen,
  Refused,
  useRecord,
  UserWorkspace,
} from "@sincpro/web-framework";
import {
  Block,
  Button,
  FormStyleProvider,
  Record,
  Skeleton,
  ViewStyleProvider,
} from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { compuerta } from "./support/compuerta";
import { metasOfTables } from "./support/entidad";
import { cuentas, servidorPersonas, SOCIA, type Socio, socios } from "./support/personas";

const meta: Meta = {
  title: "Casos de uso/108 · Lo escrito no se pierde",
  parameters: {
    docs: {
      description: {
        component:
          "En una ficha con varios registros, cada uno se edita por su cuenta. Mientras hay algo escrito sin guardar en uno de ellos, nada de lo que pasa alrededor lo borra: ni mirar otra pestaña, ni achicar la ventana, ni una lectura del registro principal que falla, ni una acción de su propio bloque, ni la lectura que quedó en camino cuando se empezó a escribir, ni el propio «Guardar» de quien sigue escribiendo.",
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
      <Action
        id="levantar"
        label="Levantar observación"
        primary
        command={socios.record.commands.levantar}
      />
    </RecordScreen.Actions>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Fields names={["nombre", "documento"]} />
      <LaCuenta />
    </RecordScreen.Paper>
  </RecordScreen>
);

const Observable = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Actions>
      <Action
        id="observar"
        label="Observar"
        primary
        command={socios.record.commands.observar}
      />
    </RecordScreen.Actions>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Fields names={["nombre", "documento"]} />
    </RecordScreen.Paper>
  </RecordScreen>
);

const SuPropioBloque = () => (
  <RecordScreen entity={cuentas}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Aggregate entity={cuentas} title="Cuenta de acceso">
        <RecordScreen.BlockActions>
          <Action
            id="restablecer"
            label="Restablecer contraseña"
            command={cuentas.record.commands.restablecer}
          />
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

const lecturas = compuerta();
const escrituras = compuerta();

function App({
  ficha,
  deCuenta = false,
  cae = false,
  nuevo = false,
}: {
  ficha: () => ReactNode;
  /** It opens a member that does not exist yet. */
  nuevo?: boolean;
  /** It opens the account, not the member. */
  deCuenta?: boolean;
  /** The member stops being readable once a Command ran on it. */
  cae?: boolean;
}) {
  const servidor = useMemo(() => servidorPersonas(), []);
  const operations = useMemo(() => {
    let caido = false;
    const handle = async (method: Method, route: string, body: unknown): Promise<unknown> => {
      await escrituras.pasar();
      if (cae && route.endsWith("/levantar")) caido = true;
      return servidor.handle(method, route, body);
    };
    const refuse = (route: string) =>
      caido && !route.endsWith("/levantar") && route.startsWith("/socios")
        ? NO_RESPONDE
        : undefined;
    const transport = memoryTransport(servidor.tables, { latency: 20, handle, refuse });
    return restOperations({
      ...transport,
      read: async <Answer,>(route: string, signal?: AbortSignal, options?: CallOptions) => {
        await lecturas.pasar();
        return readRoute<Answer>(transport, route, signal, options);
      },
    });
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
          <UserWorkspace
            operations={operations}
            views={views}
            entities={[socios, cuentas]}
            start={nuevo ? socios.newRef() : (deCuenta ? cuentas : socios).ref(SOCIA)}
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

export const MientrasSeVuelveALeer: Story = {
  parameters: descripcion(
    "Después de una acción el registro se lee de nuevo. Quien no espera la respuesta y ya está escribiendo no pierde lo escrito: llega lo nuevo del servidor y su texto sigue ahí, sin guardar.",
  ),
  beforeEach: () => () => lecturas.abrir(),
  render: () => <App ficha={Observable} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const documento = await canvas.findByRole("textbox", { name: "Documento" });
    lecturas.cerrar();
    await userEvent.click(canvas.getByRole("button", { name: "Observar" }));
    await waitFor(() => expect(lecturas.esperando()).toBeGreaterThan(0));
    await userEvent.clear(documento);
    await userEvent.type(documento, "7654321 LP");
    lecturas.abrir();
    // The answer did arrive: the member is observed now.
    await canvas.findAllByText(/^observado$/i);
    await expect(canvas.getByRole("textbox", { name: "Documento" })).toHaveValue(
      "7654321 LP",
    );
    await expect(canvas.getByRole("button", { name: "Guardar" })).toBeVisible();
  },
};

export const MientrasSeGuarda: Story = {
  parameters: descripcion(
    "Quien aprieta «Guardar» y sigue escribiendo no pierde nada, ni en otro campo ni en el mismo que acaba de guardar; y su propio guardado no se le presenta como el de otra persona: el segundo «Guardar» pasa.",
  ),
  beforeEach: () => () => {
    escrituras.abrir();
    lecturas.abrir();
  },
  render: () => <App ficha={Observable} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const campo = (name: string) => canvas.getByRole("textbox", { name });
    await userEvent.type(await canvas.findByRole("textbox", { name: "Documento" }), " LP");
    escrituras.cerrar();
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(escrituras.esperando()).toBe(1));
    // The save is on its way: another field.
    await userEvent.type(campo("Nombre"), " Ríos");
    lecturas.cerrar();
    escrituras.abrir();
    await waitFor(() => expect(lecturas.esperando()).toBeGreaterThan(0));
    // Saved, and being read again: the very field that was saved.
    await userEvent.type(campo("Documento"), "-1K");
    lecturas.abrir();
    // Busy until the record is read back: pressed before, it would write over the old version.
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Guardar" })).not.toHaveAttribute(
        "aria-busy",
      ),
    );
    await expect(campo("Nombre")).toHaveValue("María Fernanda Apaza Ríos");
    await expect(campo("Documento")).toHaveValue("4821930 LP-1K");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    await expect(campo("Nombre")).toHaveValue("María Fernanda Apaza Ríos");
    await expect(campo("Documento")).toHaveValue("4821930 LP-1K");
  },
};

export const MientrasSeCrea: Story = {
  parameters: descripcion(
    "Lo mismo en un registro nuevo. Una vez guardado, la ventana pasa a ser la del socio creado; si todavía hay algo escrito, espera a que se guarde, porque cambiar de ventana lo cerraría.",
  ),
  beforeEach: () => () => escrituras.abrir(),
  render: () => <App ficha={Observable} nuevo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const campo = (name: string) => canvas.findByRole("textbox", { name });
    const listo = () =>
      waitFor(() =>
        expect(canvas.getByRole("button", { name: "Guardar" })).not.toHaveAttribute(
          "aria-busy",
        ),
      );
    await userEvent.type(await campo("Nombre"), "Rosa Quispe");
    escrituras.cerrar();
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(escrituras.esperando()).toBe(1));
    // It is being created: the next field, and out of it.
    await userEvent.type(await campo("Documento"), "7012345 LP{Tab}");
    escrituras.abrir();
    await listo();
    await expect(await campo("Nombre")).toHaveValue("Rosa Quispe");
    await expect(await campo("Documento")).toHaveValue("7012345 LP");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    await expect(await campo("Nombre")).toHaveValue("Rosa Quispe");
    await expect(await campo("Documento")).toHaveValue("7012345 LP");
  },
};

let sinServicio = false;
const OTRO_SOCIO = "JPM00145";

function UnSocio({ id }: { id: string }) {
  const socio = useRecord(socios.record, id);
  if (socio.status === "loading") return <Skeleton rows={3} label="Cargando el socio" />;
  if (socio.status === "failed")
    return <Refused error={socio.error} onRetry={socio.reload} />;
  return (
    <Block
      title={socio.record.id}
      actions={
        <>
          <Button size="sm" onClick={socio.reload}>
            Volver a leer
          </Button>
          <Button
            size="sm"
            disabled={!socio.edit.dirty}
            onClick={() => void socio.edit.save()}
          >
            Guardar
          </Button>
        </>
      }
    >
      <RecordField record={socio} name="nombre" />
    </Block>
  );
}

function DeAUno() {
  const servidor = useMemo(() => servidorPersonas(), []);
  const [id, setId] = useState(SOCIA);
  const operations = useMemo(
    () =>
      restOperations(
        memoryTransport(servidor.tables, {
          latency: 20,
          handle: servidor.handle,
          refuse: () => (sinServicio ? NO_RESPONDE : undefined),
        }),
      ),
    [servidor],
  );
  return (
    <GlobalContext operations={operations} metas={metasOfTables(servidor.tables)}>
      <div className="flex max-w-xl flex-col gap-3">
        <UnSocio id={id} />
        <div>
          <Button size="sm" onClick={() => setId(OTRO_SOCIO)}>
            Otro socio
          </Button>
        </div>
      </div>
    </GlobalContext>
  );
}

export const SiLaRelecturaFalla: Story = {
  parameters: descripcion(
    "Se corta el servicio al volver a leer. La pantalla lo dice, y al reintentar vuelve con lo que se había escrito, listo para guardar.",
  ),
  beforeEach: () => () => void (sinServicio = false),
  render: () => <DeAUno />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nombre = () => canvas.findByRole("textbox", { name: "Nombre" });
    await userEvent.type(await nombre(), " Ríos");
    sinServicio = true;
    await userEvent.click(canvas.getByRole("button", { name: "Volver a leer" }));
    await canvas.findByText(/El registro no responde/);
    sinServicio = false;
    await userEvent.click(canvas.getByRole("button", { name: "Reintentar" }));
    await expect(await nombre()).toHaveValue("María Fernanda Apaza Ríos");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(canvas.getByRole("button", { name: "Guardar" })).toBeDisabled(),
    );
    await expect(await nombre()).toHaveValue("María Fernanda Apaza Ríos");
  },
};

export const NoPasaAOtroRegistro: Story = {
  parameters: descripcion(
    "Lo escrito es de su registro. Se abre otro, su primera lectura falla y se reintenta: aparece el otro como está guardado, sin nada de lo que se escribió en el anterior.",
  ),
  beforeEach: () => () => void (sinServicio = false),
  render: () => <DeAUno />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nombre = () => canvas.findByRole("textbox", { name: "Nombre" });
    await userEvent.type(await nombre(), " Ríos");
    sinServicio = true;
    await userEvent.click(canvas.getByRole("button", { name: "Otro socio" }));
    await canvas.findByText(/El registro no responde/);
    sinServicio = false;
    await userEvent.click(canvas.getByRole("button", { name: "Reintentar" }));
    await canvas.findByText(OTRO_SOCIO);
    await expect(await nombre()).toHaveValue("Juan Pérez Mamani");
    await expect(canvas.getByRole("button", { name: "Guardar" })).toBeDisabled();
  },
};
