import { BoundedContext, Command, servicesWith } from "@sincpro/client-framework";
import {
  Connectivity,
  type FileSharing,
  type Preference,
  Preferences,
  type UserNotifier,
} from "@sincpro/client-framework/device";
import {
  browserDownloads,
  browserNetwork,
  browserPreferences,
  toastNotifier,
  UserNotices,
} from "@sincpro/web-framework";
import { Button, ToastProvider } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState, useSyncExternalStore } from "react";
import { expect, spyOn, userEvent, waitFor, within } from "storybook/test";

const meta: Meta = {
  title: "Casos de uso/140 · El navegador como dispositivo",
  parameters: {
    docs: {
      description: {
        component:
          "Un caso de uso que entrega un archivo o le avisa algo a la persona no sabe si corre en la web o en un teléfono: pide un puerto del client (`FileSharing`, `UserNotifier`, `PreferenceStore`, `Network`). Estas son las piezas del navegador: **`browserDownloads`** lo descarga, **`toastNotifier`** con **`UserNotices`** lo avisa, **`browserPreferences`** guarda lo que eligió cada persona y **`browserNetwork`** dice si hay red. El mismo caso de uso corre en el teléfono con las suyas.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/* ── El caso de uso: no conoce la web ──────────────────────────────────────────────────────── */

const separador: Preference<string> = {
  name: "extracto.separador",
  initial: ";",
  read: (kept) => (typeof kept === "string" ? kept : undefined),
};

class CommandExportarExtracto extends Command<void> {}
type PagosDependencies = {
  notifier: UserNotifier;
  files: FileSharing;
  preferences: Preferences;
};
const { Feature } = servicesWith<PagosDependencies>();
class ExportarExtracto extends Feature<CommandExportarExtracto, void> {
  async execute() {
    const key = "extracto";
    this.notifier.notify({ key, title: "Preparando el extracto", variant: "loading" });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const fila = (...celdas: string[]) => celdas.join(this.preferences.get(separador));
    await this.files.share({
      name: "extracto-2026-12.csv",
      type: "text/csv",
      content: [fila("cuota", "monto"), fila("C-1", "60,00 é")].join("\n"),
    });
    this.notifier.notify({
      key,
      title: "Extracto listo",
      message: "Está en tus descargas",
      variant: "success",
      actions: [{ label: "Ver cuotas", intent: "cuotas" }],
    });
  }
}

/* ── La aplicación: le da las piezas del navegador ─────────────────────────────────────────── */

const SERVIDOR = { contesta: true };

function nuevaAplicacion() {
  const notifier = toastNotifier();
  const preferences = new Preferences(browserPreferences());
  const connectivity = new Connectivity(browserNetwork(), {
    serverAnswers: async () => SERVIDOR.contesta,
    askAgainAfter: 100,
  });
  const pagosBoundedContext = new BoundedContext<PagosDependencies>("pagos")
    .addDependency("notifier", notifier)
    .addDependency("files", browserDownloads())
    .addDependency("preferences", preferences);
  pagosBoundedContext.feature(CommandExportarExtracto, ExportarExtracto, {
    name: "ExportarExtracto",
  });
  return { notifier, preferences, connectivity, pagosBoundedContext };
}

function Aplicacion() {
  const [{ notifier, preferences, connectivity, pagosBoundedContext }] =
    useState(nuevaAplicacion);
  const conInternet = useSyncExternalStore(connectivity.watch, () => connectivity.online);
  const elegido = useSyncExternalStore(preferences.watch, () => preferences.get(separador));
  const [pantalla, setPantalla] = useState("inicio");
  return (
    <ToastProvider>
      <UserNotices notifier={notifier} onIntent={setPantalla} />
      <div className="flex flex-col items-start gap-3 p-6">
        <p>{conInternet ? "Con internet" : "Sin internet"}</p>
        <p>Separador: {elegido}</p>
        <p>Pantalla: {pantalla}</p>
        <div className="flex gap-2">
          {["Ana", "Luis"].map((persona) => (
            <Button
              key={persona}
              role="secondary"
              onClick={() => void preferences.load(persona)}
            >
              Entra {persona}
            </Button>
          ))}
          <Button role="secondary" onClick={() => void preferences.set(separador, "|")}>
            Separar con barra
          </Button>
          <Button
            onClick={() => void pagosBoundedContext.execute(new CommandExportarExtracto())}
          >
            Exportar
          </Button>
        </div>
      </div>
    </ToastProvider>
  );
}

const sinNadaGuardado = () => {
  for (const key of Object.keys(localStorage))
    if (key.startsWith("sincpro/preferences/")) localStorage.removeItem(key);
  SERVIDOR.contesta = true;
};

export const UnCasoDeUsoEntregaYAvisa: Story = {
  render: () => <Aplicacion />,
  beforeEach: sinNadaGuardado,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const entregados: { name: string; content: Promise<string> }[] = [];
    const click = spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      const content = fetch(this.href).then((answer) => answer.text());
      entregados.push({ name: this.download, content });
    });
    await userEvent.click(canvas.getByRole("button", { name: "Exportar" }));
    await expect(await page.findByText("Preparando el extracto")).toBeVisible();
    // The second notice takes the place of the first: it is the same one.
    await expect(await page.findByText("Extracto listo")).toBeVisible();
    await waitFor(() => expect(page.queryByText("Preparando el extracto")).toBeNull());
    await expect(entregados.map((one) => one.name)).toEqual(["extracto-2026-12.csv"]);
    await expect(await entregados[0]?.content).toBe("cuota;monto\nC-1;60,00 é");
    click.mockRestore();
    // It leads to an intent; which screen that is, the application says.
    await userEvent.click(page.getByRole("button", { name: "Ver cuotas" }));
    await expect(await canvas.findByText("Pantalla: cuotas")).toBeVisible();
  },
};

export const LoQueEligioCadaPersona: Story = {
  render: () => <Aplicacion />,
  beforeEach: () => {
    sinNadaGuardado();
    // Kept by an older version, and nobody can read it: it takes nothing else with it.
    localStorage.setItem("sincpro/preferences/Ana/otra", "{");
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: "Entra Ana" }));
    await userEvent.click(canvas.getByRole("button", { name: "Separar con barra" }));
    await expect(await canvas.findByText("Separador: |")).toBeVisible();
    // Another person on the same computer never sees it, and hers is there when she is back.
    await userEvent.click(canvas.getByRole("button", { name: "Entra Luis" }));
    await expect(await canvas.findByText("Separador: ;")).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: "Entra Ana" }));
    await expect(await canvas.findByText("Separador: |")).toBeVisible();
    // The next day, the application starts over.
    const maniana = new Preferences(browserPreferences());
    await maniana.load("Ana");
    await expect(maniana.get(separador)).toBe("|");
  },
};

export const InternetEsQueElServidorContesta: Story = {
  render: () => <Aplicacion />,
  beforeEach: () => {
    sinNadaGuardado();
    const onLine = spyOn(navigator, "onLine", "get").mockReturnValue(true);
    return () => onLine.mockRestore();
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(await canvas.findByText("Con internet")).toBeVisible();
    const browserSays = (connected: boolean) => {
      spyOn(navigator, "onLine", "get").mockReturnValue(connected);
      window.dispatchEvent(new Event(connected ? "online" : "offline"));
    };
    browserSays(false);
    await expect(await canvas.findByText("Sin internet")).toBeVisible();
    // The network is back and the server does not answer: still none, until it does.
    SERVIDOR.contesta = false;
    browserSays(true);
    await new Promise((resolve) => setTimeout(resolve, 250));
    await expect(canvas.getByText("Sin internet")).toBeVisible();
    SERVIDOR.contesta = true;
    await expect(await canvas.findByText("Con internet")).toBeVisible();
  },
};
