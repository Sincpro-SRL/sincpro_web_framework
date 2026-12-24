import { restOperations, restTransport } from "@sincpro/client-framework";
import {
  Action,
  ChoiceTag,
  entityView,
  ListScreen,
  NextStageTag,
  presented,
  RecordScreen,
  SincproApp,
  type Uploads,
  useListing,
} from "@sincpro/web-framework";
import { Callout } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { ArrowRight } from "lucide-react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { CAMINO } from "./support/importaciones";
import { operations as commands } from "./support/imports-contract/imports/adapters/generated/client";
import { shipments as generated } from "./support/imports-contract/imports/adapters/generated/entities";
import type {
  ResponseStartUpload,
  Shipment,
} from "./support/imports-contract/imports/domain/generated";

/** Where `stories/support/imports-contract/imports_service.py` listens. */
const SERVICIO = "http://127.0.0.1:8765";

const meta: Meta = {
  title: "Casos de uso/117 · Con el servicio de verdad",
  // Not in `make test`: it needs the Python service running. Everything it proves against a
  // server in memory, story 116 proves on every change.
  tags: ["!test"],
  parameters: {
    docs: {
      description: {
        component:
          'Las pantallas de la historia 116, sin nada simulado: el modelo, las rutas y los Commands salen del contrato que publica un servicio de `sincpro_framework`, y cada clic es un pedido HTTP.\n\nPara abrirla, en `stories/support/imports-contract/`:\n\n```bash\npip install "sincpro-framework[fastapi]"\nuvicorn imports_service:app --port 8765\n```\n\nCada historia vuelve a las mismas once importaciones al empezar, así que da siempre lo mismo.',
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const importaciones = presented(generated, {
  stages: CAMINO,
  tones: { state: { received: "good", cancelled: "bad" } },
  columns: ["code", "supplier", "country", "state", "value"],
});

function Importaciones() {
  return (
    <ListScreen listing={useListing(importaciones)} views={["table"]}>
      <ListScreen.Metrics>
        <ListScreen.Stages sums={["value"]} />
      </ListScreen.Metrics>
      <ListScreen.Column<Shipment>
        name="state"
        cell={({ row }) => (
          <span className="flex flex-wrap items-center gap-1.5">
            <ChoiceTag entity={importaciones} field="state" value={row.state} />
            <NextStageTag entity={importaciones} record={row} />
          </span>
        )}
      />
    </ListScreen>
  );
}

function UnaImportacion() {
  return (
    <RecordScreen entity={importaciones}>
      <RecordScreen.Stages />
      <RecordScreen.Actions>
        <Action
          id="avanzar"
          label="Pasar a la siguiente"
          icon={ArrowRight}
          primary
          command="advance"
          when={{ field: "state", operator: "not in", value: ["received", "cancelled"] }}
        />
      </RecordScreen.Actions>
    </RecordScreen>
  );
}

const transport = restTransport({ base: SERVICIO });
const operations = restOperations(transport);

/** The application's own Command says where the bytes go; the save names what was sent. */
const uploads: Uploads = {
  publish: async (file, { id, field }) => {
    const { upload_id, key } = await operations.call<ResponseStartUpload>(
      commands.CommandStartUpload,
      {
        shipment_id: id ?? "",
        field,
        name: file.name,
      },
    );
    return {
      link: `/files/uploads/${upload_id}`,
      value: { key, name: file.name, content_type: file.type, size: file.size },
    };
  },
};

const views = [
  entityView(importaciones, {
    operations,
    name: "Importaciones",
    list: Importaciones,
    record: UnaImportacion,
  }),
];

/** The same eleven imports every time, or `false` when nobody listens there. */
const empezarDeNuevo = async () => ({
  escucha: await fetch(`${SERVICIO}/_reset`, { method: "POST" }).then(
    (answer) => answer.ok,
    () => false,
  ),
});

const Pantalla = ({ abre, escucha }: { abre?: string; escucha: boolean }) =>
  escucha ? (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
        operations={operations}
        transport={transport}
        uploads={uploads}
        views={views}
        entities={[importaciones]}
        start={abre === undefined ? importaciones.ref() : importaciones.ref(abre)}
      />
    </div>
  ) : (
    <Callout tone="warn" title="El servicio no está en marcha">
      Está en stories/support/imports-contract/: uvicorn imports_service:app --port 8765
    </Callout>
  );

const importacion = (n: number) =>
  `0190000000007000800000000000${String(n).padStart(4, "0")}`;
const descripcion = (story: string) => ({ docs: { description: { story } } });

/** How many each stage says, in order. */
const cifras = (root: HTMLElement) =>
  within(within(root).getByRole("group", { name: "Etapa" }))
    .getAllByRole("button")
    .map((one) => Number(/\d+/.exec(one.textContent ?? "")?.[0]));

export const CuantosHay: Story = {
  parameters: descripcion(
    "Seis cifras con lo que suman, y una sola pregunta agrupada. Al tocar «Factura» quedan sus cuatro, y buscar vuelve a contar.",
  ),
  loaders: [empezarDeNuevo],
  render: (_args, { loaded }) => <Pantalla escucha={loaded["escucha"] as boolean} />,
  play: async ({ canvasElement, loaded }) => {
    if (!loaded["escucha"]) return;
    const canvas = within(canvasElement);
    await waitFor(() => expect(cifras(canvasElement)).toEqual([2, 4, 2, 0, 1, 1]));
    const pedidas = (await (await fetch(`${SERVICIO}/_asked`)).json()) as string[];
    await expect(
      pedidas.filter((one) => decodeURIComponent(one).includes("group_by")),
    ).toHaveLength(1);

    const factura = within(canvas.getByRole("group", { name: "Etapa" })).getByRole("button", {
      name: /Factura/,
    });
    // 134 900: what the service adds up over its four.
    await expect(factura).toHaveTextContent(/134.?900/);
    await userEvent.click(factura);
    await waitFor(() => expect(canvasElement.querySelectorAll("tbody tr")).toHaveLength(4));
    await userEvent.type(canvas.getByRole("combobox", { name: "Buscar" }), "IMP-003{Enter}");
    await waitFor(() => expect(cifras(canvasElement)).toEqual([0, 1, 0, 0, 0, 0]));
  },
};

export const SubirElPdfYSeguir: Story = {
  parameters: descripcion(
    "El servicio rechaza una foto donde va un PDF y dice por qué; toma el PDF, guarda, y la importación pasa de etapa. El enlace descarga los mismos bytes que se subieron.",
  ),
  loaders: [empezarDeNuevo],
  render: (_args, { loaded }) => (
    <Pantalla abre={importacion(1)} escucha={loaded["escucha"] as boolean} />
  ),
  play: async ({ canvasElement, loaded }) => {
    if (!loaded["escucha"]) return;
    const canvas = within(canvasElement);
    await canvas.findByText("0 de 2");
    const subir = (file: File) =>
      userEvent.upload(
        canvasElement.querySelector<HTMLInputElement>('input[type="file"]')!,
        file,
        { applyAccept: false },
      );
    await subir(new File(["\x89PNG\r\n\x1a\n0000"], "foto.png", { type: "image/png" }));
    await canvas.findByText(/Este tipo de archivo no se acepta/);
    // The file was refused, not the connection: sending it again would be refused again.
    await expect(canvas.queryByRole("button", { name: "Enviar de nuevo" })).toBeNull();

    await subir(new File(["%PDF-1.7 factura"], "factura.pdf", { type: "application/pdf" }));
    await canvas.findByText("1 de 2");
    await userEvent.type(canvas.getByRole("textbox", { name: /N\.º de factura/ }), "CI-9001");
    await canvas.findByText("Está todo");
    // Typed after the file, and the file is still there.
    await expect(
      canvas.getByRole("button", { name: "Factura en PDF Cambiar" }),
    ).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull());
    // Saved, it is the record's: it may be changed, no longer taken back.
    await waitFor(() => expect(canvas.queryByRole("button", { name: "Quitar" })).toBeNull());

    await userEvent.click(canvas.getByRole("button", { name: "Pasar a la siguiente" }));
    await canvas.findByText("Antes de «Packing list»");
    await expect(canvas.getByRole("button", { name: "factura.pdf" })).toBeVisible();
    const enlace = canvas.getByRole("link", { name: "Descargar" });
    await expect(enlace).toHaveAttribute("download", "factura.pdf");
    const bajado = await fetch(new URL(enlace.getAttribute("href") ?? "", SERVICIO));
    await expect(await bajado.text()).toBe("%PDF-1.7 factura");
  },
};

export const ElServidorDecide: Story = {
  parameters: descripcion(
    "Con todo lo de su etapa, avanza. A la siguiente le falta un dato: la pantalla lo avisa antes, y si igual se intenta, el servidor lo rechaza con su motivo.",
  ),
  loaders: [empezarDeNuevo],
  render: (_args, { loaded }) => (
    <Pantalla abre={importacion(6)} escucha={loaded["escucha"] as boolean} />
  ),
  play: async ({ canvasElement, loaded }) => {
    if (!loaded["escucha"]) return;
    const canvas = within(canvasElement);
    await canvas.findByText("Está todo");
    await userEvent.click(canvas.getByRole("button", { name: "Pasar a la siguiente" }));
    await canvas.findByText("Antes de «Embarque»");
    await userEvent.type(
      canvas.getByRole("textbox", { name: /Conocimiento de embarque/ }),
      "BL-900",
    );
    await canvas.findByText("1 de 2");
    await userEvent.click(canvas.getByRole("button", { name: "Guardar" }));
    // Saved and read back: until then the button says «Guardando…» in place of the actions.
    await userEvent.click(
      await canvas.findByRole("button", { name: "Pasar a la siguiente" }),
    );
    await within(document.body).findByText(/cannot reach shipped: arrives_at/);
  },
};
