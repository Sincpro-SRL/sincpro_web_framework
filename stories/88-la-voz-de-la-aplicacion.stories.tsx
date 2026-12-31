import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  entityView,
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
  UserWorkspace,
} from "@sincpro/web-framework";
import { installCopy, SPANISH_COPY } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/88 · La voz de la aplicación",
  parameters: {
    docs: {
      description: {
        component:
          'El español del framework y de web-ui está en **vos** («Guardalo o descartalo»), como en Argentina y Uruguay. Casi toda la región escribe **tú**: `UserWorkspace voice="tú"` instala las dos tablas en tú («Guárdalo o descártalo») — la misma voz en toda la pantalla. Vos sigue siendo lo que se instala sin decirlo.',
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** A draft invoice (i = 6: draft, cash). */
const BORRADOR = "F-2026-0007";

function App() {
  const servidor = useMemo(() => {
    const s = servidorVentas();
    s.keepDraft(BORRADOR, { notes: "Llamar al cliente" });
    return s;
  }, []);
  const transport = useMemo(
    () =>
      memoryTransport(servidor.tables, {
        latency: 20,
        handle: servidor.handle,
        draft: servidor.draft,
      }),
    [servidor],
  );
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [entityView(facturas, { operations, name: "Facturas" })],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[facturas, clientes]}
        start={facturas.ref(BORRADOR)}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
        voice="tú"
      />
    </div>
  );
}

export const EnTu: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    try {
      const canvas = within(canvasElement);
      await expect(await canvas.findByDisplayValue("Llamar al cliente")).toBeVisible();
      const indicador = await waitFor(() => {
        const found = canvasElement.querySelector<HTMLElement>("[data-record-notices]");
        expect(found).not.toBeNull();
        return found!;
      });
      await userEvent.click(indicador);
      // The framework's words in tú, never «Guardalo o descartalo».
      await waitFor(() =>
        expect(within(document.body).getByText(/Guárdalo o descártalo/)).toBeVisible(),
      );
    } finally {
      // The tables are the process's: the next story reads them in vos again.
      installCopy(SPANISH_COPY);
      installFrameworkCopy(SPANISH_FRAMEWORK_COPY);
    }
  },
};
