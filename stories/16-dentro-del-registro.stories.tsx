import { restOperations } from "@sincpro/client-framework";
import type { FieldName } from "@sincpro/client-framework/fields";
import type { Transport } from "@sincpro/client-framework/server";
import {
  EntityPicker,
  entityView,
  RecordScreen,
  Refused,
  RelatedList,
  useRecord,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { Field, Record, Skeleton } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario, EscenarioRest } from "./support/escenario";
import { movimientos, TABLAS } from "./support/movimientos";
import {
  clienteMeta,
  clientes,
  type Factura,
  facturaMeta,
  FACTURAS,
  facturas,
} from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/16 · Buscar dentro de un registro y elegir entre muchos",
  parameters: {
    docs: {
      description: {
        component:
          "**Dentro de un registro**: las facturas de un cliente son una lista viva de la entidad relacionada (`RelatedList`), buscada, ordenada y paginada por el servidor — la meta dice cómo preguntar (la clave del otro lado, `identified_by`), y esa condición se suma a todo: ninguna búsqueda puede salirse del cliente. **Entre muchos**: un many2one sobre doscientos mil movimientos. El picker tiene la primera página; «buscar en todos» abre la lista entera, buscada en el servidor, y una fila contesta el campo.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

const GLOBEX = "C-004";
const DE_GLOBEX = FACTURAS.filter((f) => f.customer_id === GLOBEX);

function Cliente({
  columns = ["number", "state", "amount_total"],
}: {
  columns?: readonly FieldName<Factura>[];
}) {
  const cliente = useRecord(clientes.record, GLOBEX);
  if (cliente.status === "loading") return <Skeleton rows={4} label="Cargando" />;
  if (cliente.status === "failed")
    return <Refused error={cliente.error} onRetry={cliente.reload} />;
  return (
    <Record identity={{ title: cliente.record.name, subtitle: cliente.record.tax_id }}>
      <Record.Paper layout="horizontal">
        <div className="p-4">
          <RelatedList
            record={cliente}
            name="invoices"
            from={facturas}
            pageSize={5}
            columns={columns}
          />
        </div>
      </Record.Paper>
    </Record>
  );
}

export const LasFacturasDeUnCliente: Story = {
  render: () => <EscenarioRest>{() => <Cliente />}</EscenarioRest>,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("1–5")).toBeVisible();
    await expect(canvas.getByText(String(DE_GLOBEX.length))).toBeInTheDocument();
    // Searched with the bar of any list of records — filters and the builder too.
    const bar = canvas.getByRole("combobox", { name: "Buscar" });
    await expect(canvas.getByRole("button", { name: /Filtrar/ })).toBeVisible();

    // One of its own invoices is found…
    const suya = DE_GLOBEX.at(-1)!.number;
    // The literal search is chosen among the bar's suggestions (with Enter, web-ui picks its
    // first one — today «Estado es 0060», a value the enum does not have: ROADMAP).
    const page = within(canvasElement.ownerDocument.body);
    const literal = async (text: string) => {
      await userEvent.type(bar, text);
      await userEvent.click(
        await page.findByRole("option", { name: new RegExp(`Buscar.*${text}`) }),
      );
    };
    await literal(suya.slice(-4));
    await expect(await canvas.findByText(suya)).toBeVisible();

    // …and another customer's never is: the relation's scope is AND-ed with every search.
    await userEvent.click(
      canvas.getByRole("button", { name: new RegExp(`^Quitar .*${suya.slice(-4)}`) }),
    );
    await literal("0007");
    await expect(await canvas.findByText("Nada coincide.")).toBeVisible();
  },
};

/** The two that were given no due date. */
const SIN_VENCIMIENTO = DE_GLOBEX.slice(-2).map((factura) => factura.number);

export const LoQueElServidorOrdenaQuedaComoVino: Story = {
  render: () => (
    <EscenarioRest
      preparar={(servidor) => {
        for (const factura of servidor.tables["/facturas"].rows)
          if (SIN_VENCIMIENTO.includes(String(factura.number)))
            Object.assign(factura, { due_date: null });
      }}
    >
      {() => <Cliente columns={["number", "due_date", "state"]} />}
    </EscenarioRest>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const mostradas = () =>
      canvas.getAllByRole("row").flatMap((fila) => /F-2026-\d+/.exec(fila.textContent) ?? []);
    await canvas.findByText("1–5");

    // By due date the server puts first the ones that have none, and this is only its first
    // page: put in order again here, they would be left in the middle of the set.
    await userEvent.click(canvas.getByRole("button", { name: "Vence" }));
    await waitFor(() =>
      expect(mostradas().slice(0, 2).sort()).toEqual([...SIN_VENCIMIENTO].sort()),
    );
    await expect(mostradas()).toHaveLength(5);
  },
};

export const ElegirEntreDoscientosMil: Story = {
  render: function Render() {
    const [movimiento, setMovimiento] = useState("");
    return (
      <div className="max-w-md p-6">
        <Field label="Movimiento">
          <EntityPicker entity={movimientos} value={movimiento} onChange={setMovimiento} />
        </Field>
        <p className="mt-2 font-mono text-micro text-muted">elegido: {movimiento || "—"}</p>
      </div>
    );
  },
  decorators: [
    (Story) => (
      <Escenario tables={TABLAS} latency={50}>
        <Story />
      </Escenario>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await userEvent.click(await canvas.findByRole("combobox", { name: /Movimiento/ }));
    // web-ui's «Buscar más…» option carries how many more there are in its name.
    await userEvent.click(await page.findByRole("option", { name: /^Buscar más…/ }));
    const chooser = await page.findByRole("dialog", { name: "Movimientos" });
    // The box appears with the entity's definition, on the first answer.
    await userEvent.type(
      await within(chooser).findByLabelText("Buscar"),
      "Ajuste 123455{Enter}",
    );
    await userEvent.click(await within(chooser).findByText("M-0123455"));
    await waitFor(() => expect(canvas.getByText("elegido: M-0123455")).toBeVisible());
  },
};

/* The list written by the screen, not by the model's field: its rows open all the same. */
function SusFacturas() {
  const cliente = useScreenRecord(clientes);
  return (
    <RelatedList
      record={cliente}
      name="invoices"
      from={facturas}
      columns={["number", "state", "amount_total"]}
    />
  );
}

function FichaDelCliente() {
  return (
    <RecordScreen entity={clientes}>
      <RecordScreen.Paper>
        <SusFacturas />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

function EnElEspacio({ transport }: { transport: Transport }) {
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(clientes, { operations, name: "Clientes", record: FichaDelCliente }),
      entityView(facturas, { operations, name: "Facturas" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col">
      <UserWorkspace
        operations={operations}
        views={views}
        entities={[clientes, facturas]}
        metas={{ [clientes.key]: clienteMeta, [facturas.key]: facturaMeta }}
        start={clientes.ref(GLOBEX)}
      />
    </div>
  );
}

export const UnaFilaAbreSuRegistro: Story = {
  render: () => (
    <EscenarioRest>{({ transport }) => <EnElEspacio transport={transport} />}</EscenarioRest>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const first = (await canvas.findAllByText(/^F-2026-/))[0]!;
    const number = first.textContent!;
    await userEvent.click(first);
    const dialog = await page.findByRole("dialog");
    await waitFor(() => expect(dialog).toHaveTextContent(number));
  },
};
