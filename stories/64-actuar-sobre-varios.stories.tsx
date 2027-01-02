import {
  BatchProgress,
  EntityList,
  Refused,
  useBatchCommand,
  useCollection,
  useRecord,
  useSelection,
} from "@sincpro/web-framework";
import { Dialog, Skeleton } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { Escenario } from "./support/escenario";
import { servidorVentas } from "./support/servidor";
import { facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/64 · Actuar sobre varios",
  parameters: {
    docs: {
      description: {
        component:
          "Lo **elegido** en una lista es un valor que la pantalla sostiene (`useSelection(collection)`, la `Selection` de client-framework): las facturas marcadas, o **todas las que coinciden** con lo que la lista pregunta («Elegir los 64 que coinciden»). Un **comando corre una vez por registro elegido** (`useBatchCommand(facturas.collection, facturas.record, facturas.record.commands.confirmar)`, el `for rec in self`): cada uno es su propio caso de uso, con su clave de idempotencia, y un fallo es **de ese registro**, nunca del lote. `BatchProgress` dibuja cuánto va y después qué pasó con cada una — las que fallaron, por su número y con el motivo del servidor —, con «Reintentar los que fallaron». Más elegidos de los que un comando toma a la vez no ejecuta nada y lo dice.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

function Detalle({ number }: { number: string }) {
  const invoice = useRecord(facturas.record, number);
  if (invoice.status === "loading") return <Skeleton label="Cargando la factura" />;
  if (invoice.status === "failed")
    return <Refused error={invoice.error} onRetry={invoice.reload} />;
  return <p>{invoice.record.customer_name}</p>;
}

/** The screen holds what is chosen and the Command over it: reachable outside the list. */
function Facturas({ limit, concurrency }: { limit?: number; concurrency?: number }) {
  const collection = useCollection(facturas.collection);
  const [opened, setOpened] = useState<string>();
  const elegidas = useSelection(collection);
  const confirmar = useBatchCommand(
    facturas.collection,
    facturas.record,
    facturas.record.commands.confirmar,
    { limit, concurrency },
  );
  return (
    <div className="flex flex-col gap-3">
      <div className="px-5 pt-3">
        <BatchProgress
          batch={confirmar}
          labelOf={(id) => "Factura " + id}
          onOpen={setOpened}
        />
        {opened && (
          <Dialog open title={opened} onClose={() => setOpened(undefined)}>
            <Detalle number={opened} />
          </Dialog>
        )}
      </div>
      <EntityList
        entity={facturas}
        collection={collection}
        // No `selectable`: actions for the chosen rows make the rows choosable.
        selection={elegidas}
        // As data: the view style draws it — in the bar here, floating in the modern style.
        selectionActions={(elegidas) => [
          {
            id: "confirmar",
            label: `Confirmar (${elegidas.size ?? "todas"})`,
            primary: true,
            onSelect: () => void confirmar.run(elegidas.selection),
          },
        ]}
      />
    </div>
  );
}

function Ventas({ limit }: { limit?: number }) {
  const { tables, handle } = useMemo(servidorVentas, []);
  return (
    <Escenario tables={tables} handle={handle} latency={20}>
      <Facturas limit={limit} />
    </Escenario>
  );
}

export const ConfirmarLasMarcadas: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("F-2026-0064");
    // The four newest: two paid, one posted, one draft — only a draft can be confirmed.
    const boxes = await canvas.findAllByRole("checkbox");
    for (const box of boxes.slice(1, 5)) await userEvent.click(box);
    await userEvent.click(await canvas.findByRole("button", { name: "Confirmar (4)" }));
    // One outcome per record: the draft confirmed, each other one named with its reason.
    await expect(await canvas.findByText("1 hecho · 3 fallaron")).toBeVisible();
    await expect(
      canvas.getByText(/Ya está confirmada: F-2026-0064 está pagada/),
    ).toBeVisible();
    await expect(
      canvas.getByText(/Ya está confirmada: F-2026-0062 está publicada/),
    ).toBeVisible();
    await expect(
      canvas.getByRole("button", { name: "Reintentar los que fallaron" }),
    ).toBeVisible();
    // The list follows the write: the draft reads as posted now.
    await waitFor(() =>
      expect(
        within(canvas.getByText("F-2026-0061").closest("tr")!).getByText("Publicada"),
      ).toBeVisible(),
    );
  },
};

/** One that failed is opened to see why, and the outcome of the others is still there after it. */
export const AbrirUnaQueFallo: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("F-2026-0064");
    const boxes = await canvas.findAllByRole("checkbox");
    for (const box of boxes.slice(1, 3)) await userEvent.click(box);
    await userEvent.click(await canvas.findByRole("button", { name: "Confirmar (2)" }));
    await userEvent.click(await canvas.findByRole("button", { name: "Factura F-2026-0064" }));
    const dialog = await within(document.body).findByRole("dialog", { name: "F-2026-0064" });
    await waitFor(() => expect(within(dialog).getByText("Lácteos del Valle")).toBeVisible());
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(dialog).not.toBeInTheDocument());
    await expect(
      canvas.getByText(/Ya está confirmada: F-2026-0064 está pagada/),
    ).toBeVisible();
  },
};

export const TodasLasQueCoinciden: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("F-2026-0064");
    const boxes = await canvas.findAllByRole("checkbox");
    // The page ticked whole offers the whole question, as the server counted it.
    await userEvent.click(boxes[0]!);
    await userEvent.click(
      await canvas.findByRole("button", { name: /Elegir los 64 que coinciden/ }),
    );
    await expect(await canvas.findByRole("button", { name: "Confirmar (64)" })).toBeVisible();
  },
};

export const MasDeLosQueSePuede: Story = {
  render: () => <Ventas limit={50} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("F-2026-0064");
    const boxes = await canvas.findAllByRole("checkbox");
    await userEvent.click(boxes[0]!);
    await userEvent.click(
      await canvas.findByRole("button", { name: /Elegir los 64 que coinciden/ }),
    );
    await userEvent.click(await canvas.findByRole("button", { name: "Confirmar (64)" }));
    // Nothing runs on a part chosen at random: it says why, and how to go on.
    await expect(
      await canvas.findByText(/Son 64 registros elegidos; a la vez, como mucho 50/),
    ).toBeVisible();
    await expect(canvas.queryByText(/hechos?/)).toBeNull();
  },
};

/** The same screen, grouped by state from its bar: the check on a group's band chooses that
 *  group WHOLE — its question on the server, not the rows in hand (a closed group holds none). A
 *  row let go inside it is the group's exception; the Command runs over what is left. */
export const UnGrupoEntero: Story = {
  render: () => <Ventas />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await canvas.findByText("F-2026-0064");
    await userEvent.click(canvas.getByRole("button", { name: /agrupar/i }));
    await userEvent.click(
      await page.findByRole("button", { name: "Estado", pressed: false }),
    );
    await userEvent.keyboard("{Escape}");
    // Borrador holds 11, all of them closed: none of their rows is in hand.
    const borrador = await canvas.findByRole("checkbox", {
      name: "Elegir el grupo «Borrador»",
    });
    await userEvent.click(borrador);
    await expect(borrador).toBeChecked();
    await expect(await canvas.findByRole("button", { name: "Confirmar (11)" })).toBeVisible();
    // Opened, its rows read as chosen; one let go is the group's exception — half checked.
    await userEvent.click(canvas.getByRole("button", { name: /Borrador.*11/ }));
    const filas = await waitFor(() => {
      const marcadas = canvas.getAllByRole("checkbox", {
        name: "Elegir la fila",
        checked: true,
      });
      expect(marcadas.length).toBeGreaterThan(0);
      return marcadas;
    });
    await userEvent.click(filas[0]!);
    await expect(await canvas.findByRole("button", { name: "Confirmar (10)" })).toBeVisible();
    await expect(borrador).toHaveProperty("indeterminate", true);
    // The Command runs once per record of the group but the one let go: the ten drafts.
    await userEvent.click(canvas.getByRole("button", { name: "Confirmar (10)" }));
    await expect(await canvas.findByText("10 hechos")).toBeVisible();
  },
};

export const ReanudarUnLote: Story = {
  render: function Render() {
    const { tables, handle } = useMemo(servidorVentas, []);
    return (
      <Escenario tables={tables} handle={handle} latency={300}>
        <Facturas concurrency={1} />
      </Escenario>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByText("F-2026-0064");
    const boxes = await canvas.findAllByRole("checkbox");
    for (const box of boxes.slice(1, 6)) await userEvent.click(box);
    await userEvent.click(await canvas.findByRole("button", { name: "Confirmar (5)" }));
    await userEvent.click(await canvas.findByRole("button", { name: "Detener" }));
    await canvas.findByText(/sin ejecutar/);
    const resume = canvas.getByRole("button", {
      name: "Reintentar fallidos y ejecutar pendientes",
    });
    await userEvent.click(resume);
    // One record at a time: on a loaded runner each takes the better part of a second.
    await canvas.findByRole(
      "button",
      { name: "Reintentar los que fallaron" },
      { timeout: 10_000 },
    );
    await expect(canvas.queryByText(/sin ejecutar/)).toBeNull();
  },
};

export const SoloPendientes: Story = {
  render: function Render() {
    const [visible, setVisible] = useState(true);
    return visible ? (
      <BatchProgress
        batch={{
          isRunning: false,
          progress: null,
          error: null,
          answer: {
            done: 1,
            failed: 0,
            skipped: 1,
            outcomes: [
              { index: 0, item: "F-2026-0061", status: "done", answer: null },
              { index: 1, item: "F-2026-0057", status: "skipped" },
            ],
          },
          retry: async () => undefined,
          stop: () => {},
          reset: () => setVisible(false),
        }}
      />
    ) : (
      <></>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText("1 hecho · 1 sin ejecutar")).toBeVisible();
    await expect(canvas.getByRole("button", { name: "Ejecutar pendientes" })).toBeVisible();
    await expect(canvas.queryByRole("list")).toBeNull();
  },
};
