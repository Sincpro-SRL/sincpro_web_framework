import { memoryTransport, restOperations } from "@sincpro/client-framework";
import {
  entityView,
  ServiceButton,
  useRecordPlacement,
  useReplace,
  UserWorkspace,
} from "@sincpro/web-framework";
import { Callout, Record } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { servidorVentas } from "./support/servidor";
import {
  clienteMeta,
  clientes,
  FACTURA_GRANDE,
  facturaMeta,
  facturas,
} from "./support/ventas";

const meta: Meta = {
  title: "Casos de uso/98 · Lo que pregunta, tipado; lo registrado, en su lugar",
  parameters: {
    docs: {
      description: {
        component:
          "Lo que una acción pregunta (`ask`) llega a `run` **con el tipo que el propio `ask` dice** (`AnswersOf`): una elección, sus valores; un campo obligatorio, dado; uno opcional, quizá ausente — sin `String(…)` ni casts. Y una pantalla dibujada a mano —lo que un formulario acaba de registrar— se ubica sola (`useRecordPlacement()`: tarjeta en un modal, página en otro lado) y pone en su lugar la ficha registrada (`useReplace()`), sin recibir `api`.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const PRIORIDADES = [
  { value: "ALTA", label: "Alta" },
  { value: "NORMAL", label: "Normal" },
] as const;

/** `run` destructures what it asked: `prioridad` is "ALTA" | "NORMAL", `nota` maybe missing. */
function Anotar() {
  const [anotado, setAnotado] = useState("—");
  return (
    <div className="flex flex-col items-start gap-3 p-6">
      <ServiceButton
        label="Anotar…"
        ask={[
          {
            name: "prioridad",
            label: "Prioridad",
            choices: PRIORIDADES,
            initial: "ALTA",
            required: true,
          },
          { name: "nota", label: "Nota", widget: "textarea" },
        ]}
        run={async ({ prioridad, nota }) => {
          setAnotado(`${prioridad} · ${nota ?? "sin nota"}`);
        }}
      />
      <p data-testid="anotado">Anotado: {anotado}</p>
    </div>
  );
}

export const LoQuePreguntaLlegaTipado: Story = {
  render: () => <Anotar />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(document.body);
    await userEvent.click(await canvas.findByRole("button", { name: "Anotar…" }));
    const dialogo = within(await page.findByRole("dialog"));
    await userEvent.type(
      await dialogo.findByRole("textbox", { name: "Nota" }),
      "Llamar el lunes",
    );
    // The priority goes as it started; the note as written — each as its own type.
    await userEvent.click(dialogo.getByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(canvas.getByTestId("anotado")).toHaveTextContent(
        "Anotado: ALTA · Llamar el lunes",
      ),
    );
  },
};

/** What a form just registered, drawn by hand: where it sits and where it leads, read from its view. */
function ClienteRegistrado() {
  const replace = useReplace();
  return (
    <Record placement={useRecordPlacement()} identity={{ title: "Cliente registrado" }}>
      <Record.Rail>
        <Record.Dock
          actions={[
            {
              id: "ver",
              label: "Ver su primera factura",
              primary: true,
              onSelect: () => replace(facturas.ref(FACTURA_GRANDE)),
            },
          ]}
        />
      </Record.Rail>
      <Record.Paper>
        <Callout tone="good" title="Cuenta creada">
          Ya puede comprar a crédito.
        </Callout>
      </Record.Paper>
    </Record>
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
      entityView(clientes, { operations, name: "Clientes", record: ClienteRegistrado }),
      entityView(facturas, { operations, name: "Facturas" }),
    ],
    [operations],
  );
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <UserWorkspace
        operations={operations}
        transport={transport}
        views={views}
        entities={[clientes, facturas]}
        start={clientes.ref("C-001")}
        metas={{ [facturas.key]: facturaMeta, [clientes.key]: clienteMeta }}
      />
    </div>
  );
}

export const LoRegistradoLlevaASuFicha: Story = {
  render: () => <App />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      await canvas.findByRole("heading", { name: "Cliente registrado" }),
    ).toBeVisible();
    await userEvent.click(
      await canvas.findByRole("button", { name: "Ver su primera factura" }),
    );
    // The invoice takes the view's place: the registered screen is gone, not left behind.
    await expect(await canvas.findByRole("heading", { name: FACTURA_GRANDE })).toBeVisible();
    await waitFor(() =>
      expect(canvas.queryByRole("heading", { name: "Cliente registrado" })).toBeNull(),
    );
  },
};
