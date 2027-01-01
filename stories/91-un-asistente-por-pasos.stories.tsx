import {
  defineMeta,
  field,
  memoryTransport,
  restOperations,
  TransportError,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { GlobalContext, useRecord, Wizard } from "@sincpro/web-framework";
import { ToastProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";
import { EscenarioRest } from "./support/escenario";
import { servidorVentas } from "./support/servidor";
import {
  clienteMeta,
  CLIENTES,
  clientes,
  type Factura,
  facturaMeta,
  FACTURAS,
  facturas,
} from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/91 · Un asistente por pasos",
  parameters: {
    docs: {
      description: {
        component:
          "Un **asistente** (`Wizard`) es UN registro llenado por pasos: cada paso nombra sus campos (`Wizard.Step fields`), «Siguiente» queda apagado mientras a uno de ellos le falta algo — con la razón al lado, en las palabras del modelo — y el último paso dice lo que va a pasar («Registrar factura»). Lo que el servidor rechaza al terminar lleva de vuelta al paso que tiene el campo, con el mensaje en él.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** A new invoice, filled in steps. The screen holds it: the wizard only draws it. */
function FacturaNueva({ onDone }: { onDone: (factura: Factura) => void }) {
  const factura = useRecord(facturas.record, { new: {} });
  return (
    <Wizard record={factura} onDone={onDone}>
      <Wizard.Step
        id="cliente"
        title="Cliente"
        description="A quién se le factura y cuándo."
        fields={["customer_id", "invoice_date"]}
      />
      <Wizard.Step
        id="cobro"
        title="Cobro"
        description="Cómo va a pagar."
        fields={["payment", "card_reference"]}
        nextLabel="Registrar factura"
      />
    </Wizard>
  );
}

function Asistente() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, {
      latency: 20,
      handle: servidor.handle,
      draft: servidor.draft,
    });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const [registrada, setRegistrada] = useState<string | null>(null);
  return (
    <GlobalContext
      operations={operations}
      transport={transport}
      language="es"
      metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
    >
      {registrada === null ? (
        <FacturaNueva onDone={({ number }) => setRegistrada(number)} />
      ) : (
        <p>{`Se registró la factura ${registrada}`}</p>
      )}
    </GlobalContext>
  );
}

const siguiente = (canvas: ReturnType<typeof within>) =>
  canvas.getByRole("button", { name: "Siguiente" });

export const CadaPasoPideLoSuyo: Story = {
  name: "Cada paso pide lo suyo y el último registra",
  render: () => <Asistente />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // 1. A required field of this step is empty: «Siguiente» is off, and says why.
    const cliente = await canvas.findByRole("textbox", { name: /Cliente \(código\)/ });
    await waitFor(() => expect(siguiente(canvas)).toHaveAttribute("aria-disabled", "true"));
    await canvas.findByText("Falta: Cliente (código).");

    // 2. Filled, it moves on; the second step's fields are there, the first's are not.
    await userEvent.type(cliente, CLIENTES[0]!.id);
    await waitFor(() => expect(siguiente(canvas)).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(siguiente(canvas));
    await waitFor(() =>
      expect(canvas.queryByRole("textbox", { name: /Cliente \(código\)/ })).toBeNull(),
    );

    // 3. The last step names what will happen, and doing it registers the invoice.
    await userEvent.click(await canvas.findByRole("button", { name: "Registrar factura" }));
    await canvas.findByText(/Se registró la factura F-2026-\d{4}/);
  },
};

export const LoQueElServidorRechazaVuelveASuPaso: Story = {
  name: "Lo que el servidor rechaza lleva de vuelta a su paso",
  render: () => <Asistente />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(
      await canvas.findByRole("textbox", { name: /Cliente \(código\)/ }),
      "NO-EXISTE",
    );
    await waitFor(() => expect(siguiente(canvas)).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(siguiente(canvas));
    await userEvent.click(await canvas.findByRole("button", { name: "Registrar factura" }));

    // The server refused the customer: the flow is back on «Cliente», the message on its field
    // and as the reason «Siguiente» is off.
    await waitFor(() =>
      expect(canvas.getAllByText("Elegí un cliente que exista.").length).toBeGreaterThan(0),
    );
    await expect(siguiente(canvas)).toHaveAttribute("aria-disabled", "true");
    await expect(canvas.getByRole("textbox", { name: /Cliente \(código\)/ })).toBeVisible();
    await expect(canvas.queryByText(/Se registró la factura/)).toBeNull();

    // Corrected, the step lets it go on again, and finishing registers it.
    const cliente = canvas.getByRole("textbox", { name: /Cliente \(código\)/ });
    await userEvent.clear(cliente);
    await userEvent.type(cliente, CLIENTES[1]!.id);
    await waitFor(() => expect(siguiente(canvas)).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(siguiente(canvas));
    await userEvent.click(await canvas.findByRole("button", { name: "Registrar factura" }));
    await canvas.findByText(/Se registró la factura F-2026-\d{4}/);
  },
};

function FacturaPorCorregir({ id }: { id: string }) {
  const factura = useRecord(facturas.record, id);
  return (
    <Wizard record={factura}>
      <Wizard.Step id="lines" title="Detalle" fields={["lines"]} />
      <Wizard.Step id="check" title="Revisar" nextLabel="Guardar factura">
        <p>Revisa los cambios.</p>
      </Wizard.Step>
    </Wizard>
  );
}

export const CorregirUnaLinea: Story = {
  render: () => {
    const draft = FACTURAS.find((f) => f.state === "draft" && f.lines.cursor === null)!;
    return (
      <ToastProvider>
        <EscenarioRest>{() => <FacturaPorCorregir id={draft.number} />}</EscenarioRest>
      </ToastProvider>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(await canvas.findByRole("button", { name: "Agregar una línea" }));
    await userEvent.type(
      await canvas.findByRole("textbox", { name: "Producto" }),
      "Tóner azul",
    );
    for (const [label, value] of [
      ["Cantidad", "0"],
      ["Precio", "10"],
    ] as const) {
      const field = canvas.getByLabelText(label);
      await userEvent.clear(field);
      await userEvent.type(field, value);
    }
    await userEvent.keyboard("{Enter}");
    await canvas.findAllByRole("cell", { name: "Tóner azul" });
    await userEvent.click(siguiente(canvas));
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar factura" }));
    await canvas.findAllByText("La cantidad tiene que ser mayor a cero.");
    await expect(canvas.getAllByRole("cell", { name: "Tóner azul" })[0]).toBeVisible();
    await expect(siguiente(canvas)).toHaveAttribute("aria-disabled", "true");
  },
};

const reciboMeta = defineMeta({
  aggregate: "Recibo",
  identity: "",
  fields: {
    numero: field.text({ label: "Número", required: true }),
    emitido_por: field.text({ label: "Emitido por" }),
  },
});

/** The model asks for the customer by its key, and names it on the relation. */
const cobroMeta = defineMeta({
  aggregate: "Cobro",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    cliente_id: field.text({ required: true }),
    cliente: field.many2one("Cliente", { identifiedBy: "cliente_id" }, { label: "Cliente" }),
    recibo: field.embedded(reciboMeta, { nullable: true, label: "Recibo" }),
    caja: field.text({ label: "Caja" }),
  },
});
const cobros = restEntity("caja:cobro", { list: "/cobros", create: "POST /cobros" });

/** What the server refuses of each receipt: a field of it, one no step asks, the whole charge. */
const RECHAZOS: Record<string, { pointer: string; detail: string }[]> = {
  "0041": [{ pointer: "#/recibo/numero", detail: "Ese recibo ya se usó." }],
  "0042": [{ pointer: "#/caja", detail: "Es de otra sucursal." }],
  "0043": [],
};

function servidorDeCobros() {
  const registrados: AnyRecord[] = [];
  return memoryTransport(
    {
      "/cobros": { meta: cobroMeta, rows: registrados },
      "/clientes": { meta: clienteMeta, rows: CLIENTES },
    },
    {
      handle: (method, route, body) => {
        if (method !== "POST") return undefined;
        const cobro = body as AnyRecord;
        const recibo = cobro["recibo"] as AnyRecord | undefined;
        const errors = RECHAZOS[String(recibo?.["numero"])];
        if (errors !== undefined)
          throw new TransportError(route, 422, {
            kind: "domain",
            reason: "CASH_BOX_CLOSED",
            detail: "La caja está cerrada.",
            next_step: "fix_request",
            retryable: false,
            errors,
            extensions: {},
          });
        const registrado = { ...cobro, id: `C-${registrados.length + 1}` };
        registrados.push(registrado);
        return registrado;
      },
    },
  );
}

function CobroPorPasos({
  id,
  onDone,
}: {
  id: string | undefined;
  onDone: (cobro: AnyRecord) => void;
}) {
  const cobro = useRecord(cobros.record, id ?? { new: {} });
  return (
    <Wizard record={cobro} onDone={onDone}>
      <Wizard.Step id="cliente" title="Cliente" fields={["cliente"]} />
      <Wizard.Step
        id="recibo"
        title="Recibo"
        fields={["recibo"]}
        nextLabel="Registrar cobro"
      />
    </Wizard>
  );
}

function AsistenteDeCobro({ id }: { id?: string }) {
  const transport = useMemo(servidorDeCobros, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const [registrado, setRegistrado] = useState<AnyRecord | null>(null);
  return (
    <GlobalContext
      operations={operations}
      transport={transport}
      language="es"
      entities={[cobros, clientes]}
      metas={{ [cobros.key]: cobroMeta, [clientes.key]: clienteMeta }}
    >
      {registrado === null ? (
        <CobroPorPasos id={id} onDone={setRegistrado} />
      ) : (
        <p>{`Registrado: ${JSON.stringify(registrado)}`}</p>
      )}
    </GlobalContext>
  );
}

export const LoQueFaltaPorSuNombre: Story = {
  name: "Lo que falta, por el nombre que sea: la relación o su clave, un campo o uno de adentro",
  render: () => <AsistenteDeCobro />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const registrar = () => canvas.getByRole("button", { name: "Registrar cobro" });

    // 1. The step says «cliente» and the model asks for «cliente_id»: it is the same field.
    const cliente = await canvas.findByRole("combobox", { name: /Cliente/ });
    await canvas.findByText("Falta: Cliente.");
    await expect(siguiente(canvas)).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(cliente);
    await userEvent.type(cliente, "Globex");
    await userEvent.click(
      await within(document.body).findByRole("option", { name: /Globex Bolivia/ }),
    );
    await waitFor(() => expect(siguiente(canvas)).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(siguiente(canvas));

    // 2. A receipt is optional: none at all lacks nothing, half of one lacks its number.
    const emisor = await canvas.findByRole("textbox", { name: /Emitido por/ });
    await expect(registrar()).not.toHaveAttribute("aria-disabled");
    await userEvent.type(emisor, "Ana");
    await canvas.findByText("Falta: Recibo · Número.");
    await expect(registrar()).toHaveAttribute("aria-disabled", "true");
    await userEvent.clear(emisor);
    await waitFor(() => expect(registrar()).not.toHaveAttribute("aria-disabled"));

    // 3. What the server refuses of a part of it is said in that part.
    const numero = canvas.getByRole("textbox", { name: /Número/ });
    await userEvent.type(numero, "0041");
    await userEvent.click(registrar());
    await waitFor(() => expect(numero).toHaveAccessibleDescription("Ese recibo ya se usó."));
    await userEvent.clear(numero);
    await userEvent.type(numero, "0050");
    await waitFor(() => expect(registrar()).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(registrar());
    await expect(await canvas.findByText(/^Registrado:/)).toHaveTextContent(
      '"numero":"0050"',
    );
  },
};

export const LoQueNingunPasoPregunta: Story = {
  name: "Lo que se rechaza de lo que ningún paso pregunta se dice igual",
  render: () => <AsistenteDeCobro />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const registrar = async (numero: string) => {
      const campo = canvas.getByRole("textbox", { name: /Número/ });
      await userEvent.clear(campo);
      await userEvent.type(campo, numero);
      const boton = canvas.getByRole("button", { name: "Registrar cobro" });
      await waitFor(() => expect(boton).not.toHaveAttribute("aria-disabled"));
      await userEvent.click(boton);
    };
    const cliente = await canvas.findByRole("combobox", { name: /Cliente/ });
    await userEvent.type(cliente, "Globex");
    await userEvent.click(
      await within(document.body).findByRole("option", { name: /Globex Bolivia/ }),
    );
    await waitFor(() => expect(siguiente(canvas)).not.toHaveAttribute("aria-disabled"));
    await userEvent.click(siguiente(canvas));
    await canvas.findByRole("textbox", { name: /Número/ });

    // 1. Of the whole charge: no field says it, and the flow stays where it is.
    await registrar("0043");
    await canvas.findByText(/La caja está cerrada/);

    // 2. Of a field no step asks: by its word, and only that.
    await registrar("0042");
    const aviso = await canvas.findByRole("alert");
    await expect(aviso).toHaveTextContent("Caja");
    await expect(aviso).toHaveTextContent("Es de otra sucursal.");
    await expect(canvas.queryByText(/La caja está cerrada/)).toBeNull();

    // 3. Of a field of the step: the field says it, and nothing repeats it over the step.
    await registrar("0041");
    await canvas.findAllByText("Ese recibo ya se usó.");
    await expect(canvas.queryByText("Es de otra sucursal.")).toBeNull();
    await expect(canvas.getAllByRole("alert")).toHaveLength(1);
  },
};

export const LoQueNoSePudoLeer: Story = {
  name: "Un registro que no se pudo leer lo dice, no queda en blanco",
  render: () => <AsistenteDeCobro id="NO-EXISTE" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvasElement).toHaveTextContent(/no existe|no encontr/i));
    await expect(canvas.queryByRole("button", { name: "Siguiente" })).toBeNull();
  },
};
