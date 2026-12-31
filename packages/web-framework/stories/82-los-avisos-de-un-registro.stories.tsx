import { memoryTransport, restOperations } from "@sincpro/client-framework";
import { entityView, UserWorkspace } from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/82 · Los avisos de un registro",
  parameters: {
    docs: {
      description: {
        component:
          "Lo que le pasó a la edición se dice como **aviso del registro** (`Record.Notice` de web-ui), nunca entre los campos. Si alguien guardó antes, el aviso bloquea: queda a la vista entre la barra y el papel, con «Volver a leer». Un borrador que vuelve, o lo que el servidor aconseja, se junta en el indicador de la barra — «1 aviso» — que los muestra al tocarlo.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** A draft invoice (i = 6: draft, cash). */
const BORRADOR = "F-2026-0007";

function App({ conBorrador = false }: { conBorrador?: boolean }) {
  const servidor = useMemo(() => {
    const s = servidorVentas();
    if (conBorrador) s.keepDraft(BORRADOR, { notes: "Llamar al cliente" });
    return s;
  }, [conBorrador]);
  const transport = useMemo(
    () =>
      memoryTransport(servidor.tables, {
        latency: 40,
        handle: servidor.handle,
        draft: servidor.draft,
      }),
    [servidor],
  );
  const operations = useMemo(() => restOperations(transport), [transport]);
  // No record view of its own: the framework's whole record screen, opened on the draft.
  const views = useMemo(
    () => [
      entityView(facturas, { operations, name: "Facturas" }),
      entityView(clientes, { operations, name: "Clientes" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <Button role="secondary" onClick={() => servidor.alguienGuarda(BORRADOR)}>
        Otra persona guarda la factura
      </Button>
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref(BORRADOR)}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const SiAlguienGuardoAntesNoSeEsconde: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const nota = await canvas.findByRole("textbox", { name: "Nota" });
    // While something is unsaved the record shows «Guardar / Descartar» in place of its
    // actions, so the other person saves first.
    await userEvent.click(canvas.getByRole("button", { name: /Otra persona guarda/ }));
    await userEvent.type(nota, "Mi cambio");
    await userEvent.click(await canvas.findByRole("button", { name: "Guardar" }));
    // Blocking: in the band between the rail and the paper, never among the fields.
    const band = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>("[data-record-blocking]");
      expect(found).not.toBeNull();
      return found!;
    });
    await expect(within(band).getByText(/Alguien guardó este registro/)).toBeVisible();
    await expect(within(band).getByRole("button", { name: "Volver a leer" })).toBeVisible();
  },
};

export const UnBorradorQueVuelveSeAvisaEnLaBarra: Story = {
  render: () => <App conBorrador />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The draft is on the screen…
    await expect(await canvas.findByDisplayValue("Llamar al cliente")).toBeVisible();
    // …and what happened is one notice in the rail's indicator, not a box among the fields.
    const indicator = await waitFor(() => {
      const found = canvasElement.querySelector<HTMLElement>("[data-record-notices]");
      expect(found).not.toBeNull();
      return found!;
    });
    await expect(indicator).toHaveTextContent("1 aviso");
    await userEvent.click(indicator);
    await waitFor(() =>
      expect(within(document.body).getByText(/Volvió un borrador/)).toBeVisible(),
    );
  },
};
