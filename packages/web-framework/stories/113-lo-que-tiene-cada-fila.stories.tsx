import type { Problem } from "@sincpro/criteria";
import {
  defineList,
  EntityList,
  Refused,
  useListing,
  useRecord,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { servidorVentas } from "./support/servidor";
import { type Factura, facturas, VENTAS } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/113 · Lo que tiene cada fila",
  parameters: {
    docs: {
      description: {
        component:
          "Comparar los productos de tres facturas no debería ser entrar y salir de tres fichas. `EntityList detail` pone una flecha en cada fila y abre debajo **el componente de la aplicación**; tocar la fila sigue abriendo la ficha. El componente se arma al abrir la fila: lee lo de las que se abrieron, no lo de toda la página.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The application's: it reads the whole invoice once its row opens. */
function InvoiceLines({ invoice }: { invoice: Factura }) {
  const reading = useRecord(facturas, invoice.number);
  if (reading.status === "failed")
    return <Refused error={reading.error} onRetry={reading.reload} />;
  if (reading.record === null) return <p className="text-meta text-muted">Leyendo…</p>;
  return (
    <ul aria-label={`Productos de ${invoice.number}`} className="text-meta">
      {reading.record.lines.items.map((line) => (
        <li key={line.id}>{`${line.quantity} × ${line.product}`}</li>
      ))}
    </ul>
  );
}

/** A draft holds nothing to show yet. */
function Invoices() {
  return (
    <EntityList
      listing={useListing(facturas)}
      columns={["number", "customer_name", "state", "amount_total"]}
      detail={(invoice) =>
        invoice.state === "draft" ? null : <InvoiceLines invoice={invoice} />
      }
    />
  );
}

const readNumbers: string[] = [];

export const LosProductosDeVarias: Story = {
  beforeEach: () => {
    readNumbers.length = 0;
  },
  render: function Render() {
    const server = useMemo(servidorVentas, []);
    return (
      <Escenario
        tables={server.tables}
        handle={server.handle}
        refuse={(route) => {
          // Every request passes here: which invoices were read, none refused.
          const number = /F-\d{4}-\d+/.exec(route)?.[0];
          if (number !== undefined) readNumbers.push(number);
          return undefined;
        }}
        latency={40}
        entities={[facturas]}
      >
        <Invoices />
      </Escenario>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const arrows = await canvas.findAllByRole("button", { name: "Detalle de la fila" });
    // A draft has no arrow, and showing the page read no record.
    const draftRow = canvas.getAllByText("Borrador", { selector: "td *" })[0]!.closest("tr")!;
    await expect(
      within(draftRow).queryByRole("button", { name: "Detalle de la fila" }),
    ).toBeNull();
    await expect(readNumbers).toEqual([]);

    await userEvent.click(arrows[0]!);
    await userEvent.click(arrows[1]!);
    await waitFor(() =>
      expect(canvas.getAllByRole("list", { name: /^Productos de F-/ })).toHaveLength(2),
    );
    await expect(new Set(readNumbers).size).toBe(2);

    await userEvent.click(arrows[0]!);
    await waitFor(() =>
      expect(canvas.getAllByRole("list", { name: /^Productos de F-/ })).toHaveLength(1),
    );
  },
};

const NOT_ANSWERING: Problem = {
  kind: "unavailable",
  reason: "UNAVAILABLE",
  title: "El servidor no respondió",
  detail: "El servicio de ventas no respondió.",
  next_step: "retry_later",
  retryable: true,
  status: 503,
  errors: [],
  extensions: {},
};

let serverDown = true;

const BY_STATE = defineList(facturas, {
  id: "por-estado",
  title: "Por estado",
  groupBy: [{ field: "state" }],
});

function InvoicesByState() {
  return <EntityList listing={useListing(BY_STATE)} columns={["number", "state"]} />;
}

async function retried(canvasElement: HTMLElement) {
  const canvas = within(canvasElement);
  const button = await canvas.findByRole("button", { name: "Reintentar" });
  serverDown = false;
  await userEvent.click(button);
  await waitFor(() =>
    expect(canvas.queryByRole("button", { name: "Reintentar" })).toBeNull(),
  );
  return canvas;
}

/** El servidor no respondió: la lista lo dice y ofrece preguntar de nuevo, sin recargar la
 *  página. Cuando insistir no sirve —falta un permiso— no hay botón (historia 04). */
export const NoRespondioYSeVuelveAPreguntar: Story = {
  beforeEach: () => {
    serverDown = true;
  },
  render: () => (
    <Escenario
      tables={VENTAS}
      refuse={() => (serverDown ? NOT_ANSWERING : undefined)}
      latency={40}
    >
      <Invoices />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = await retried(canvasElement);
    await expect((await canvas.findAllByText(/^F-2026-/)).length).toBeGreaterThan(0);
  },
};

/** Agrupada se vuelven a pedir los grupos. */
export const AgrupadaSeVuelveAPreguntar: Story = {
  beforeEach: () => {
    serverDown = true;
  },
  render: () => (
    <Escenario
      tables={VENTAS}
      refuse={() => (serverDown ? NOT_ANSWERING : undefined)}
      latency={40}
    >
      <InvoicesByState />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = await retried(canvasElement);
    await expect((await canvas.findAllByText("Pagada")).length).toBeGreaterThan(0);
  },
};
