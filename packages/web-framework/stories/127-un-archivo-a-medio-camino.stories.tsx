import { TransportError } from "@sincpro/client-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { compuerta } from "./support/compuerta";
import {
  ACTA_NUEVA,
  App,
  CAJA,
  CON_FOTOS,
  filaDe,
  filas,
  input,
  LISTA,
  nombres,
  NUEVA,
  PORTON,
  RECLAMO_NUEVO,
  SELLO,
  servicio,
  SIN_FOTOS,
  tanda,
} from "./support/entregas";

const meta: Meta = {
  title: "Casos de uso/127 · Un archivo a medio camino",
  parameters: {
    docs: {
      description: {
        component:
          "Entre que se da una foto y que el registro la guarda pasan segundos, y en ellos pasa de todo: se guarda, se descarta, se pasa al siguiente, se corta la conexión. **Lo que se dio no se pierde sin decirlo.** Un guardado espera a las que están subiendo —también a las que se suman mientras espera—; si una no llega, no guarda, dice cuál y lleva hasta ella; tampoco crea sin una que falló lo que después no se podrá tocar. Una que falló sigue a la vista después de guardar, aunque el registro sea nuevo, con su «Reintentar». «Descartar» corta también las que estaban subiendo. Irse con una a medio camino pregunta, como con algo escrito. Y cuando es el servicio el que pone el archivo en el registro, el guardado apretado mientras subía va después, sobre lo que quedó.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

type Canvas = ReturnType<typeof within>;
const boton = (canvas: Canvas, name: string) => canvas.findByRole("button", { name });
/** Una que no llega: vacía, para que el servicio la reconozca. */
const conFalla = () => new File([], "Movida.png", { type: "image/png" });
const subiendo = (canvas: Canvas) => canvas.queryAllByRole("progressbar");
const pestana = (canvas: Canvas, name: RegExp) => canvas.findByRole("tab", { name });
const corte = () => {
  throw new TypeError("Failed to fetch");
};

const alGuardar = compuerta();
const deSumar = servicio({ guarda: alGuardar.pasar });

/** Con el guardado en viaje llega otra foto: la primera ya está guardada, y no se manda de nuevo. */
export const OtraMientrasSeGuardaba: Story = {
  render: () => <App de={deSumar} abre={SIN_FOTOS} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await pestana(canvas, /Fotos/);
    const [primera, segunda] = tanda(2) as [File, File];
    await userEvent.upload(input(canvasElement), primera);
    await waitFor(() => expect(nombres(canvas)).toEqual(["IMG_1.png"]));
    alGuardar.cerrar();
    await userEvent.click(await boton(canvas, "Guardar"));
    await waitFor(() => expect(alGuardar.esperando()).toBe(1));
    await userEvent.upload(input(canvasElement), segunda);
    await waitFor(() => expect(nombres(canvas)).toEqual(["IMG_1.png", "IMG_2.png"]));
    alGuardar.abrir();
    await waitFor(async () => expect(await boton(canvas, "Guardar")).toBeEnabled());
    await userEvent.click(await boton(canvas, "Guardar"));
    await waitFor(() => expect(deSumar.guardados).toHaveLength(2));
    await expect(deSumar.guardados[1]).toEqual({
      fotos: [
        expect.objectContaining({ key: "entregas/up-1" }),
        expect.objectContaining({ key: "entregas/up-2" }),
      ],
    });
  },
};

let faltaCortar = true;
const deNacer = servicio({
  llegada: (link) => {
    if (link.endsWith("up-1") && faltaCortar) {
      faltaCortar = false;
      corte();
    }
  },
});

/** Una entrega nueva se guarda sin la foto que falló: la foto sigue ahí, para mandarla de nuevo. */
export const LaNuevaNoPierdeLaQueFallo: Story = {
  render: () => <App de={deNacer} abre={NUEVA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: "Guía" }), "GR-0421");
    await userEvent.upload(input(canvasElement), tanda(2));
    await waitFor(() => expect(subiendo(canvas)).toEqual([]));
    await userEvent.click(await boton(canvas, "Guardar"));
    await canvas.findByRole("heading", { level: 1, name: "GR-0421" });
    await expect(nombres(canvas)).toEqual(["IMG_2.png", "IMG_1.png"]);
    await userEvent.click(
      filaDe(canvas, "IMG_1.png").getByRole("button", { name: /Reintentar/ }),
    );
    // La otra ya está guardada: ésta va después.
    await waitFor(() =>
      expect(canvas.queryByRole("button", { name: /Reintentar/ })).toBeNull(),
    );
    await userEvent.click(await boton(canvas, "Guardar"));
    await waitFor(() =>
      expect(deNacer.guardados.at(-1)).toEqual({
        fotos: [
          expect.objectContaining({ name: "IMG_2.png" }),
          expect.objectContaining({ key: expect.stringMatching(/up-/) }),
        ],
      }),
    );
  },
};

const dePila = servicio({
  llegada: (link) => {
    if (link.endsWith("up-1")) corte();
  },
});

/** «Guardar y nuevo» no pasa a la siguiente con una foto que falló: la foto es de ésta. */
export const LaSiguienteEspera: Story = {
  render: () => <App de={dePila} abre={NUEVA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const guia = () => canvas.findByRole("textbox", { name: "Guía" });
    await userEvent.type(await guia(), "GR-0422");
    await userEvent.upload(input(canvasElement), tanda(1));
    await canvas.findByRole("button", { name: /Reintentar/ });
    await userEvent.click(await boton(canvas, "Guardar y nuevo"));
    await canvas.findByRole("heading", { level: 1, name: "GR-0422" });
    await expect(await guia()).toHaveValue("GR-0422");
    await expect(canvas.getByRole("button", { name: /Reintentar/ })).toBeVisible();
    // Sin ella, se queda quieto: no hay nada más que guardar.
    await userEvent.click(
      filaDe(canvas, "IMG_1.png").getByRole("button", { name: /Quitar/ }),
    );
    await waitFor(() => expect(canvas.queryByText("IMG_1.png")).toBeNull());
    await expect(dePila.guardados).toHaveLength(1);
  },
};

const enCamino = compuerta();
const deAvisar = servicio({
  llegada: async () => {
    await enCamino.pasar();
    corte();
  },
});

/** Se guarda desde otra pestaña y la foto no llega: no se guarda, se dice, y lleva hasta ella. */
export const ElGuardadoDiceQueNoLlego: Story = {
  render: () => <App de={deAvisar} abre={SIN_FOTOS} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: "Guía" }), " bis");
    enCamino.cerrar();
    await userEvent.upload(input(canvasElement), tanda(1));
    await waitFor(() => expect(subiendo(canvas)).toHaveLength(1));
    await userEvent.click(await pestana(canvas, /Papeles/));
    await userEvent.click(await boton(canvas, "Guardar"));
    await boton(canvas, "Guardando…");
    enCamino.abrir();
    await expect(
      (await canvas.findAllByText(/Un archivo no llegó y no se guardó/))[0],
    ).toBeVisible();
    await userEvent.click(await canvas.findByRole("button", { name: /^Fotos/ }));
    await waitFor(async () =>
      expect(await pestana(canvas, /Fotos/)).toHaveAttribute("aria-selected", "true"),
    );
    await expect(
      filaDe(canvas, "IMG_1.png").getByRole("button", { name: /Reintentar/ }),
    ).toBeVisible();
    await expect(deAvisar.guardados).toEqual([]);
  },
};

const deCortar = servicio({ llegada: enCamino.pasar });

/** «Descartar» corta las que estaban subiendo: ninguna aparece después en un registro limpio. */
export const DescartarCortaLasQueSuben: Story = {
  render: () => <App de={deCortar} abre={CON_FOTOS} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("list", { name: "Fotos" });
    await userEvent.type(canvas.getByRole("textbox", { name: "Guía" }), " bis");
    enCamino.cerrar();
    await userEvent.upload(input(canvasElement), tanda(3));
    await waitFor(() => expect(enCamino.esperando()).toBe(3));
    await userEvent.click(await boton(canvas, "Descartar"));
    enCamino.abrir();
    await new Promise((listo) => setTimeout(listo, 200));
    await expect(nombres(canvas)).toEqual([PORTON, CAJA, SELLO].map(({ name }) => name));
    await expect(canvas.queryByRole("button", { name: "Guardar" })).toBeNull();
  },
};

const deIrse = servicio({ llegada: enCamino.pasar });

/** Pasar al registro siguiente la cortaría: mientras sube no se ofrece, e irse pregunta. */
export const IrseMientrasSube: Story = {
  render: () => <App de={deIrse} abre={LISTA} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const pagina = within(canvasElement.ownerDocument.body);
    const siguiente = () => canvas.queryByRole("button", { name: /siguiente/i });
    await userEvent.click(await canvas.findByRole("row", { name: /GR-0418/ }));
    await canvas.findByRole("list", { name: "Fotos" });
    await waitFor(() => expect(siguiente()).toBeVisible());
    enCamino.cerrar();
    await userEvent.upload(input(canvasElement), tanda(1));
    await waitFor(() => expect(subiendo(canvas)).toHaveLength(1));
    await waitFor(() => expect(siguiente()).toBeNull());
    await step("volver a la lista pregunta, y quedarse la deja subiendo", async () => {
      await userEvent.click(canvas.getByRole("link", { name: "Entregas" }));
      const pregunta = await pagina.findByRole("dialog");
      await userEvent.click(
        within(pregunta).getByRole("button", { name: "Seguir editando" }),
      );
      await waitFor(() => expect(pagina.queryByRole("dialog")).toBeNull());
      enCamino.abrir();
      await waitFor(() => expect(subiendo(canvas)).toEqual([]));
      await expect(nombres(canvas)).toHaveLength(4);
    });
  },
};

const deRechazar = servicio({
  guarda: () => {
    throw new TransportError("/entregas", 422, {
      kind: "invalid",
      reason: "VALIDATION",
      next_step: "fix_request",
      retryable: false,
      errors: [
        { pointer: "#/values/guia", detail: "Esa guía ya existe." },
        { pointer: "#/values/fotos/1", detail: "La foto está movida." },
      ],
      extensions: {},
    });
  },
});

/** Lo rechazado de una foto recién dada se dice con lo demás, y lleva a las fotos. */
export const LoRechazadoDeUnaFoto: Story = {
  render: () => <App de={deRechazar} abre={SIN_FOTOS} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await pestana(canvas, /Fotos/);
    await userEvent.upload(input(canvasElement), tanda(2));
    await waitFor(() => expect(nombres(canvas)).toHaveLength(2));
    await userEvent.click(await pestana(canvas, /Papeles/));
    await userEvent.click(await boton(canvas, "Guardar"));
    await expect(await canvas.findByRole("button", { name: /^Guía/ })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: /^Fotos/ }));
    await waitFor(async () =>
      expect(await pestana(canvas, /Fotos/)).toHaveAttribute("aria-selected", "true"),
    );
  },
};

const delServicio = servicio({ llegada: enCamino.pasar, poneSolo: true });

/** El servicio pone la foto en el registro: con otra quitada sin guardar, no se pierde ninguna de
 *  las dos cosas, y el guardado apretado mientras subía va después. */
export const LaPoneElServicio: Story = {
  render: () => <App de={delServicio} abre={CON_FOTOS} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await canvas.findByRole("list", { name: "Fotos" });
    await userEvent.click(filaDe(canvas, CAJA.name).getByRole("button", { name: /Quitar/ }));
    await waitFor(() => expect(nombres(canvas)).toEqual([PORTON.name, SELLO.name]));
    enCamino.cerrar();
    await userEvent.upload(input(canvasElement), tanda(1));
    await waitFor(() => expect(enCamino.esperando()).toBe(1));
    await userEvent.click(await boton(canvas, "Guardar"));
    enCamino.abrir();
    await waitFor(() => expect(delServicio.guardados).toHaveLength(1));
    await expect(delServicio.guardados[0]).toEqual({
      fotos: [PORTON, SELLO, expect.objectContaining({ name: "IMG_1.png" })],
    });
    await waitFor(() =>
      expect(nombres(canvas)).toEqual([PORTON.name, SELLO.name, "IMG_1.png"]),
    );
    await expect(canvas.queryByText(/no se guardó/)).toBeNull();
  },
};

let seRechaza = true;
const deReclamar = servicio({
  llegada: async (_, file) => {
    await enCamino.pasar();
    if (file.size === 0) corte();
  },
  guarda: () => {
    if (!seRechaza) return;
    seRechaza = false;
    throw new TransportError("/reclamos", 422, {
      kind: "invalid",
      reason: "VALIDATION",
      next_step: "fix_request",
      retryable: false,
      errors: [
        { pointer: "#/motivo", detail: "Falta decir qué pasó." },
        { pointer: "#/cajas", detail: "Falta decir qué cajas." },
      ],
      extensions: {},
    });
  },
});

/** Un registro que se llama por lo que se escribe en él: escribirlo no corta lo que sube. Y lo
 *  rechazado de una lista que uno nuevo todavía no tiene se dice, sin llevar a ningún lado. */
export const ElCodigoSeEscribeDespues: Story = {
  render: () => <App de={deReclamar} abre={RECLAMO_NUEVO} />,
  play: async ({ canvasElement, step }) => {
    const canvas = within(canvasElement);
    const codigo = await canvas.findByRole("textbox", { name: "Código" });
    enCamino.cerrar();
    await userEvent.upload(input(canvasElement), tanda(2));
    await waitFor(() => expect(enCamino.esperando()).toBe(2));
    await userEvent.type(codigo, "R-7");
    await expect(subiendo(canvas)).toHaveLength(2);
    enCamino.abrir();
    await waitFor(() => expect(subiendo(canvas)).toEqual([]));
    await expect(nombres(canvas)).toEqual(["IMG_1.png", "IMG_2.png"]);
    await userEvent.click(await boton(canvas, "Guardar"));
    await expect(await canvas.findByRole("button", { name: /^Motivo/ })).toBeVisible();
    await expect(canvas.getByText(/Falta decir qué cajas/)).toBeVisible();
    await expect(canvas.queryByRole("button", { name: /^Cajas/ })).toBeNull();
    await expect(await pestana(canvas, /Fotos/)).toHaveAttribute("aria-selected", "true");
    await expect(filas(canvas)).toHaveLength(2);
    await step("guardado gana sus cajas, y sigue donde falta una foto", async () => {
      await userEvent.type(canvas.getByRole("textbox", { name: "Motivo" }), "Llegó mojado");
      await userEvent.upload(input(canvasElement), conFalla());
      await canvas.findByRole("button", { name: /Reintentar/ });
      await userEvent.click(await boton(canvas, "Guardar"));
      await canvas.findByRole("heading", { level: 1, name: "R-7" });
      await expect(await pestana(canvas, /Cajas/)).toHaveAttribute("aria-selected", "false");
      await expect(await pestana(canvas, /Fotos/)).toHaveAttribute("aria-selected", "true");
      await expect(canvas.getByRole("button", { name: /Reintentar/ })).toBeVisible();
    });
  },
};

const deFirmar = servicio({ llegada: (_, file) => (file.size === 0 ? corte() : undefined) });

/** Lo que no se puede tocar después de creado no se crea sin la foto que falló. */
export const SiDespuesNoSeToca: Story = {
  render: () => <App de={deFirmar} abre={ACTA_NUEVA} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(await canvas.findByRole("textbox", { name: "Código" }), "A-1");
    await userEvent.upload(input(canvasElement), [...tanda(1), conFalla()]);
    await canvas.findByRole("button", { name: /Reintentar/ });
    await userEvent.click(await boton(canvas, "Guardar"));
    await expect(
      (await canvas.findAllByText(/Un archivo no llegó y no se guardó/))[0],
    ).toBeVisible();
    await expect(deFirmar.guardados).toEqual([]);
    await userEvent.click(
      filaDe(canvas, "Movida.png").getByRole("button", { name: /Quitar/ }),
    );
    await userEvent.click(await boton(canvas, "Guardar"));
    await canvas.findByRole("heading", { level: 1, name: "A-1" });
    await expect(deFirmar.guardados).toEqual([{ codigo: "A-1", fotos: ["up-1"] }]);
  },
};
