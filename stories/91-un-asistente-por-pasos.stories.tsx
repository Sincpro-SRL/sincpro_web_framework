import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { FrameworkProvider, Wizard } from "@sincpro/web-framework";
import { ToastProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { EscenarioRest } from "./support/escenario";
import { servidorVentas } from "./support/servidor";
import {
  clienteMeta,
  CLIENTES,
  clientes,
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
  const nueva = useMemo(() => facturas.newRef(), []);
  return (
    <FrameworkProvider
      operations={operations}
      transport={transport}
      locale="es"
      metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
    >
      {registrada === null ? (
        <Wizard
          entity={facturas}
          resource={nueva}
          onDone={(created: unknown) =>
            setRegistrada(String((created as AnyRecord)["number"]))
          }
        >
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
      ) : (
        <p>{`Se registró la factura ${registrada}`}</p>
      )}
    </FrameworkProvider>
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

export const CorregirUnaLinea: Story = {
  render: () => {
    const draft = FACTURAS.find((f) => f.state === "draft" && f.lines.cursor === null)!;
    return (
      <ToastProvider>
        <EscenarioRest>
          {() => (
            <Wizard entity={facturas} resource={draft.number}>
              <Wizard.Step id="lines" title="Detalle" fields={["lines"]} />
              <Wizard.Step id="check" title="Revisar" nextLabel="Guardar factura">
                <p>Revisa los cambios.</p>
              </Wizard.Step>
            </Wizard>
          )}
        </EscenarioRest>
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
