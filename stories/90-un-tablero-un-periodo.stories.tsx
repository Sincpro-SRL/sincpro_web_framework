import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { AnyRecord, Criteria } from "@sincpro/criteria";
import { type BoardPeriod, Dashboard, GlobalContext } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { pagoMeta, pagos, pagosDePrueba } from "./support/pagos";
import { facturaMeta, FACTURAS, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/90 · Un tablero, un período",
  parameters: {
    docs: {
      description: {
        component:
          "Un **tablero** (`Dashboard`) elige el período UNA vez, arriba de todo, y cada pieza lo lee sobre su propio campo de fecha (`over`): las cifras de facturas y de pagos, y sus gráficos, responden siempre sobre el mismo tramo. Al cambiar el período se vuelve a leer cada pieza con el mismo filtro, y una pieza que falla lo dice en su lugar sin dejar en blanco el resto.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** Two halves of 2026, written as days: the story's clock is not the server's. */
const PERIODOS: readonly BoardPeriod[] = [
  { id: "s1", label: "Primer semestre", range: ["2026-01-01", "2026-06-30"] },
  { id: "s2", label: "Segundo semestre", range: ["2026-07-01", "2026-12-31"] },
];

const enRango = (day: string, [from, to]: readonly [string, string]) =>
  day.slice(0, 10) >= from && day.slice(0, 10) <= to;
const rangoDe = (id: string) => PERIODOS.find((p) => p.id === id)!.range as [string, string];
const facturasEn = (id: string) =>
  FACTURAS.filter((f) => enRango(f.invoice_date, rangoDe(id))).length;
const pagosEn = (id: string) =>
  pagosDePrueba().filter((p) => enRango(p.enviado_el, rangoDe(id))).length;

/** A report the server cannot read: its tile says so, and the rest of the board stays. */
const informes = restEntity<AnyRecord>("ventas:informe", { list: "/informes" });

/** Every list question the board asked, by route. */
type Pregunta = { route: string; criteria: Criteria<AnyRecord> };

function Tablero({ preguntas }: { preguntas: Pregunta[] }) {
  const transport = useMemo(
    () =>
      memoryTransport(
        {
          "/facturas": { meta: facturaMeta, rows: structuredClone(FACTURAS) },
          "/pagos": { meta: pagoMeta, rows: pagosDePrueba() },
        },
        {
          latency: 20,
          observe: (route, criteria) =>
            void preguntas.push({ route, criteria: criteria as Criteria<AnyRecord> }),
        },
      ),
    [preguntas],
  );
  const operations = useMemo(() => restOperations(transport), [transport]);
  return (
    <GlobalContext
      operations={operations}
      metas={{ [facturas.key]: facturaMeta, [pagos.key]: pagoMeta }}
      language="es"
    >
      <Dashboard
        title="Ventas y cobros"
        description="lo facturado y lo cobrado en el período"
        periods={PERIODOS}
        metrics={
          <>
            <Dashboard.Count
              from={facturas.collection}
              over="invoice_date"
              label="Facturas emitidas"
            />
            <Dashboard.Count
              from={pagos.collection}
              over="enviado_el"
              label="Pagos recibidos"
            />
          </>
        }
      >
        <Dashboard.Chart
          from={facturas.collection}
          over="invoice_date"
          title="Facturas por mes"
          rows={{ field: "invoice_date", grain: "month" }}
          columns={{ field: "state" }}
        />
        <Dashboard.Chart
          from={pagos.collection}
          over="enviado_el"
          title="Pagos por estado"
          rows={{ field: "enviado_el", grain: "month" }}
          columns={{ field: "estado" }}
        />
        <Dashboard.Chart
          from={informes.collection}
          over="fecha"
          title="Informe del contador"
          rows={{ field: "fecha", grain: "month" }}
          columns={{ field: "tipo" }}
        />
      </Dashboard>
    </GlobalContext>
  );
}

/** The figure a stat tile shows, read from its region. */
async function cifra(canvas: ReturnType<typeof within>, label: string): Promise<string> {
  const region = await canvas.findByRole("region", { name: label });
  return region.querySelector('[data-ui="board.stat.value"]')?.textContent ?? "";
}

/** The ends of the range a question asked over `field`: from which day, and up to which. */
function rangoPreguntado(criteria: Criteria<AnyRecord>, field: string): unknown[] {
  const found: unknown[] = [];
  const walk = (node: unknown) => {
    if (node === null || typeof node !== "object") return;
    const one = node as Record<string, unknown>;
    if (one["field"] === field) found.push(one["operator"], one["value"]);
    for (const value of Object.values(one)) walk(value);
  };
  walk(criteria.selection);
  return found;
}

export const CambiarElPeriodoReleeCadaPieza: Story = {
  name: "Cambiar el período relee cada pieza con el mismo filtro",
  render: (_args, { parameters }) => (
    <Tablero preguntas={parameters["preguntas"] as Pregunta[]} />
  ),
  parameters: { preguntas: [] as Pregunta[] },
  play: async ({ canvasElement, parameters }) => {
    const preguntas = parameters["preguntas"] as Pregunta[];
    preguntas.length = 0;
    const canvas = within(canvasElement);

    // 1. The first period: each figure counts its own entity over its own date field.
    await waitFor(async () =>
      expect(await cifra(canvas, "Facturas emitidas")).toBe(String(facturasEn("s1"))),
    );
    await waitFor(async () =>
      expect(await cifra(canvas, "Pagos recibidos")).toBe(String(pagosEn("s1"))),
    );

    // 2. Another period: every piece reads again, and every question asks the same range.
    preguntas.length = 0;
    await userEvent.click(canvas.getByRole("radio", { name: "Segundo semestre" }));
    await waitFor(async () =>
      expect(await cifra(canvas, "Pagos recibidos")).toBe(String(pagosEn("s2"))),
    );
    await waitFor(async () =>
      expect(await cifra(canvas, "Facturas emitidas")).toBe(String(facturasEn("s2"))),
    );
    // Its two days, both whole: from the first up to the day after the last.
    const segundo = [">=", "2026-07-01", "<", "2027-01-01"];
    const porFactura = preguntas.filter((p) => p.route === "/facturas");
    const porPago = preguntas.filter((p) => p.route === "/pagos");
    await expect(porFactura.length).toBeGreaterThan(0);
    await expect(porPago.length).toBeGreaterThan(0);
    for (const p of porFactura)
      await expect(rangoPreguntado(p.criteria, "invoice_date")).toEqual(segundo);
    for (const p of porPago)
      await expect(rangoPreguntado(p.criteria, "enviado_el")).toEqual(segundo);
  },
};

export const UnaPiezaQueFallaNoApagaElTablero: Story = {
  name: "Una pieza que falla lo dice en su lugar",
  render: () => <Tablero preguntas={[]} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The report's tile says it failed, in its own place…
    const informe = await canvas.findByRole("region", { name: "Informe del contador" });
    await waitFor(() => expect(informe.getAttribute("aria-busy")).toBeNull());
    await waitFor(() => expect(within(informe).queryByText(/no se pudo/i)).not.toBeNull());
    // …and the rest of the board answers.
    await waitFor(async () =>
      expect(await cifra(canvas, "Pagos recibidos")).toBe(String(pagosEn("s1"))),
    );
    const facturasTile = await canvas.findByRole("region", { name: "Facturas por mes" });
    await waitFor(() => expect(within(facturasTile).queryByText(/no se pudo/i)).toBeNull());
  },
};
