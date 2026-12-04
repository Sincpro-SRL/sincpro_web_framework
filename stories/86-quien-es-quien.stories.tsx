import { restOperations } from "@sincpro/client-framework";
import type { ViewProps } from "@sincpro/web-composer";
import { entityView, type People, RecordScreen, SincproApp } from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo } from "react";
import { expect, waitFor, within } from "storybook/test";

import { cuotaMeta, cuotas, PAGO, pagoMeta, pagos, servidorPagos } from "./support/pagos";

const meta: Meta = {
  title: "Casos de uso/86 · Quién es quién",
  parameters: {
    docs: {
      description: {
        component:
          "La historia de un registro y su autoría dicen quién por su **usuario** («juan»). Quién es quién lo contesta la aplicación — sus cuentas son un contexto acotado propio —: `SincproApp people` (o `FrameworkProvider people`) recibe todos los usuarios que una pantalla muestra, de una vez, y la pantalla los dice por su **nombre**. Y la píldora de la barra dice el **momento** que la pantalla sabe — uno que depende de quién mira, como «Comprobante por revisar» para quien lo revisa (`RecordScreen moment`).",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The application's use case: the accounts' names, asked once for every username shown. */
const personas: People = async (who) =>
  Object.fromEntries(
    who.flatMap((one) =>
      one === "juan" ? [[one, "Juan Mamani"]] : one === "ana" ? [[one, "Ana Quispe"]] : [],
    ),
  );

function FichaDePago(props: ViewProps) {
  return (
    <RecordScreen
      entity={pagos}
      {...props}
      moment={() => ({ text: "Comprobante por revisar", tone: "warn" })}
    />
  );
}

function App() {
  const transport = useMemo(() => servidorPagos(), []);
  const operations = useMemo(() => restOperations(transport), [transport]);
  const views = useMemo(
    () => [
      entityView(pagos, {
        operations,
        name: "Pagos",
        meta: pagoMeta,
        record: (props) => <FichaDePago {...props} />,
      }),
      entityView(cuotas, { operations, name: "Cuotas", meta: cuotaMeta }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
        operations={operations}
        transport={transport}
        views={views}
        entities={[pagos, cuotas]}
        start={pagos.ref(PAGO)}
        metas={{ [pagos.key]: pagoMeta, [cuotas.key]: cuotaMeta }}
        currency="BOB"
        people={personas}
      />
    </div>
  );
}

export const CadaUnoPorSuNombre: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    // The history says who by name, never by username.
    await waitFor(() => expect(canvas.getAllByText(/Juan Mamani/).length).toBeGreaterThan(0));
    await expect(canvas.getAllByText(/Ana Quispe/).length).toBeGreaterThan(0);
    await expect(canvas.queryByText(/^juan$/)).toBeNull();
    // The pill says the moment the screen knows.
    await waitFor(() =>
      expect(canvas.getByText("Comprobante por revisar")).toBeInTheDocument(),
    );
  },
};
