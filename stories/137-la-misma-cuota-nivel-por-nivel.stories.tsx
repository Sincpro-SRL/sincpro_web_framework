import {
  type ApplicationModule,
  entityView,
  explain,
  GlobalContext,
  RecordField,
  RecordScreen,
  useRecord,
  UserWorkspace,
  useScreenRecord,
  useServiceCommand,
} from "@sincpro/web-framework";
import { Block, Button, Callout } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { createContext, type ReactNode, useContext, useMemo } from "react";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";

import {
  type Cuota,
  cuotaMeta,
  cuotas,
  nuevosPagos,
  OCTUBRE,
  type Pagos,
} from "./support/cuotas";

const meta: Meta = {
  title: "Casos de uso/137 · La misma cuota, nivel por nivel",
  parameters: {
    docs: {
      description: {
        component:
          "Una cuota que se cobra, armada de abajo hacia arriba: **cada historia usa la pieza de la anterior**, sin cambiarla. En el nivel 1 son componentes con propiedades, React de siempre. En el 2 el botón ejecuta un caso de uso. En el 3 el registro se lee, se edita y se guarda solo, y el dibujo es propio. En el 4 la ficha ya viene hecha. En el 5 es un módulo, con su lugar en el menú y la búsqueda. **La misma prueba pasa en los niveles 2 a 5**: la regla del área —«abre la caja primero»— frena el cobro lo pida quien lo pida, y bajar un nivel no pierde nada.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** In an application the client is a module's constant; here each story has its own server. */
const PagosDeLaHistoria = createContext<Pagos | null>(null);
function usePagos(): Pagos {
  const pagos = useContext(PagosDeLaHistoria);
  if (pagos === null) throw new Error("The story gives no «pagos»");
  return pagos;
}

/* ── Nivel 1 · componentes: propiedades y nada más ─────────────────────────────────────────── */

function ResumenDeCuota({
  concepto,
  pendiente,
  cobrando,
  error,
  alCobrar,
}: {
  concepto: string;
  pendiente: string;
  cobrando: boolean;
  error?: string | undefined;
  alCobrar: () => void;
}) {
  return (
    <Block title={concepto}>
      <div className="flex flex-col items-start gap-3">
        <span>Debe Bs {pendiente}</span>
        {error === undefined ? null : <Callout tone="bad">{error}</Callout>}
        <Button disabled={cobrando || Number(pendiente) === 0} onClick={alCobrar}>
          Cobrar
        </Button>
      </div>
    </Block>
  );
}

/* ── Nivel 2 · un caso de uso: el botón cobra de verdad ────────────────────────────────────── */

function CobrarCuota({ cuota }: { cuota: Cuota }) {
  const { pagosClient } = usePagos();
  const cobrar = useServiceCommand(pagosClient.cuota.cobrar);
  return (
    <ResumenDeCuota
      concepto={cuota.concepto}
      pendiente={cobrar.response ? "0.00" : cuota.pendiente}
      cobrando={cobrar.busy}
      error={cobrar.error ? explain(cobrar.error).sentence : undefined}
      alCobrar={() => void cobrar.execute({ id: cuota.id })}
    />
  );
}

/* ── Nivel 3 · un registro: se lee, se edita y se guarda; el dibujo es propio ──────────────── */

function FormularioDeCuota({ id }: { id: string }) {
  const cuota = useRecord(cuotas.record, id);
  if (cuota.status !== "ready") return null;
  return (
    <div className="flex max-w-xl flex-col gap-4">
      <CobrarCuota cuota={cuota.record} />
      <RecordField record={cuota} name="estado" />
      <RecordField record={cuota} name="nota" />
      <Button role="secondary" onClick={() => void cuota.edit.save()}>
        Guardar
      </Button>
    </div>
  );
}

/* ── Nivel 4 · la ficha ya hecha, con una parte propia ─────────────────────────────────────── */

function CobrarEnLaFicha() {
  const { record } = useScreenRecord(cuotas);
  return <CobrarCuota cuota={record} />;
}

function FichaDeCuota() {
  return (
    <RecordScreen entity={cuotas}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <CobrarEnLaFicha />
        <RecordScreen.Fields names={["estado", "vence", "nota"]} />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

/* ── Nivel 5 · un módulo: dónde se encuentra ───────────────────────────────────────────────── */

const moduloDePagos = ({ pagosBoundedContext }: Pagos): ApplicationModule => ({
  name: "pagos",
  boundedContexts: [pagosBoundedContext],
  entities: [cuotas],
  metas: { [cuotas.key]: cuotaMeta },
  views: [entityView(cuotas, { name: "Cuotas", record: FichaDeCuota })],
});

/* ── La misma prueba, en cada nivel ────────────────────────────────────────────────────────── */

const cobrar = (canvasElement: HTMLElement) =>
  within(canvasElement).findByRole("button", { name: "Cobrar" });

async function seCobra(canvasElement: HTMLElement, { caja, cobradas }: Pagos) {
  await userEvent.click(await cobrar(canvasElement));
  await expect(await within(canvasElement).findByText("Abre la caja primero")).toBeVisible();
  await expect(cobradas).toEqual([]);

  caja.abierta = true;
  await userEvent.click(await cobrar(canvasElement));
  await waitFor(() => expect(cobradas).toEqual([OCTUBRE]));
  await expect(await within(canvasElement).findByText("Debe Bs 0.00")).toBeVisible();
  await expect(await cobrar(canvasElement)).toBeDisabled();
}

const alCobrar = fn();
export const Nivel1Componentes: Story = {
  render: () => (
    <ResumenDeCuota
      concepto="Octubre"
      pendiente="60.00"
      cobrando={false}
      alCobrar={alCobrar}
    />
  ),
  play: async ({ canvasElement }) => {
    alCobrar.mockClear();
    await userEvent.click(await cobrar(canvasElement));
    await expect(alCobrar).toHaveBeenCalledOnce();
  },
};

/** The due as the server has it, for the level that takes it as a property. */
const CUOTA_DE_OCTUBRE: Cuota = {
  id: OCTUBRE,
  concepto: "Octubre",
  pendiente: "60.00",
  estado: "PENDIENTE",
  vence: "2026-12-31",
  nota: "",
  version: 1,
};

/** Each story over a new «pagos», that its play reads too. */
const conPagos = (dibujo: (pagos: Pagos) => ReactNode): Story => ({
  loaders: [() => ({ pagos: nuevosPagos() })],
  render: (_args, { loaded }) => {
    const pagos = (loaded as { pagos: Pagos }).pagos;
    return (
      <PagosDeLaHistoria.Provider value={pagos}>{dibujo(pagos)}</PagosDeLaHistoria.Provider>
    );
  },
  play: async ({ canvasElement, loaded }) =>
    seCobra(canvasElement, (loaded as { pagos: Pagos }).pagos),
});

export const Nivel2UnCasoDeUso: Story = conPagos(() => (
  <CobrarCuota cuota={CUOTA_DE_OCTUBRE} />
));

export const Nivel3UnRegistro: Story = conPagos(({ operaciones }) => (
  <GlobalContext operations={operaciones} metas={{ [cuotas.key]: cuotaMeta }} language="es">
    <FormularioDeCuota id={OCTUBRE} />
  </GlobalContext>
));

export const Nivel4LaFichaHecha: Story = conPagos(({ operaciones }) => (
  <GlobalContext
    operations={operaciones}
    metas={{ [cuotas.key]: cuotaMeta }}
    language="es"
    routes={{
      pages: [{ entity: cuotas, name: "Cuotas", list: "/cuotas", record: "/cuotas/:id" }],
      path: `/cuotas/${OCTUBRE}`,
      navigate: () => undefined,
    }}
  >
    <FichaDeCuota />
  </GlobalContext>
));

function Producto({ pagos }: { pagos: Pagos }) {
  const modules = useMemo(() => [moduloDePagos(pagos)], [pagos]);
  return <UserWorkspace modules={modules} start={cuotas.ref(OCTUBRE)} currency="BOB" />;
}
export const Nivel5UnModulo: Story = conPagos((pagos) => <Producto pagos={pagos} />);
