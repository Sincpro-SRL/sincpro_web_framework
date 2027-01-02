import { memoryTransport, type ResourceRef, restOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { useView } from "@sincpro/web-composer";
import {
  Action,
  entityView,
  ListScreen,
  type OpenedEntity,
  RecordScreen,
  UserWorkspace,
} from "@sincpro/web-framework";
import { ViewStyleProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { KeyRound, Receipt, ShieldAlert, ShieldCheck, UserCheck, UserX } from "lucide-react";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { cobros, servidorCobros } from "./support/cobros";
import { metasOfTables } from "./support/entidad";
import {
  ADMINISTRADOR,
  type Cuenta,
  cuentas,
  type Persona,
  personas,
  servidorPersonas,
  SOCIA,
  type Socio,
  socios,
} from "./support/personas";

const meta: Meta = {
  title: "Casos de uso/104 · Varios agregados en una vista",
  parameters: {
    docs: {
      description: {
        component:
          "Un socio y la cuenta con la que ingresa son dos agregados, de dos contextos, que una persona lee como uno. **Una sola plantilla** (`FichaDePersona`) los muestra juntos, se entre por donde se entre: cada uno es un `RecordScreen.Aggregate` con sus bloques y sus acciones. Lo que cambia con la entrada es **quién da la acción principal**: el agregado que se abrió. El flujo de trabajo de los dos vive en un solo lugar — la barra, o la píldora flotante en el estilo moderno —, y lo del otro espera en «Más acciones», diciendo de quién es. En el formulario solo queda lo que está fuera del flujo (`BlockActions`: «Restablecer contraseña») y «Editar», que guarda ese registro ahí mismo. Lo que es otro lugar (los pagos) es un smart button. Un Comando que cambia los dos lo declara, y los dos bloques se releen. La lista busca y filtra por campos de ambos sobre un modelo de lectura.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

function AccionesDelSocio() {
  return (
    <>
      <Action
        id="observar"
        label="Observar…"
        icon={ShieldAlert}
        when={(socio: Socio) => socio.situacion === "ACTIVO"}
        command={socios.record.commands.observar}
        ask={[{ name: "motivo", label: "Qué tiene que regularizar", required: true }]}
      />
      <Action
        id="levantar"
        label="Levantar observación"
        icon={ShieldCheck}
        primary
        when={(socio: Socio) => socio.situacion === "OBSERVADO"}
        command={socios.record.commands.levantar}
      />
    </>
  );
}

function AccionesDeLaCuenta() {
  return (
    <>
      <Action
        id="desactivar"
        label="Desactivar"
        icon={UserX}
        when={(cuenta: Cuenta) => cuenta.estado === "HABILITADA"}
        command={cuentas.record.commands.desactivar}
      />
      <Action
        id="reactivar"
        label="Reactivar"
        icon={UserCheck}
        when={(cuenta: Cuenta) => cuenta.estado === "DESACTIVADA"}
        command={cuentas.record.commands.reactivar}
      />
    </>
  );
}

/** Beside the workflow: nothing moves on by it, so it stays with the data it is about. */
function RestablecerContrasena() {
  return (
    <Action
      id="restablecer"
      label="Restablecer contraseña"
      icon={KeyRound}
      when={(cuenta: Cuenta) => cuenta.clave === "PROPIA"}
      command={cuentas.record.commands.restablecer}
    />
  );
}

/** One template, two ways in: the member's record and the account's are this same tree. */
function FichaDePersona({ entity }: { entity: OpenedEntity<AnyRecord> }) {
  return (
    <RecordScreen
      entity={entity}
      links={(persona) => [
        {
          icon: Receipt,
          label: "Pagos",
          list: cobros,
          where: { field: "socio_id", operator: "=", value: String(persona.id) },
          title: "Pagos",
        },
      ]}
    >
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Notices />
        <RecordScreen.Aggregate
          entity={socios}
          title="Socio"
          id={(cuenta: Cuenta) => (cuenta.id === ADMINISTRADOR ? null : cuenta.id)}
        >
          <RecordScreen.Actions>
            <AccionesDelSocio />
          </RecordScreen.Actions>
          <RecordScreen.Fields
            names={["nombre", "documento", "email", "telefono", "motivo"]}
          />
        </RecordScreen.Aggregate>
        <RecordScreen.Aggregate
          entity={cuentas}
          title="Cuenta de acceso"
          id={(socio: Socio) => socio.id}
        >
          <RecordScreen.Actions>
            <AccionesDeLaCuenta />
          </RecordScreen.Actions>
          <RecordScreen.BlockActions>
            <RestablecerContrasena />
          </RecordScreen.BlockActions>
          <RecordScreen.Fields names={["usuario", "clave", "ultimo_acceso"]} />
        </RecordScreen.Aggregate>
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

const FichaDelSocio = () => <FichaDePersona entity={socios} />;
const FichaDeLaCuenta = () => <FichaDePersona entity={cuentas} />;

/** One list over the two: searched and filtered by the fields of both; a row opens the member,
 *  or the account of whoever is not one. */
function ListaDePersonas() {
  const { api } = useView();
  return (
    <ListScreen
      entity={personas}
      onOpen={(persona: Persona) =>
        api.open(
          persona.situacion === null ? cuentas.ref(persona.id) : socios.ref(persona.id),
        )
      }
    />
  );
}

type Estilo = "traditional" | "modern";

function App({
  start,
  estilo = "traditional",
  latency = 20,
}: {
  start: ResourceRef;
  estilo?: Estilo;
  latency?: number;
}) {
  const servidor = useMemo(() => {
    const { tables, handle } = servidorPersonas();
    return { tables: { ...tables, "/cobros": servidorCobros().tables["/cobros"]! }, handle };
  }, []);
  const transport = useMemo(
    () => memoryTransport(servidor.tables, { latency, handle: servidor.handle }),
    [servidor, latency],
  );
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(personas, { operations, name: "Personas", list: ListaDePersonas }),
      entityView(socios, { operations, name: "Socios", record: FichaDelSocio }),
      entityView(cuentas, { operations, name: "Cuentas", record: FichaDeLaCuenta }),
      entityView(cobros, { operations, name: "Pagos" }),
    ],
    [operations],
  );
  return (
    <ViewStyleProvider value={estilo}>
      <div className="flex h-dvh min-h-0 flex-col bg-ground">
        <UserWorkspace
          operations={operations}
          transport={transport}
          views={views}
          entities={[personas, socios, cuentas, cobros]}
          start={start}
          metas={metasOfTables(servidor.tables)}
        />
      </div>
    </ViewStyleProvider>
  );
}

const bloque = (canvas: ReturnType<typeof within>, titulo: string) =>
  within(canvas.getByRole("heading", { name: titulo }).closest("section")!);

export const EntrarPorElSocio: Story = {
  render: () => <App start={socios.ref(SOCIA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "María Fernanda Apaza" });
    await canvas.findByRole("heading", { name: "Cuenta de acceso" });
    const cuenta = await waitFor(() => {
      const found = bloque(canvas, "Cuenta de acceso");
      expect(found.getByText("Habilitada")).toBeVisible();
      return found;
    });
    // The workflow is the dock's, the account's in «More»; its block keeps what is beside it.
    await expect(
      cuenta.getByRole("button", { name: "Restablecer contraseña" }),
    ).toBeVisible();
    await expect(cuenta.queryByRole("button", { name: "Desactivar" })).toBeNull();
    await userEvent.click(await canvas.findByRole("button", { name: "Más acciones" }));
    const pagina = within(document.body);
    await expect(
      within(await pagina.findByRole("group", { name: /^Cuenta de acceso/ })).getByRole(
        "menuitem",
        { name: /Desactivar/ },
      ),
    ).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(pagina.queryByRole("menu")).toBeNull());
    // The member is the screen's; the account is read until it is edited.
    await expect(canvas.getByRole("textbox", { name: "Correo" })).toBeVisible();
    await expect(cuenta.queryByRole("textbox")).toBeNull();

    // One Command changes both: both blocks say so, with no reload.
    await userEvent.click(canvas.getByRole("button", { name: /Observar/ }));
    const dialogo = within(await within(document.body).findByRole("dialog"));
    await userEvent.type(dialogo.getByRole("textbox"), "Falta el título");
    await userEvent.click(dialogo.getByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(bloque(canvas, "Cuenta de acceso").getByText("Congelada")).toBeVisible(),
    );
    await expect(
      await canvas.findByRole("button", { name: "Levantar observación" }),
    ).toBeVisible();
  },
};

export const EntrarPorLaCuenta: Story = {
  render: () => <App start={cuentas.ref(SOCIA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("heading", { name: "Socio" });
    const socio = await waitFor(() => {
      const found = bloque(canvas, "Socio");
      expect(found.getByText("Activo")).toBeVisible();
      return found;
    });
    // The same template under the same name: now the account's actions come first.
    await expect(canvas.getByRole("heading", { name: "María Fernanda Apaza" })).toBeVisible();
    await expect(canvas.getByRole("heading", { name: "Cuenta de acceso" })).toBeVisible();
    await expect(socio.queryByRole("button", { name: /Observar/ })).toBeNull();
    await expect(socio.queryByRole("textbox")).toBeNull();
    await expect(canvas.getByRole("textbox", { name: "Usuario" })).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Desactivar" })).toBeVisible();
  },
};

/** The other record comes after the screen's: its block waits under the heading it will keep. */
export const ElBloqueEsperaBajoSuTitulo: Story = {
  render: () => <App start={socios.ref(SOCIA)} latency={300} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const titulo = await canvas.findByRole("heading", { name: "Cuenta de acceso" });
    await expect(canvas.queryByText("Habilitada")).toBeNull();
    await waitFor(() => expect(canvas.getByText("Habilitada")).toBeVisible());
    // The same heading, not another one drawn in its place.
    await expect(titulo).toBeVisible();
    await expect(canvas.getByRole("heading", { name: "Cuenta de acceso" })).toBe(titulo);
  },
};

/** The modern style: the same tree, its workflow in the floating pill. */
export const EstiloModerno: Story = {
  render: () => <App start={socios.ref(SOCIA)} estilo="modern" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pagina = within(document.body);
    await canvas.findByRole("button", { name: /Observar/ });
    await canvas.findByText("Habilitada");
    // The account's step, from the member's screen: its Command, its block read again.
    await userEvent.click(await canvas.findByRole("button", { name: "Más acciones" }));
    await userEvent.click(await pagina.findByRole("menuitem", { name: /Desactivar/ }));
    await waitFor(() =>
      expect(bloque(canvas, "Cuenta de acceso").getByText("Desactivada")).toBeVisible(),
    );
  },
};

/** Each record is stored by itself: the account, in its block, with the member untouched. */
export const EditarElOtroEnSuBloque: Story = {
  render: () => <App start={socios.ref(SOCIA)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "Editar" }));
    const cuenta = bloque(canvas, "Cuenta de acceso");
    const usuario = await cuenta.findByRole("textbox", { name: "Usuario" });
    await expect(cuenta.getByRole("button", { name: "Guardar" })).toBeDisabled();
    await userEvent.clear(usuario);
    await userEvent.type(usuario, "MARIA");
    await userEvent.click(cuenta.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(cuenta.getByText("MARIA")).toBeVisible());
    await expect(cuenta.queryByRole("textbox")).toBeNull();
    await expect(canvas.getByRole("textbox", { name: "Correo" })).toHaveValue(
      "mfaq00123@correo.bo",
    );
  },
};

export const UnaCuentaSinSocio: Story = {
  render: () => <App start={cuentas.ref(ADMINISTRADOR)} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("textbox", { name: "Usuario" });
    await expect(canvas.queryByRole("heading", { name: "Socio" })).toBeNull();
  },
};

export const UnaSolaLista: Story = {
  render: () => (
    <App start={personas.listRef({ field: "cuenta", operator: "=", value: "DESACTIVADA" })} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // Filtered by the account, read by the member.
    await userEvent.click(await canvas.findByText("Rosa Vargas Condori"));
    await canvas.findByRole("heading", { name: "Cuenta de acceso" });
    await waitFor(() =>
      expect(bloque(canvas, "Cuenta de acceso").getByText("Desactivada")).toBeVisible(),
    );
  },
};
