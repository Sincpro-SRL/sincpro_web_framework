import { defineMeta, field } from "@sincpro/client-framework";
import {
  ChoiceTag,
  presented,
  RecordField,
  useRecord,
  useTextOf,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { Escenario } from "./support/escenario";

const meta: Meta = {
  title: "Casos de uso/73 · Dinero en su moneda",
  parameters: {
    docs: {
      description: {
        component:
          'Un monto que el modelo dibuja como dinero (`widget: money`) se **escribe** como se lee: «Bs 1.150,50» mientras se teclea, agrupado y con los decimales de su moneda — la del negocio (`currency`) para un monto suelto, la suya para un dinero (`{ amount, currency }`). Vuelve con la forma en que vino: un monto exacto como texto, un dinero entero. Los números y el dinero se escriben **en la región del negocio** (`region="es-BO"`) aunque las palabras sigan en `es`: sin región, `Intl` escribía «1150,50 BOB». Los decimales de la moneda son los **mínimos** que se muestran: un precio por unidad de «Bs 0,1234» o un tipo de cambio de 6,96123 se leen y se escriben con todos los que tienen, y salir de un campo sin tocarlo no cambia nada. Un total que respondió un caso de uso — un decimal suelto, fuera de todo modelo — se lee como dinero con `useTextOf().money`, y el estado de un registro se dibuja fuera de una lista con su palabra y su tono (`ChoiceTag`).',
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const dineroMeta = defineMeta({
  aggregate: "Money",
  identity: "amount",
  fields: {
    amount: field.text({ label: "Monto" }),
    currency: field.text({ label: "Moneda" }),
  },
});

const cobroMeta = defineMeta({
  aggregate: "Cobro",
  identity: "id",
  display: "concepto",
  fields: {
    id: field.text({ label: "ID", readonly: true }),
    concepto: field.text({ label: "Concepto" }),
    monto: field.number({ label: "Monto", exact: true, widget: "money" }),
    anticipo: field.embedded(dineroMeta, { label: "Anticipo", nullable: true }),
    estado: field.choice(["PENDIENTE", "VENCIDO", "PAGADO"], {
      label: "Estado",
      labels: { PENDIENTE: "Pendiente", VENCIDO: "Vencido", PAGADO: "Pagado" },
    }),
  },
});

type Cobro = {
  id: string;
  concepto: string;
  monto: string;
  anticipo: { amount: string; currency: string } | null;
  estado: "PENDIENTE" | "VENCIDO" | "PAGADO";
};

const cobros = presented(
  restEntity<Cobro>("cobranza:cobro", { list: "/cobros", edit: "PUT /cobros/{id}" }),
  { tones: { estado: { PENDIENTE: "warn", VENCIDO: "bad", PAGADO: "good" } } },
);

const TABLES = {
  "/cobros": {
    meta: cobroMeta,
    rows: [
      {
        id: "C-1",
        concepto: "Cuota de noviembre",
        monto: "1150.5",
        anticipo: { amount: "300", currency: "USD" },
        estado: "VENCIDO",
      },
    ],
  },
};

function Cobro() {
  const cobro = useRecord(cobros.record, "C-1");
  const text = useTextOf();
  if (cobro.record === null) return <p className="text-meta text-muted">…</p>;
  return (
    <div className="flex max-w-md flex-col gap-3 p-6">
      <ChoiceTag of={cobros} field="estado" value={cobro.record.estado} />
      <RecordField record={cobro} name="monto" />
      <RecordField record={cobro} name="anticipo" />
      {/* A total a use case answered: a bare decimal, outside the model. */}
      <p>por revisar: {text.money("48210.75")}</p>
      <p className="text-meta text-muted">
        monto: {JSON.stringify(cobro.edit.values["monto"])}
      </p>
      <p className="text-meta text-muted">
        anticipo: {JSON.stringify(cobro.edit.values["anticipo"])}
      </p>
    </div>
  );
}

export const SeEscribeComoSeLee: Story = {
  render: () => (
    <Escenario tables={TABLES} entities={[cobros]} currency="BOB" region="es-BO" latency={20}>
      <Cobro />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const monto = await canvas.findByRole("textbox", { name: "Monto" });
    // In its currency, grouped, in the business's region — never «1150,50 BOB».
    // (`Intl` puts a no-break space after the symbol: `\s`.)
    await expect((monto as HTMLInputElement).value).toMatch(/^Bs\s?1\.150,50$/);
    await userEvent.clear(monto);
    await userEvent.type(monto, "2500");
    await userEvent.tab();
    await waitFor(() =>
      expect((monto as HTMLInputElement).value).toMatch(/^Bs\s?2\.500,00$/),
    );
    // Back as the exact text it came as: no digit through a float.
    await expect(canvas.getByText('monto: "2500"')).toBeVisible();
    // A money keeps its own currency, and goes back whole.
    const anticipo = canvas.getByRole("textbox", { name: "Anticipo" });
    await expect((anticipo as HTMLInputElement).value).toMatch(/(US\$|USD)\s?300,00/);
    await userEvent.clear(anticipo);
    await userEvent.type(anticipo, "450");
    await userEvent.tab();
    await waitFor(() =>
      expect(
        canvas.getByText(`anticipo: ${JSON.stringify({ amount: "450", currency: "USD" })}`),
      ).toBeVisible(),
    );
  },
};

export const VaciadoSigueEnSuMoneda: Story = {
  render: SeEscribeComoSeLee.render!,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const anticipo = await canvas.findByRole("textbox", { name: "Anticipo" });
    await userEvent.clear(anticipo);
    await userEvent.tab();
    await expect(await canvas.findByText("anticipo: null")).toBeVisible();
    // Typed again later, twenty-five are the dollars they were — never the business's currency.
    await userEvent.type(anticipo, "25");
    await userEvent.tab();
    await expect(
      await canvas.findByText(
        `anticipo: ${JSON.stringify({ amount: "25", currency: "USD" })}`,
      ),
    ).toBeVisible();
    await expect((anticipo as HTMLInputElement).value).toMatch(/(US\$|USD)\s?25,00/);
  },
};

export const UnTotalYUnEstadoFueraDeUnaLista: Story = {
  render: () => (
    <Escenario tables={TABLES} entities={[cobros]} currency="BOB" region="es-BO">
      <Cobro />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // A bare amount a use case answered, in the business's currency and region.
    await expect(await canvas.findByText(/^por revisar: Bs\s?48\.210,75$/)).toBeVisible();
    // The state outside a list: the model's word, in the tone the entity declared.
    const estado = canvas.getByText("Vencido");
    await expect(estado).toBeVisible();
    await expect(estado.closest("[data-tone]")).toHaveAttribute("data-tone", "bad");
  },
};

const tarifaMeta = defineMeta({
  aggregate: "Tarifa",
  identity: "id",
  display: "servicio",
  fields: {
    id: field.text({ label: "ID", readonly: true }),
    servicio: field.text({ label: "Servicio" }),
    precio: field.embedded(dineroMeta, { label: "Precio por kWh" }),
    cambio: field.number({ label: "Tipo de cambio", exact: true }),
    horas: field.number({ label: "Horas" }),
  },
});

type Tarifa = {
  id: string;
  servicio: string;
  precio: { amount: string; currency: string };
  cambio: string;
  horas: number;
};

/** What the server has: a price of a unit, a rate, and what a sum of hours came to. */
const TARIFA: Tarifa = {
  id: "T-1",
  servicio: "Energía",
  precio: { amount: "0.1234", currency: "BOB" },
  cambio: "6.96123",
  horas: 6.96 * 3,
};

const tarifas = restEntity<Tarifa>("energia:tarifa", {
  list: "/tarifas",
  edit: "PUT /tarifas/{id}",
});

function TarifaEnElFormulario() {
  const tarifa = useRecord(tarifas.record, "T-1");
  if (tarifa.record === null) return <p className="text-meta text-muted">…</p>;
  return (
    <div className="flex max-w-md flex-col gap-3 p-6">
      <RecordField record={tarifa} name="precio" />
      <RecordField record={tarifa} name="cambio" />
      <RecordField record={tarifa} name="horas" />
      <p className="text-meta text-muted">
        {tarifa.edit.dirty ? "Cambios sin guardar" : "Nada ha cambiado"}
      </p>
      <p className="text-meta text-muted">
        precio: {JSON.stringify(tarifa.edit.values["precio"])} · cambio:{" "}
        {JSON.stringify(tarifa.edit.values["cambio"])}
      </p>
    </div>
  );
}

export const ConTodosSusDecimales: Story = {
  render: () => (
    <Escenario
      tables={{ "/tarifas": { meta: tarifaMeta, rows: [TARIFA] } }}
      entities={[tarifas]}
      currency="BOB"
      region="es-BO"
    >
      <TarifaEnElFormulario />
    </Escenario>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const boxOf = (name: string) => canvas.findByRole<HTMLInputElement>("textbox", { name });
    const price = await boxOf("Precio por kWh");
    const rate = await boxOf("Tipo de cambio");
    const hours = await boxOf("Horas");
    // Each one shows what it has; a float's own rounding is nobody's digit.
    await expect(price.value).toMatch(/^Bs\s?0,1234$/);
    await expect(rate).toHaveValue("6,96123");
    await expect(hours).toHaveValue("20,88");
    // Going through the three of them without typing changes nothing.
    await userEvent.click(price);
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.tab();
    await expect(hours).not.toHaveFocus();
    await expect(canvas.getByText("Nada ha cambiado")).toBeVisible();
    // What is typed is what is stored.
    await userEvent.clear(price);
    await userEvent.type(price, "0,00045");
    await userEvent.tab();
    await waitFor(() => expect(price.value).toMatch(/^Bs\s?0,00045$/));
    await userEvent.clear(rate);
    await userEvent.type(rate, "6,97251");
    await userEvent.tab();
    await expect(
      await canvas.findByText(
        'precio: {"amount":"0.00045","currency":"BOB"} · cambio: "6.97251"',
      ),
    ).toBeVisible();
    await expect(canvas.getByText("Cambios sin guardar")).toBeVisible();
  },
};
