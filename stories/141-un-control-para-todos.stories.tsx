import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  entityView,
  type FieldControls,
  FieldControlsProvider,
  RecordField,
  RecordScreen,
  UserWorkspace,
  useScreenRecord,
} from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ComponentType, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import { facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/141 · Un control para todos",
  parameters: {
    docs: {
      description: {
        component:
          "En un mostrador las cantidades se marcan con botones grandes, y las fechas son «hoy» o «mañana». Se dice **una sola vez** para toda la aplicación, por lo que el valor ES —un número, un dinero, una fecha—: `<FieldControlsProvider controls={{ number: … }}>`. Vale en la ficha que nadie escribió, en la celda y la ventana de una línea, y en lo que pregunta una acción. Un campo que dice el suyo con `as` tiene el suyo.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const BORRADOR = "F-2026-0001";

/** The till's: a number is raised and lowered with a press. */
const DEL_MOSTRADOR: FieldControls = {
  number: ({ value, set, label }) => (
    <div role="group" aria-label={label} className="flex items-center gap-2">
      <Button size="sm" role="secondary" onClick={() => set(String(Number(value ?? 0) - 1))}>
        Menos
      </Button>
      <output>{String(value ?? 0)}</output>
      <Button size="sm" role="secondary" onClick={() => set(String(Number(value ?? 0) + 1))}>
        Más uno
      </Button>
    </div>
  ),
};

function DescuentoEscrito() {
  const factura = useScreenRecord(facturas);
  return (
    <RecordField
      record={factura}
      name="discount"
      as={({ value, label }) => (
        <p>
          {label}: {String(value)}, y no se toca aquí
        </p>
      )}
    />
  );
}
const FichaConLaSuya = () => (
  <RecordScreen entity={facturas}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <DescuentoEscrito />
    </RecordScreen.Paper>
  </RecordScreen>
);

function Mostrador({ ficha }: { ficha?: ComponentType }) {
  const { operations, metas } = useMemo(() => {
    const { tables, handle } = servidorVentas();
    return {
      operations: restOperations(memoryTransport(tables, { latency: 20, handle })),
      metas: metasOfTables(tables),
    };
  }, []);
  const views = useMemo(
    () => [entityView(facturas, { name: "Facturas", record: ficha as never })],
    [ficha],
  );
  return (
    <FieldControlsProvider controls={DEL_MOSTRADOR}>
      <UserWorkspace
        operations={operations}
        views={views}
        entities={[facturas]}
        metas={metas}
        start={facturas.ref(BORRADOR)}
      />
    </FieldControlsProvider>
  );
}

export const EnLaFichaQueNadieEscribio: Story = {
  render: () => <Mostrador />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const descuento = within(await canvas.findByRole("group", { name: /Descuento/ }));
    await userEvent.click(descuento.getByRole("button", { name: "Más uno" }));
    await expect(descuento.getByRole("status")).toHaveTextContent("1");
    // It is the form's own value: it is saved and discarded as any other.
    await userEvent.click(await canvas.findByRole("button", { name: /Descartar/ }));
    await waitFor(() => expect(descuento.getByRole("status")).toHaveTextContent("0"));
  },
};

export const UnCampoQueDiceElSuyo: Story = {
  render: () => <Mostrador ficha={FichaConLaSuya} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText(/y no se toca aquí/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: "Más uno" })).toBeNull();
  },
};
