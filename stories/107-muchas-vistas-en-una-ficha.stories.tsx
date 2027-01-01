import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  EntityList,
  entityView,
  RecordScreen,
  useCollection,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import {
  FormSection,
  type FormStyle,
  FormStyleProvider,
  Record,
  ViewStyleProvider,
} from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { COBRO, cobros, mensualidades, OCTUBRE, servidorCobros } from "./support/cobros";
import { metasOfTables } from "./support/entidad";
import { cuentas, servidorPersonas, SOCIA, type Socio, socios } from "./support/personas";

const meta: Meta = {
  title: "Casos de uso/107 · Muchas vistas en una ficha",
  parameters: {
    docs: {
      description: {
        component:
          "La misma ficha con seis vistas —datos, contacto, cuenta, último pago, pagos y cuotas— dibujada de cinco formas, para elegir. Cambia cómo se recorre y cuándo se pide cada cosa; los bloques son siempre los mismos. Otro registro se reconoce porque es una tarjeta (`RecordScreen.Summary`), con el color de su estado en el borde: no son más campos de este.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/* The six views, written once: every form below only places them. */

const Datos = () => (
  <RecordScreen.Fields title="Datos personales" names={["nombre", "documento"]} />
);
const Contacto = () => <RecordScreen.Fields title="Contacto" names={["email", "telefono"]} />;
const LaCuenta = () => (
  <RecordScreen.Aggregate
    entity={cuentas}
    title="Cuenta de acceso"
    id={(socio: Socio) => socio.id}
  >
    <RecordScreen.Fields names={["usuario", "clave", "ultimo_acceso"]} />
  </RecordScreen.Aggregate>
);
const ResumenDeLaCuenta = () => (
  <RecordScreen.Summary
    entity={cuentas}
    id={(socio: Socio) => socio.id}
    title="Cuenta de acceso"
    facts={["usuario", "clave"]}
  />
);
const UltimoPago = () => (
  <RecordScreen.Summary entity={cobros} id={COBRO} title="Último pago" facts={["total"]} />
);

function Pagos() {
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

function Cuotas() {
  return (
    <EntityList
      entity={mensualidades}
      embedded
      search={false}
      columns={["mes", "estado", "monto"]}
    />
  );
}

/* The five forms. */

const Pestanas = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <Datos />
      <RecordScreen.Pages>
        <Record.Page id="contacto" label="Contacto">
          <Contacto />
        </Record.Page>
        <Record.Page id="cuenta" label="Cuenta">
          <LaCuenta />
        </Record.Page>
        <Record.Page id="pagos" label="Pagos">
          <Pagos />
        </Record.Page>
        <Record.Page id="cuotas" label="Cuotas">
          <Cuotas />
        </Record.Page>
      </RecordScreen.Pages>
    </RecordScreen.Paper>
  </RecordScreen>
);

const Indice = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <Datos />
      <Contacto />
      <LaCuenta />
      <FormSection title="Pagos">
        <RecordScreen.WhenVisible>
          <Pagos />
        </RecordScreen.WhenVisible>
      </FormSection>
      <FormSection title="Cuotas">
        <RecordScreen.WhenVisible>
          <Cuotas />
        </RecordScreen.WhenVisible>
      </FormSection>
    </RecordScreen.Paper>
  </RecordScreen>
);

const Plegadas = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <Datos />
      <RecordScreen.Disclosure
        id="v-contacto"
        title="Contacto"
        names={["email", "telefono"]}
        detail={(socio: Socio) => socio.telefono}
      />
      <RecordScreen.Disclosure id="v-cuenta" title="Cuenta de acceso">
        <LaCuenta />
      </RecordScreen.Disclosure>
      <RecordScreen.Disclosure id="v-pagos" title="Pagos">
        <Pagos />
      </RecordScreen.Disclosure>
      <RecordScreen.Disclosure id="v-cuotas" title="Cuotas">
        <Cuotas />
      </RecordScreen.Disclosure>
    </RecordScreen.Paper>
  </RecordScreen>
);

const Tablero = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <div className="grid grid-cols-2 gap-4">
        <ResumenDeLaCuenta />
        <UltimoPago />
      </div>
      <Datos />
      <Contacto />
      <FormSection title="Cuotas">
        <Cuotas />
      </FormSection>
    </RecordScreen.Paper>
  </RecordScreen>
);

const Costado = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Columns
        side={
          <>
            <ResumenDeLaCuenta />
            <UltimoPago />
          </>
        }
      >
        <Datos />
        <Contacto />
        <FormSection title="Cuotas">
          <Cuotas />
        </FormSection>
      </RecordScreen.Columns>
    </RecordScreen.Paper>
  </RecordScreen>
);

/** Every route the screen asked for, in order. */
const pedidas: string[] = [];
const pidio = (route: string) => pedidas.some((one) => one.includes(route));

function App({ ficha, estilo = "dense" }: { ficha: () => ReactNode; estilo?: FormStyle }) {
  const tables = useMemo(
    () => ({ ...servidorPersonas().tables, ...servidorCobros().tables }),
    [],
  );
  const operations = useMemo(
    () =>
      restOperations(
        memoryTransport(tables, { latency: 20, observe: (route) => pedidas.push(route) }),
      ),
    [tables],
  );
  const views = useMemo(
    () => [
      entityView(socios, { operations, name: "Socios", record: ficha }),
      entityView(cuentas, { operations, name: "Cuentas" }),
      entityView(cobros, { operations, name: "Pagos" }),
      entityView(mensualidades, { operations, name: "Cuotas" }),
    ],
    [operations, ficha],
  );
  return (
    <ViewStyleProvider value="modern">
      <FormStyleProvider value={estilo}>
        <div className="flex h-dvh min-h-0 flex-col bg-ground">
          <UserWorkspace
            operations={operations}
            views={views}
            entities={[socios, cuentas, cobros, mensualidades]}
            start={socios.ref(SOCIA)}
            metas={metasOfTables(tables)}
          />
        </div>
      </FormStyleProvider>
    </ViewStyleProvider>
  );
}

const olvidar = () => {
  window.localStorage.clear();
  pedidas.length = 0;
};
const descripcion = (story: string) => ({ docs: { description: { story } } });

export const EnPestanas: Story = {
  parameters: descripcion(
    "**Pestañas.** Vistas del mismo peso que se miran de a una. Se pide lo de cada pestaña al abrirla. En contra: lo que está en otra pestaña no se ve ni se compara.",
  ),
  beforeEach: olvidar,
  render: () => <App ficha={Pestanas} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const pagos = await canvas.findByRole("tab", { name: "Pagos" });
    await expect(pidio("/cobros")).toBe(false);
    await userEvent.click(pagos);
    await canvas.findByText("Transferencia del 3 de diciembre");
    await expect(pidio("/mensualidades")).toBe(false);
  },
};

export const ConIndice: Story = {
  parameters: descripcion(
    "**Índice al costado.** Una ficha larga que se lee entera, con el índice para saltar (`FormStyle` «sections»). Lo pesado se pide cuando el scroll llega (`RecordScreen.WhenVisible`).",
  ),
  beforeEach: olvidar,
  render: () => <App ficha={Indice} estilo="sections" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cuotas = await canvas.findByRole("heading", { name: "Cuotas" });
    cuotas.scrollIntoView();
    await canvas.findByText("Octubre de 2026");
  },
};

export const Plegado: Story = {
  parameters: descripcion(
    "**Secciones plegadas.** Lo de todos los días a la vista y lo demás a un clic; cerradas dicen qué tienen. Se pide al abrir, y cada persona las encuentra como las dejó.",
  ),
  beforeEach: olvidar,
  render: () => <App ficha={Plegadas} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cuotas = await canvas.findByRole("button", { name: /^Cuotas/ });
    await expect(pidio("/mensualidades")).toBe(false);
    await userEvent.click(cuotas);
    await canvas.findByText("Octubre de 2026");
  },
};

export const EnTarjetas: Story = {
  parameters: descripcion(
    "**Tarjetas de resumen.** Los otros registros, arriba y resumidos: qué son, su estado y dos o tres datos. Un clic abre el registro entero. Para fichas que se miran para saber cómo está todo.",
  ),
  beforeEach: olvidar,
  render: () => <App ficha={Tablero} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("button", { name: "Último pago" }));
    await waitFor(() => expect(page.getByRole("dialog")).toBeVisible());
  },
};

export const AlCostado: Story = {
  parameters: descripcion(
    "**Columna lateral.** Lo que se trabaja a la izquierda y los otros registros, resumidos, siempre a la vista a la derecha. En un teléfono van debajo.",
  ),
  beforeEach: olvidar,
  render: () => <App ficha={Costado} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const cuenta = await canvas.findByRole("button", { name: "Cuenta de acceso" });
    const datos = await canvas.findByRole("heading", { name: "Datos personales" });
    await expect(cuenta.getBoundingClientRect().left).toBeGreaterThan(
      datos.getBoundingClientRect().right,
    );
  },
};

const ResumenQueAbreOtro = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Summary
        entity={mensualidades}
        id={OCTUBRE}
        title="Cuota de octubre"
        facts={["monto"]}
        opens={(cuota) => (cuota.cobro_id === null ? null : cobros.ref(cuota.cobro_id))}
      />
    </RecordScreen.Paper>
  </RecordScreen>
);

export const ElResumenAbreOtroRegistro: Story = {
  parameters: descripcion(
    "Lo que no tiene ficha propia abre la de quien lo contiene (`opens`): la cuota abre su pago, la variante de un producto abre el producto.",
  ),
  beforeEach: olvidar,
  render: () => <App ficha={ResumenQueAbreOtro} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("button", { name: "Cuota de octubre" }));
    await page.findByRole("dialog", { name: "Transferencia del 3 de diciembre" });
  },
};

const CostadoVacio = () => (
  <RecordScreen entity={socios}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <RecordScreen.Columns
        side={<RecordScreen.Summary entity={cobros} id={null} title="Último pago" />}
      >
        <Datos />
      </RecordScreen.Columns>
    </RecordScreen.Paper>
  </RecordScreen>
);

export const UnCostadoSinNada: Story = {
  parameters: descripcion(
    "Si al costado no hay nada que mostrar —todavía no hay ningún pago—, lo principal toma todo el ancho.",
  ),
  beforeEach: olvidar,
  render: () => <App ficha={CostadoVacio} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const datos = (await canvas.findByRole("heading", { name: "Datos personales" })).closest(
      "section",
    )!;
    const columnas = datos.closest(".grid-cols-3")!;
    await expect(columnas.querySelector("aside")).not.toBeVisible();
    await expect(datos.getBoundingClientRect().width).toBeCloseTo(
      columnas.getBoundingClientRect().width,
      0,
    );
  },
};
