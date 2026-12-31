import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  Action,
  entityView,
  RecordScreen,
  useRelatedRecords,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import {
  Button,
  type DockGrouping,
  FormStyleProvider,
  ViewStyleProvider,
} from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { cobros, servidorCobros } from "./support/cobros";
import { metasOfTables } from "./support/entidad";
import { cuentas, servidorPersonas, SOCIA, type Socio, socios } from "./support/personas";

const meta: Meta = {
  title: "Casos de uso/109 · Grupos y relaciones",
  parameters: {
    docs: {
      description: {
        component:
          "Una ficha con varios registros, ordenada como la lee una persona. **Lo muy cercano va entero y junto**: el socio y su cuenta, cada uno un grupo con sus secciones (`Aggregate grouped`), que el índice muestra en dos niveles. **Lo que son muchos va resumido**: sus pagos en una tarjeta (`RecordScreen.Related`) con cuántos hay, los últimos, «Ver todo» y sus propios botones. Y «Más acciones» dice de quién es cada acción.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const Forma = createContext<DockGrouping>("sections");

function Ficha() {
  const forma = useContext(Forma);
  return (
    <RecordScreen entity={socios}>
      <RecordScreen.Rail>
        <RecordScreen.Crumbs />
        <RecordScreen.Actions grouping={forma} />
      </RecordScreen.Rail>
      <RecordScreen.Paper>
        <RecordScreen.Aggregate entity={socios} title="Socio" grouped>
          <RecordScreen.Actions>
            <Action
              id="observar"
              label="Observar"
              command={socios.operations.commands.observar}
              tucked
            />
          </RecordScreen.Actions>
          <RecordScreen.Fields title="Datos personales" names={["nombre", "documento"]} />
          <RecordScreen.Disclosure
            id="g-contacto"
            title="Contacto"
            names={["email", "telefono"]}
          />
        </RecordScreen.Aggregate>
        <RecordScreen.Aggregate
          entity={cuentas}
          title="Cuenta de acceso"
          id={(socio: Socio) => socio.id}
        >
          <RecordScreen.Actions>
            <Action
              id="desactivar"
              label="Desactivar"
              command={cuentas.operations.commands.desactivar}
            />
          </RecordScreen.Actions>
          <RecordScreen.Fields names={["usuario", "clave"]} />
        </RecordScreen.Aggregate>
        <RecordScreen.Related
          entity={cobros}
          title="Pagos"
          where={(socio: Socio) => ({ field: "socio_id", operator: "=", value: socio.id })}
        >
          <RecordScreen.Actions>
            <Action
              id="levantar"
              label="Poner al día"
              command={socios.operations.commands.levantar}
            />
          </RecordScreen.Actions>
        </RecordScreen.Related>
        <RecordScreen.Summary
          entity={cuentas}
          id={(socio: Socio) => socio.id}
          title="Su acceso"
          facts={["usuario"]}
        >
          <RecordScreen.Actions>
            <Action
              id="restablecer"
              label="Restablecer contraseña"
              command={cuentas.operations.commands.restablecer}
              onDone={() => rutas.push("restablecida")}
            />
          </RecordScreen.Actions>
        </RecordScreen.Summary>
      </RecordScreen.Paper>
      <RecordScreen.Activity />
    </RecordScreen>
  );
}

const rutas: string[] = [];

function App({
  ficha = Ficha,
  sinPagos,
  inicio = socios.ref(SOCIA),
}: {
  /** Lo que se abre primero. */
  inicio?: ReturnType<typeof socios.ref>;
  ficha?: () => ReactNode;
  /** El servidor no responde por los pagos. */
  sinPagos?: typeof deLosPagos;
}) {
  const servidor = useMemo(() => servidorPersonas(), []);
  const tables = useMemo(
    () => ({ ...servidor.tables, "/cobros": servidorCobros().tables["/cobros"]! }),
    [servidor],
  );
  const operations = useMemo(
    () =>
      restOperations(
        memoryTransport(tables, {
          latency: 20,
          handle: servidor.handle,
          refuse: sinPagos,
        }),
      ),
    [tables, servidor, sinPagos],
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
      <FormStyleProvider value="sections">
        <div className="flex h-dvh min-h-0 flex-col bg-ground">
          <UserWorkspace
            operations={operations}
            views={views}
            entities={[socios, cuentas, cobros]}
            start={inicio}
            metas={metasOfTables(tables)}
          />
        </div>
      </FormStyleProvider>
    </ViewStyleProvider>
  );
}

const beforeEach = () => {
  window.localStorage.clear();
  rutas.length = 0;
};
const descripcion = (story: string) => ({ docs: { description: { story } } });

export const LaFichaPorGrupos: Story = {
  parameters: descripcion(
    "El índice nombra los grupos y, debajo de cada uno, sus secciones; también las plegadas. La actividad sigue a la vista.",
  ),
  beforeEach,
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const index = within(
      await canvas.findByRole("navigation", { name: "Secciones del formulario" }),
    );
    await index.findByRole("link", { name: "Cuenta de acceso" });
    await index.findByRole("link", { name: "Pagos" });
    const start = (name: string) =>
      parseFloat(getComputedStyle(index.getByRole("link", { name })).paddingLeft);
    await expect(start("Contacto")).toBeGreaterThan(start("Socio"));
    await expect(start("Pagos")).toBe(start("Socio"));
  },
};

export const LaRelacionEnUnaTarjeta: Story = {
  parameters: descripcion(
    "Los últimos pagos, cuántos hay y sus botones. Un clic en uno lo abre; «Ver todo» abre su lista, ya cortada a este socio.",
  ),
  beforeEach,
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const pagos = within(
      (await canvas.findByRole("heading", { name: "Pagos" })).closest("section")!,
    );
    await pagos.findByRole("button", { name: "Poner al día" });
    await pagos.findByRole("button", { name: "Ver todo" });
    await userEvent.click(await pagos.findByText("Transferencia del 3 de diciembre"));
    await waitFor(() => expect(page.getByRole("dialog")).toBeVisible());
  },
};

export const LosBotonesDeLaTarjeta: Story = {
  parameters: descripcion(
    "El resumen de otro registro lleva sus propios botones: se hacen sobre ese registro, sin abrirlo.",
  ),
  beforeEach,
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(
      await canvas.findByRole("button", { name: "Restablecer contraseña" }),
    );
    await waitFor(() => expect(rutas).toContain("restablecida"));
    // In the card and nowhere else: the pill is for the screen's own record.
    await expect(
      canvas.getAllByRole("button", { name: "Restablecer contraseña" }),
    ).toHaveLength(1);
  },
};

export const ElMenuDiceDeQuienEs: Story = {
  parameters: descripcion(
    "«Más acciones» agrupa por registro: las del socio y las de su cuenta.",
  ),
  beforeEach,
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const barra = within(await canvas.findByRole("toolbar"));
    await userEvent.click(await barra.findByRole("button", { name: /^Más/ }));
    const socio = within(await page.findByRole("group", { name: /^Socio/ }));
    await expect(socio.getByRole("menuitem", { name: /Observar/ })).toBeInTheDocument();
    const cuenta = within(
      page.getByRole("group", { name: /^Cuenta de acceso.*Habilitada/i }),
    );
    await expect(cuenta.getByRole("menuitem", { name: /Desactivar/ })).toBeInTheDocument();
  },
};

export const ElMenuEntreParentesis: Story = {
  parameters: descripcion(
    "Sin títulos: cada acción dice entre paréntesis de quién es. Para dos o tres acciones.",
  ),
  beforeEach,
  render: () => (
    <Forma.Provider value="note">
      <App />
    </Forma.Provider>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const barra = within(await canvas.findByRole("toolbar"));
    await userEvent.click(await barra.findByRole("button", { name: /^Más/ }));
    await expect(
      await page.findByRole("menuitem", { name: /Desactivar \(Cuenta de acceso\)/ }),
    ).toBeInTheDocument();
  },
};

export const ElMenuEnSubmenus: Story = {
  parameters: descripcion(
    "Cada registro es una fila que abre sus acciones. Para cuando cada uno tiene muchas.",
  ),
  beforeEach,
  render: () => (
    <Forma.Provider value="submenus">
      <App />
    </Forma.Provider>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const barra = within(await canvas.findByRole("toolbar"));
    await userEvent.click(await barra.findByRole("button", { name: /^Más/ }));
    await userEvent.click(await page.findByRole("menuitem", { name: "Cuenta de acceso" }));
    await expect(
      await page.findByRole("menuitem", { name: /Desactivar/ }),
    ).toBeInTheDocument();
  },
};

/** Componentes de la aplicación: leen lo suyo de la tarjeta que los contiene. */
function PagosEnLinea() {
  const { listing, open } = useRelatedRecords(cobros);
  return (
    <ol aria-label="Pagos en línea" className="flex flex-wrap gap-2">
      {listing.rows.map((cobro) => (
        <li key={cobro.id}>
          <Button size="sm" role="secondary" onClick={() => open?.(cobro)}>
            {String(cobro.id)}
          </Button>
        </li>
      ))}
    </ol>
  );
}

function CredencialDelSocio() {
  const { record } = useScreenRecord(cuentas);
  return <p>Credencial de {record.usuario}</p>;
}

let dibujos = 0;
function Contador() {
  useScreenRecord(socios);
  dibujos += 1;
  return null;
}

function FichaPropia() {
  const deSocio = (socio: Socio) =>
    ({ field: "socio_id", operator: "=", value: socio.id }) as const;
  return (
    <RecordScreen entity={socios}>
      <RecordScreen.Rail>
        <RecordScreen.Crumbs />
        <RecordScreen.Actions
          grouping={({ sections, run }) =>
            sections.map((section) => (
              <section key={section.label ?? ""} aria-label={section.label}>
                {section.actions.map((action) => (
                  <Button key={action.id} size="sm" role="ghost" onClick={() => run(action)}>
                    {`${action.label} · ${section.status?.label ?? ""}`}
                  </Button>
                ))}
              </section>
            ))
          }
        />
      </RecordScreen.Rail>
      <RecordScreen.Paper>
        <Contador />
        <RecordScreen.Aggregate
          entity={cuentas}
          title="Cuenta"
          id={(socio: Socio) => socio.id}
        >
          <RecordScreen.Actions>
            <Action
              id="desactivar"
              label="Desactivar"
              command={cuentas.operations.commands.desactivar}
              tucked
            />
            <Action
              id="reactivar"
              label="Reactivar"
              command={cuentas.operations.commands.reactivar}
              tucked
            />
          </RecordScreen.Actions>
        </RecordScreen.Aggregate>
        <RecordScreen.Related entity={cobros} title="Pagos" where={deSocio}>
          <PagosEnLinea />
        </RecordScreen.Related>
        <RecordScreen.Summary
          entity={cuentas}
          id={(socio: Socio) => socio.id}
          title="Su credencial"
        >
          <CredencialDelSocio />
        </RecordScreen.Summary>
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

export const ConComponentesPropios: Story = {
  parameters: descripcion(
    "Las mismas piezas con lo que dibuja la aplicación: los pagos en línea (`useRelatedRecords`), la credencial (`useScreenRecord` da el registro de SU tarjeta) y el menú «Más» (`grouping` como función).",
  ),
  beforeEach,
  render: () => <App ficha={FichaPropia} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await expect(await canvas.findByText(/^Credencial de /)).toBeInTheDocument();
    const pagos = within(await canvas.findByRole("list", { name: "Pagos en línea" }));
    await expect((await pagos.findAllByRole("button")).length).toBeGreaterThan(0);
    const barra = within(await canvas.findByRole("toolbar"));
    await userEvent.click(await barra.findByRole("button", { name: /^Más/ }));
    const cuenta = within(await page.findByRole("region", { name: "Cuenta" }));
    await userEvent.click(cuenta.getByRole("button", { name: /Desactivar · habilitada/i }));
    await userEvent.click(await barra.findByRole("button", { name: /^Más/ }));
    await expect(
      await page.findByRole("button", { name: /Reactivar · desactivada/i }),
    ).toBeInTheDocument();
  },
};

export const LaFichaNoSeRedibujaSola: Story = {
  parameters: descripcion("Quieta, la ficha no se vuelve a dibujar: nada la llama en vano."),
  beforeEach,
  render: () => <App ficha={FichaPropia} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText(/^Credencial de /);
    await canvas.findByRole("list", { name: "Pagos en línea" });
    await new Promise((resolve) => setTimeout(resolve, 600));
    const antes = dibujos;
    await new Promise((resolve) => setTimeout(resolve, 400));
    await expect(dibujos - antes).toBeLessThan(3);
  },
};

const deLosPagos = (route: string) =>
  route.startsWith("/cobros")
    ? {
        status: 503,
        kind: "unavailable" as const,
        reason: "UNAVAILABLE",
        next_step: "retry_later" as const,
        retryable: true,
        errors: [],
        extensions: {},
        detail: "El servicio de pagos no responde.",
      }
    : undefined;

export const UnaTarjetaPropiaQueNoSePudoLeer: Story = {
  parameters: descripcion(
    "Los pagos no se pudieron leer: lo dice la tarjeta, con su «Reintentar». El componente de la aplicación no se dibuja vacío, como si no hubiera pagos.",
  ),
  beforeEach,
  render: () => <App ficha={FichaPropia} sinPagos={deLosPagos} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByText(/servicio de pagos no responde/),
    ).toBeInTheDocument();
    await expect(
      canvas.getByRole("button", { name: /reintentar|intentar de nuevo/i }),
    ).toBeInTheDocument();
    await expect(canvas.queryByRole("list", { name: "Pagos en línea" })).toBeNull();
  },
};

/** La condición lee un dato que un registro nuevo todavía no tiene. */
function FichaConSusCobros() {
  return (
    <RecordScreen entity={socios}>
      <RecordScreen.Fields names={["nombre"]} />
      <RecordScreen.Related
        entity={cobros}
        title="Pagos"
        where={(socio: Socio) => ({
          field: "socio_id",
          operator: "=",
          value: socio.id.toString(),
        })}
      >
        <RecordScreen.BlockActions>
          <Action
            id="levantar"
            label="Poner al día"
            command={socios.operations.commands.levantar}
          />
        </RecordScreen.BlockActions>
      </RecordScreen.Related>
    </RecordScreen>
  );
}

export const UnRegistroNuevoNoTieneRelaciones: Story = {
  parameters: descripcion(
    "Un registro que todavía no existe no pregunta por sus relaciones: la tarjeta no está.",
  ),
  beforeEach,
  render: () => <App ficha={FichaConSusCobros} inicio={socios.newRef()} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("textbox", { name: /Nombre/ });
    await expect(canvas.queryByRole("heading", { name: "Pagos" })).toBeNull();
  },
};

export const LosBotonesDeLaTarjetaDeOtraForma: Story = {
  parameters: descripcion("En una tarjeta, `BlockActions` y `Actions` son lo mismo."),
  beforeEach,
  render: () => <App ficha={FichaConSusCobros} />,
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByRole("button", { name: "Poner al día" }),
    ).toBeInTheDocument();
  },
};
