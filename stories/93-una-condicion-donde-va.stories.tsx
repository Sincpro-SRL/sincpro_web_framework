import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { ViewProps } from "@sincpro/web-composer";
import { entityView, RecordScreen, SincproApp } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { FileText, Lock, Users } from "lucide-react";
import { useMemo } from "react";
import { expect, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, type Factura, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/93 · Una condición se escribe donde va",
  parameters: {
    docs: {
      description: {
        component:
          "Los enlaces y las acciones de una pantalla, como datos, aceptan **huecos** como los `children` de React: `puede(X) && { … }` deja un `false` donde no corresponde y la pantalla lo salta. La condición queda junto a lo que condiciona, nunca como `...(puede(X) ? [{ … }] : [])`.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** Who looks: a seller sees the customer, not the accounting. */
const PUEDE = { ventas: true, contabilidad: false } as const;

function FichaConPermisos(props: ViewProps) {
  return (
    <RecordScreen<Factura>
      entity={facturas}
      {...props}
      links={(f) => [
        PUEDE.ventas && { icon: Users, label: `Ficha de ${f.customer.name}` },
        PUEDE.contabilidad && {
          icon: FileText,
          label: "Asientos contables",
          list: facturas,
          where: { field: "customer_id", operator: "=", value: f.customer_id },
        },
        // A link that is not there yet (`null`) and one never asked (`undefined`): skipped too.
        f.notes === "" ? null : undefined,
      ]}
      actions={() => [
        PUEDE.ventas && { id: "avisar", label: "Avisar al cliente", onSelect: () => {} },
        PUEDE.contabilidad && {
          id: "cerrar",
          label: "Cerrar el mes",
          icon: Lock,
          onSelect: () => {},
        },
      ]}
    />
  );
}

function App() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 20, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, {
        operations,
        name: "Facturas",
        record: (props) => <FichaConPermisos {...props} />,
      }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref("F-2026-0007")}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const LoQueNoCorrespondeNoSeDibuja: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // What the seller may: the customer's link and «Avisar».
    await expect(await canvas.findByText(/^Ficha de /)).toBeVisible();
    await expect(
      await canvas.findByRole("button", { name: "Avisar al cliente" }),
    ).toBeVisible();
    // What only accounting may: not drawn, and no empty place where it would be.
    await waitFor(() => expect(canvas.queryByText("Asientos contables")).toBeNull());
    await expect(canvas.queryByRole("button", { name: "Cerrar el mes" })).toBeNull();
  },
};
