import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  entityView,
  FrameworkProvider,
  SincproApp,
  useFramework,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, within } from "storybook/test";

import { metasOfTables } from "./support/entidad";
import { servidorVentas } from "./support/servidor";
import { clienteMeta, clientes, facturaMeta, facturas } from "./support/ventas";
import { VENTAS } from "./support/ventas";

/** What the contract gives the screens (`metasOf`): here, the tables' own models. */
const MODELOS = metasOfTables(VENTAS);

const meta: Meta = {
  title: "Casos de uso/81 · Una aplicación dentro del sitio",
  parameters: {
    docs: {
      description: {
        component:
          "Un producto con sitio, portal y backoffice tiene **un** `FrameworkProvider`, en la raíz: el transporte, la sesión, la zona, la moneda. El backoffice es un `SincproApp` **sin `transport`**: se suma al proveedor que lo rodea —su caché, su contexto, su moneda— y trae sólo lo suyo: sus entidades y las definiciones de sus modelos (`ModelDefinitions`). Con `transport`, sigue siendo una aplicación completa por sí sola.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The application's bar reads the framework it runs in. */
function Barra() {
  const framework = useFramework();
  return (
    <p aria-label="Proveedor" className="px-4 py-2 text-meta">
      {`${framework.currency ?? "—"} · ${framework.entities.length} entidades`}
    </p>
  );
}

function Sitio() {
  const transport = useMemo(() => {
    const servidor = servidorVentas();
    return memoryTransport(servidor.tables, { latency: 40, handle: servidor.handle });
  }, []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(facturas, { operations, name: "Facturas" }),
      entityView(clientes, { operations, name: "Clientes" }),
    ],
    [operations],
  );
  // The site's one provider: the business's currency is said once, here.
  return (
    <FrameworkProvider
      metas={MODELOS}
      operations={operations}
      transport={transport}
      locale="es"
      currency="BOB"
    >
      <SincproApp
        views={views}
        entities={[facturas, clientes]}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
        start={facturas.ref()}
        bar={<Barra />}
      />
    </FrameworkProvider>
  );
}

export const ElBackofficeSeSumaAlProveedorDelSitio: Story = {
  render: () => <Sitio />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // It reads through the site's transport…
    await expect(await canvas.findByText("1–50")).toBeVisible();
    // …and runs in the site's provider: its currency, with the backoffice's entities added.
    await expect(canvas.getByLabelText("Proveedor")).toHaveTextContent("BOB · 2 entidades");
  },
};
