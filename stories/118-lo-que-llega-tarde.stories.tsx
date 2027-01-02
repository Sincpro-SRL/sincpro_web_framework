import type { OpenedEntity } from "@sincpro/client-framework/entities";
import {
  GlobalContext,
  RecordField,
  type RecordReading,
  Refused,
  useRecord,
} from "@sincpro/web-framework";
import { Block, Button, Callout, Skeleton } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { type Compra, compras, presupuestos, servicioDeCompras } from "./support/compras";
import { metasOfTables } from "./support/entidad";

/** The service of the story being played: its play holds the answers back and lets them go. */
let servicio = servicioDeCompras();

const meta: Meta = {
  title: "Casos de uso/118 · Lo que llega tarde",
  beforeEach: () => {
    servicio = servicioDeCompras();
  },
  parameters: {
    docs: {
      description: {
        component:
          "Entre que se aprieta un botón y contesta el servicio, la persona sigue: abre otro registro, corrige lo que acababa de mandar, o se le corta la red. `useRecord` sabe **de qué registro es cada respuesta**: la que llega tarde nunca cae sobre otro, y la escritura propia nunca se presenta como la de otra persona. Aquí el servicio hace su trabajo en el acto y es la respuesta la que espera hasta que el ejemplo la suelta: lo que se prueba es el orden, no la suerte.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

const descripcion = (story: string) => ({ docs: { description: { story } } });

function Hoja({ compra }: { compra: RecordReading<Compra> }) {
  if (compra.status === "loading") return <Skeleton rows={4} label="Cargando" />;
  if (compra.status === "failed")
    return <Refused error={compra.error} onRetry={compra.reload} />;
  const { edit } = compra;
  return (
    <Block
      title={compra.isNew ? "Compra nueva" : `Compra ${compra.record.proveedor}`}
      actions={
        <>
          <Button size="sm" onClick={compra.reload}>
            Volver a leer
          </Button>
          <Button size="sm" onClick={() => void edit.saveDraft?.()}>
            Guardar borrador
          </Button>
          <Button
            size="sm"
            role="primary"
            busy={edit.isSaving}
            disabled={!edit.dirty}
            onClick={() => void edit.save()}
          >
            Guardar
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        {edit.conflict ? <Callout tone="warn">Otra persona la guardó antes.</Callout> : null}
        {edit.failure === null || Object.keys(edit.errors).length > 0 ? null : (
          <Refused error={edit.failure} />
        )}
        {(["proveedor", "producto", "cantidad", "precio", "total", "nota"] as const).map(
          (name) => (
            <div key={name} data-total={name === "total" ? "" : undefined}>
              <RecordField record={compra} name={name} />
            </div>
          ),
        )}
      </div>
    </Block>
  );
}

const ABIERTAS: Readonly<Record<string, { entidad: OpenedEntity<Compra>; id: string }>> = {
  "Compra 1": { entidad: compras, id: "1" },
  "Compra 2": { entidad: compras, id: "2" },
  "Compra nueva": { entidad: compras, id: "" },
  "Presupuesto 1": { entidad: presupuestos, id: "1" },
};

/** One screen that goes from one record to another: the same hook, another reference. */
function Mesa({ empieza = "Compra 1" }: { empieza?: string }) {
  const [abierta, setAbierta] = useState(empieza);
  const { entidad, id } = ABIERTAS[abierta]!;
  const compra = useRecord(entidad.record, id);
  return (
    <div className="flex max-w-xl flex-col gap-3 p-6">
      <nav aria-label="Registros" className="flex flex-wrap gap-2">
        {Object.keys(ABIERTAS).map((name) => (
          <Button key={name} size="sm" role="ghost" onClick={() => setAbierta(name)}>
            {name}
          </Button>
        ))}
      </nav>
      <Hoja compra={compra} />
    </div>
  );
}

function Compras({ empieza }: { empieza?: string }) {
  const [{ operations, tables }] = useState(servicio);
  return (
    <GlobalContext operations={operations} metas={metasOfTables(tables)} language="es">
      <Mesa empieza={empieza} />
    </GlobalContext>
  );
}

function enPantalla(root: HTMLElement) {
  const canvas = within(root);
  const campo = (name: string) => canvas.findByRole("textbox", { name });
  const boton = (name: string) => canvas.findByRole("button", { name });
  return {
    canvas,
    campo,
    boton,
    apretar: async (name: string) => userEvent.click(await boton(name)),
    escribir: async (name: string, text: string) => {
      await userEvent.clear(await campo(name));
      await userEvent.type(await campo(name), text);
      // Out of the field: user-event says its `change` when a focused one is taken away, in the
      // middle of React's commit, and React stops there.
      await userEvent.tab();
    },
    /** The record as stored is on screen: nothing left to save, nothing on its way. */
    guardado: () =>
      waitFor(async () => {
        const guardar = await boton("Guardar");
        await expect(guardar).toBeDisabled();
        await expect(guardar).not.toHaveAttribute("aria-busy");
      }),
  };
}

export const LaRespuestaDeOtroRegistro: Story = {
  parameters: descripcion(
    "Se guarda la compra 1 y, sin esperar, se abre la 2. A la 1 le contestan que otra persona la guardó antes: ese aviso no aparece en la 2, que se escribe y se guarda como si nada.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, campo, boton, apretar, escribir, guardado } = enPantalla(canvasElement);
    await escribir("Nota", "Urgente");
    servicio.otraPersona("1", { nota: "Sin apuro" });
    servicio.guardados.cerrar();
    await apretar("Guardar");
    await waitFor(() => expect(servicio.guardados.esperando()).toBe(1));
    await apretar("Compra 2");
    await canvas.findByText("Compra Tecnología del Sur");
    await escribir("Nota", "Para el lunes");
    servicio.guardados.abrir();
    // The refusal lands while the other one is being written.
    await escribir("Proveedor", "Tecnología del Norte");
    await expect(canvas.queryByText("Otra persona la guardó antes.")).toBeNull();
    await expect(await boton("Guardar")).not.toHaveAttribute("aria-busy");
    await apretar("Guardar");
    await guardado();
    await expect(await campo("Nota")).toHaveValue("Para el lunes");
    await expect(servicio.guardada("2")?.nota).toBe("Para el lunes");
    await expect(servicio.guardada("1")?.nota).toBe("Sin apuro");
  },
};

export const UnBorradorQueLlegaTarde: Story = {
  parameters: descripcion(
    "Lo mismo con un borrador: el que se guardó en la compra 1 no se vuelve el borrador de la 2, que se guarda sin chocar con nadie.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, apretar, escribir, guardado } = enPantalla(canvasElement);
    await escribir("Nota", "Urgente");
    servicio.guardados.cerrar();
    await apretar("Guardar borrador");
    await waitFor(() => expect(servicio.guardados.esperando()).toBe(1));
    await apretar("Compra 2");
    await canvas.findByText("Compra Tecnología del Sur");
    servicio.guardados.abrir();
    await escribir("Nota", "Para el lunes");
    await apretar("Guardar");
    await guardado();
    await expect(canvas.queryByText("Otra persona la guardó antes.")).toBeNull();
    await expect(servicio.guardada("2")?.nota).toBe("Para el lunes");
  },
};

export const ElMismoNumeroEnOtraEntidad: Story = {
  parameters: descripcion(
    "La compra 1 y el presupuesto 1 llevan el mismo número y son dos registros: lo escrito en uno no aparece en el otro.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, campo, apretar, escribir, guardado } = enPantalla(canvasElement);
    await escribir("Nota", "Urgente");
    await apretar("Presupuesto 1");
    await canvas.findByText("Compra Imprenta Illimani");
    await expect(await campo("Nota")).toHaveValue("");
    await guardado();
  },
};

export const UnaNuevaDespuesDeOtra: Story = {
  parameters: descripcion(
    "Se crea una compra, se mira otra y se pide una nueva: el formulario viene vacío, no con la que se acaba de crear.",
  ),
  render: () => <Compras empieza="Compra nueva" />,
  play: async ({ canvasElement }) => {
    const { canvas, campo, apretar, escribir, guardado } = enPantalla(canvasElement);
    await escribir("Proveedor", "Ferretería Sucre");
    await apretar("Guardar");
    await canvas.findByText("Compra Ferretería Sucre");
    await guardado();
    await apretar("Compra 2");
    await canvas.findByText("Compra Tecnología del Sur");
    await apretar("Compra nueva");
    await canvas.findByRole("heading", { name: "Compra nueva" });
    await expect(await campo("Proveedor")).toHaveValue("");
  },
};

export const SeGuardoYSeCortoLaRed: Story = {
  parameters: descripcion(
    "El guardado entra y la lectura que le sigue falla. Al reintentar vuelve lo guardado junto con lo escrito después, y el siguiente «Guardar» pasa: lo que cambió en el servicio era de uno mismo.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, campo, apretar, escribir, guardado } = enPantalla(canvasElement);
    await escribir("Nota", "Urgente");
    servicio.guardados.cerrar();
    await apretar("Guardar");
    await waitFor(() => expect(servicio.guardados.esperando()).toBe(1));
    await escribir("Nota", "Urgente, para hoy");
    servicio.caer(true);
    servicio.guardados.abrir();
    await canvas.findByText(/Compras no responde/);
    servicio.caer(false);
    await apretar("Reintentar");
    await expect(await campo("Nota")).toHaveValue("Urgente, para hoy");
    await apretar("Guardar");
    await guardado();
    await expect(canvas.queryByText("Otra persona la guardó antes.")).toBeNull();
    await expect(servicio.guardada("1")?.nota).toBe("Urgente, para hoy");
  },
};

export const LeerSinRed: Story = {
  parameters: descripcion(
    "Sin red no contesta nadie. **Leer** no cambia nada, así que se ofrece «Reintentar». **Guardar** pudo haber entrado: ahí se pide volver a leer antes de repetir, y no hay un botón que lo guarde dos veces.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, campo, boton, apretar, escribir } = enPantalla(canvasElement);
    await campo("Nota");
    servicio.cortarLaRed(true);
    await apretar("Compra 2");
    await canvas.findByText(/No se pudo hablar con el servidor/);
    await expect(canvas.queryByText(/No se sabe si se hizo/)).toBeNull();
    await boton("Reintentar");
    servicio.cortarLaRed(false);
    await apretar("Reintentar");
    await canvas.findByText("Compra Tecnología del Sur");
    await escribir("Nota", "Urgente");
    servicio.cortarLaRed(true);
    await apretar("Guardar");
    await canvas.findByText(/No se sabe si se hizo/);
    await expect(canvas.queryByRole("button", { name: "Reintentar" })).toBeNull();
    await expect(await campo("Nota")).toHaveValue("Urgente");
  },
};

export const OtraPersonaGuardaJustoDespues: Story = {
  parameters: descripcion(
    "Entre el guardado propio y su lectura, otra persona escribe la misma nota que se está corrigiendo. Guardar avisa que alguien la guardó antes; lo de la otra persona no se pisa en silencio.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, campo, apretar, escribir } = enPantalla(canvasElement);
    await escribir("Nota", "Urgente");
    servicio.guardados.cerrar();
    await apretar("Guardar");
    await waitFor(() => expect(servicio.guardados.esperando()).toBe(1));
    await escribir("Nota", "Urgente, para hoy");
    servicio.otraPersona("1", { nota: "Anulada por el proveedor" });
    servicio.guardados.abrir();
    await waitFor(async () =>
      expect(await canvas.findByRole("button", { name: "Guardar" })).not.toHaveAttribute(
        "aria-busy",
      ),
    );
    await apretar("Guardar");
    await expect(await canvas.findByText("Otra persona la guardó antes.")).toBeVisible();
    await expect(servicio.guardada("1")?.nota).toBe("Anulada por el proveedor");
    await expect(await campo("Nota")).toHaveValue("Urgente, para hoy");
  },
};

export const EscritoYBorrado: Story = {
  parameters: descripcion(
    "Escribir algo y borrarlo es no haber escrito: al volver a leer aparece lo que guardó la otra persona.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { campo, apretar } = enPantalla(canvasElement);
    await userEvent.type(await campo("Nota"), "x{Backspace}{Tab}");
    servicio.otraPersona("1", { nota: "Llega el martes" });
    await apretar("Volver a leer");
    await waitFor(async () => expect(await campo("Nota")).toHaveValue("Llega el martes"));
  },
};

export const RechazadoYYaCorregido: Story = {
  parameters: descripcion(
    "Se manda una cantidad que el servicio no acepta y se corrige antes de que conteste. El rechazo llega, pero ya no habla de lo que dice el campo.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, boton, apretar, escribir, guardado } = enPantalla(canvasElement);
    await escribir("Cantidad", "0");
    servicio.guardados.cerrar();
    await apretar("Guardar");
    await waitFor(() => expect(servicio.guardados.esperando()).toBe(1));
    await escribir("Cantidad", "3");
    servicio.guardados.abrir();
    await waitFor(async () =>
      expect(await boton("Guardar")).not.toHaveAttribute("aria-busy"),
    );
    await expect(canvas.queryByText("Pide al menos uno.")).toBeNull();
    await apretar("Guardar");
    await guardado();
    await expect(servicio.guardada("1")?.cantidad).toBe("3");
  },
};

export const GuardarConElBorradorEnCamino: Story = {
  parameters: descripcion(
    "«Guardar borrador» dos veces y «Guardar», sin esperar: cada uno sale cuando contestó el anterior, así ninguno choca con el propio.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, apretar, escribir, guardado } = enPantalla(canvasElement);
    await escribir("Nota", "Urgente");
    servicio.guardados.cerrar();
    await apretar("Guardar borrador");
    await apretar("Guardar borrador");
    await apretar("Guardar");
    await waitFor(() => expect(servicio.guardados.esperando()).toBe(1));
    servicio.guardados.abrir();
    await guardado();
    await expect(canvas.queryByText("Otra persona la guardó antes.")).toBeNull();
    await expect(servicio.guardada("1")?.nota).toBe("Urgente");
  },
};

export const LoQueSePropusoSigue: Story = {
  parameters: descripcion(
    "El producto propone su precio, y el total sale de lo que se **ve**: con el precio propuesto primero, con el escrito a mano después. Escribir la nota o volver a leer no lo cambia.",
  ),
  render: () => <Compras />,
  play: async ({ canvasElement }) => {
    const { canvas, campo, apretar, escribir, guardado } = enPantalla(canvasElement);
    // Read only, it is drawn as its text.
    const total = async (amount: string) =>
      expect(await canvas.findByText(amount, { selector: "[data-total] *" })).toBeVisible();
    await escribir("Producto", "Tóner");
    await waitFor(async () => expect(await campo("Precio")).toHaveValue("10"));
    await escribir("Cantidad", "3");
    await total("30");
    await escribir("Precio", "8");
    await total("24");
    await escribir("Nota", "Urgente");
    servicio.lecturas.cerrar();
    await waitFor(() => expect(servicio.lecturas.esperando()).toBeGreaterThan(0));
    servicio.lecturas.abrir();
    await total("24");
    await apretar("Volver a leer");
    await total("24");
    await expect(await campo("Precio")).toHaveValue("8");
    await apretar("Guardar");
    await guardado();
    await expect(servicio.guardada("1")).toMatchObject({ precio: "8", total: "24" });
  },
};
