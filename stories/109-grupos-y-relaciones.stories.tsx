import { memoryTransport, restOperations } from "@sincpro/client-framework";
import { Action, entityView, RecordScreen, SincproApp } from "@sincpro/web-framework";
import { FormStyleProvider, ViewStyleProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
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

function Ficha() {
  return (
    <RecordScreen entity={socios}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Aggregate entity={socios} title="Socio" grouped>
          <RecordScreen.Actions>
            <Action id="observar" label="Observar" command="observar" tucked />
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
            <Action id="desactivar" label="Desactivar" command="desactivar" />
          </RecordScreen.Actions>
          <RecordScreen.Fields names={["usuario", "clave"]} />
        </RecordScreen.Aggregate>
        <RecordScreen.Related
          entity={cobros}
          title="Pagos"
          where={(socio: Socio) => ({ field: "socio_id", operator: "=", value: socio.id })}
        >
          <RecordScreen.Actions>
            <Action id="levantar" label="Poner al día" command="levantar" />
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
              command="restablecer"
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

function App() {
  const servidor = useMemo(() => servidorPersonas(), []);
  const tables = useMemo(
    () => ({ ...servidor.tables, "/cobros": servidorCobros().tables["/cobros"]! }),
    [servidor],
  );
  const operations = useMemo(
    () => restOperations(memoryTransport(tables, { latency: 20, handle: servidor.handle })),
    [tables, servidor],
  );
  const views = useMemo(
    () => [
      entityView(socios, { operations, name: "Socios", record: Ficha }),
      entityView(cuentas, { operations, name: "Cuentas" }),
      entityView(cobros, { operations, name: "Pagos" }),
    ],
    [operations],
  );
  return (
    <ViewStyleProvider value="modern">
      <FormStyleProvider value="sections">
        <div className="flex h-dvh min-h-0 flex-col bg-ground">
          <SincproApp
            operations={operations}
            views={views}
            entities={[socios, cuentas, cobros]}
            start={socios.ref(SOCIA)}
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
    const socio = within(await page.findByRole("group", { name: "Socio" }));
    await expect(socio.getByRole("menuitem", { name: /Observar/ })).toBeInTheDocument();
    const cuenta = within(page.getByRole("group", { name: "Cuenta de acceso" }));
    await expect(cuenta.getByRole("menuitem", { name: /Desactivar/ })).toBeInTheDocument();
  },
};
