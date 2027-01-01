import { type OperationTransport, TransportError } from "@sincpro/client-framework";
import {
  GlobalContext,
  InteractionScreen,
  useScreenInteraction,
} from "@sincpro/web-framework";
import { Block, Button, Callout, Field, TextInput } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Component, type ReactNode, useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import {
  revisionInteraction,
  type RevisionState,
  servidorDeRevision,
} from "./support/interaccion";
import { enLaRedLocal } from "./support/red-local";

const meta: Meta = {
  title: "Casos de uso/115 · Un proceso entre varios",
  parameters: {
    docs: {
      description: {
        component:
          "Una **interacción** es un proceso con estado que vive en el servidor y que construyen varias personas. `InteractionScreen` es su pantalla, como `RecordScreen` lo es de un registro y `ListScreen` de muchos: la abre o se une, dice quién más está, dibuja los pasos que el servidor permite ahora (`allowed`) y, si alguien contestó antes, lo dice sin pisar nada.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** A block of the application: it reads the process around it, with no «is it there yet?». */
function Notas() {
  const review = useScreenInteraction<typeof revisionInteraction, RevisionState>(
    revisionInteraction,
  );
  return (
    <ul className="text-meta text-ink">
      {review.state.notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );
}

function Revision({ quien, pago = "PAY-7" }: { quien: string; pago?: string }) {
  const [nota, setNota] = useState("");
  const [motivo, setMotivo] = useState("");
  return (
    <InteractionScreen<typeof revisionInteraction, RevisionState>
      interaction={revisionInteraction}
      id={pago}
      activity="revisando"
    >
      <InteractionScreen.Presence />
      <Notas />
      <InteractionScreen.At status="open">
        <Field label="Nota">
          <TextInput value={nota} onChange={setNota} />
        </Field>
        <InteractionScreen.Gesture
          name="add_note"
          label="Anotar"
          input={{ text: nota }}
          onDone={() => setNota("")}
        />
        <Field label="Motivo">
          <TextInput value={motivo} onChange={setMotivo} />
        </Field>
      </InteractionScreen.At>
      {/* Outside any `At`: what takes these away is the server's `allowed`, not the screen. */}
      <span className="flex flex-wrap gap-2">
        <InteractionScreen.Gesture name="approve" label="Aprobar" primary />
        <InteractionScreen.Gesture
          name="refuse"
          label="Rechazar"
          input={{ reason: motivo }}
          blocked={motivo.trim() === "" ? "Escribe el motivo" : undefined}
        />
      </span>
      <InteractionScreen.At status="approved">
        <Callout tone="good">El pago está aprobado.</Callout>
      </InteractionScreen.At>
      <span className="sr-only">{quien}</span>
    </InteractionScreen>
  );
}

function Mesa({ avisa }: { avisa: boolean }) {
  const servidor = useMemo(() => servidorDeRevision(), []);
  const puertas = useMemo(
    () => ({ Ana: servidor.doorOf("Ana"), Luis: servidor.doorOf("Luis") }),
    [servidor],
  );
  return (
    <div className="grid gap-4 p-6 lg:grid-cols-2">
      {(["Ana", "Luis"] as const).map((quien) => (
        <GlobalContext
          key={quien}
          operations={puertas[quien]}
          language="es"
          notices={avisa ? servidor.notices : undefined}
        >
          <section aria-label={`Pantalla de ${quien}`}>
            <Block title={`Pantalla de ${quien}`}>
              <div className="flex flex-col items-start gap-3">
                <Revision quien={quien} />
              </div>
            </Block>
          </section>
        </GlobalContext>
      ))}
    </div>
  );
}

/** Ana anota y a Luis le aparece; Luis aprueba y a Ana se le van los botones: los pasos son del
 *  servidor, ninguna pantalla repite la regla. */
export const DosPersonas: Story = {
  render: () => <Mesa avisa />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const ana = within(c.getByRole("region", { name: "Pantalla de Ana" }));
    const luis = within(c.getByRole("region", { name: "Pantalla de Luis" }));
    await expect(await luis.findByText("Ana está acá · revisando")).toBeVisible();
    await userEvent.type(await ana.findByRole("textbox", { name: "Nota" }), "Coincide");
    await userEvent.click(ana.getByRole("button", { name: "Anotar" }));
    await expect(await luis.findByText("Ana: Coincide")).toBeVisible();
    /* The step waits for its reason, and says so. */
    await expect(luis.getByRole("button", { name: "Rechazar" })).toBeDisabled();
    await userEvent.click(luis.getByRole("button", { name: "Aprobar" }));
    await expect(await ana.findByText("El pago está aprobado.")).toBeVisible();
    await expect(ana.queryByRole("button", { name: "Aprobar" })).toBeNull();
  },
};

/** Servida por `http` en la red de la oficina, la pantalla abre y se aprueba igual. */
export const EnLaRedDeLaOficina: Story = {
  beforeEach: enLaRedLocal,
  render: () => <Mesa avisa />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const ana = within(c.getByRole("region", { name: "Pantalla de Ana" }));
    await userEvent.click(await ana.findByRole("button", { name: "Aprobar" }));
    await expect(await ana.findByText("El pago está aprobado.")).toBeVisible();
  },
};

/** Sin avisos en vivo, Ana escribe sobre una versión vieja: el servidor la rechaza, la pantalla
 *  dice que alguien contestó antes y muestra cómo quedó. */
export const AlguienContestoAntes: Story = {
  render: () => <Mesa avisa={false} />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const ana = within(c.getByRole("region", { name: "Pantalla de Ana" }));
    const luis = within(c.getByRole("region", { name: "Pantalla de Luis" }));
    await ana.findByRole("button", { name: "Aprobar" });
    await userEvent.click(await luis.findByRole("button", { name: "Aprobar" }));
    await expect(await luis.findByText("El pago está aprobado.")).toBeVisible();
    await userEvent.type(ana.getByRole("textbox", { name: "Nota" }), "Tarde");
    await userEvent.click(ana.getByRole("button", { name: "Anotar" }));
    await expect(await ana.findByText(/Alguien contestó antes/)).toBeVisible();
    await waitFor(() => expect(ana.getByText("El pago está aprobado.")).toBeVisible());
    await expect(ana.queryByText("Ana: Tarde")).toBeNull();
  },
};

/** El servidor también rechaza por otras razones: si nadie se adelantó, la pantalla dice la suya y
 *  no culpa a otra persona. */
export const OtroMotivo: Story = {
  render: () => <Mesa avisa />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const ana = within(c.getByRole("region", { name: "Pantalla de Ana" }));
    await userEvent.type(await ana.findByRole("textbox", { name: "Nota" }), "Coincide");
    await userEvent.click(ana.getByRole("button", { name: "Anotar" }));
    await ana.findByText("Ana: Coincide");
    await userEvent.type(ana.getByRole("textbox", { name: "Nota" }), "Coincide");
    await userEvent.click(ana.getByRole("button", { name: "Anotar" }));
    await expect(await ana.findByText(/Esa nota ya está anotada/)).toBeVisible();
    await expect(ana.queryByText(/Alguien contestó antes/)).toBeNull();
  },
};

function ConLaSesionRenovada() {
  const servidor = useMemo(() => servidorDeRevision(), []);
  const [sesion, setSesion] = useState(() => ({ numero: 1, puerta: servidor.doorOf("Ana") }));
  return (
    <GlobalContext operations={sesion.puerta} language="es">
      <Block
        title={`Sesión ${sesion.numero}`}
        actions={
          <Button
            size="sm"
            onClick={() =>
              // A new token is a new transport: the provider gets new operations.
              setSesion({ numero: sesion.numero + 1, puerta: servidor.doorOf("Ana") })
            }
          >
            Renovar la sesión
          </Button>
        }
      >
        <Revision quien="Ana" />
      </Block>
    </GlobalContext>
  );
}

/** Se renueva la sesión con el proceso abierto: es el mismo proceso, y sus botones siguen
 *  funcionando. */
export const SeRenuevaLaSesion: Story = {
  render: () => <ConLaSesionRenovada />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.type(await c.findByRole("textbox", { name: "Nota" }), "Antes");
    await userEvent.click(c.getByRole("button", { name: "Anotar" }));
    await c.findByText("Ana: Antes");
    await userEvent.click(c.getByRole("button", { name: "Renovar la sesión" }));
    await c.findByText("Sesión 2");
    await waitFor(() => expect(c.getByRole("button", { name: "Aprobar" })).toBeEnabled());
    await userEvent.click(c.getByRole("button", { name: "Aprobar" }));
    await expect(await c.findByText("El pago está aprobado.")).toBeVisible();
    await expect(c.getByText("Ana: Antes")).toBeVisible();
  },
};

let sinRed = false;

/** The network is down when the new session joins: it says so, and joining again is one press. */
function ConLaRedCortada() {
  const servidor = useMemo(() => servidorDeRevision(), []);
  const [sesion, setSesion] = useState(() => servidor.doorOf("Ana"));
  const renovar = () => {
    const puerta = servidor.doorOf("Ana");
    setSesion({
      call(called: { identity: string }, input: never) {
        if (sinRed && called.identity.endsWith(".start")) {
          return Promise.reject(new TransportError("/revisiones", null, null));
        }
        return puerta.call(called as never, input);
      },
    } as unknown as OperationTransport);
  };
  return (
    <GlobalContext operations={sesion} language="es">
      <Block
        title="Pago"
        actions={
          <Button size="sm" onClick={renovar}>
            Renovar la sesión
          </Button>
        }
      >
        <Revision quien="Ana" />
      </Block>
    </GlobalContext>
  );
}

/** Se renueva la sesión y justo no hay red: lo que se ve se queda, y «Reintentar» vuelve a entrar
 *  al mismo proceso. */
export const SinRedAlRenovarLaSesion: Story = {
  beforeEach: () => () => void (sinRed = false),
  render: () => <ConLaRedCortada />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.type(await c.findByRole("textbox", { name: "Nota" }), "Antes");
    await userEvent.click(c.getByRole("button", { name: "Anotar" }));
    await c.findByText("Ana: Antes");
    sinRed = true;
    await userEvent.click(c.getByRole("button", { name: "Renovar la sesión" }));
    const reintentar = await c.findByRole("button", { name: "Reintentar" });
    // Todavía no está dentro del proceso: lo que se ve sigue ahí, pero ningún paso se puede dar.
    await expect(c.getByText("Ana: Antes")).toBeVisible();
    await expect(c.getByRole("button", { name: "Aprobar" })).toBeDisabled();
    sinRed = false;
    await userEvent.click(reintentar);
    await waitFor(() => expect(c.getByRole("button", { name: "Aprobar" })).toBeEnabled());
    await expect(c.queryByRole("button", { name: "Reintentar" })).toBeNull();
    await expect(c.getByText("Ana: Antes")).toBeVisible();
    await userEvent.click(c.getByRole("button", { name: "Aprobar" }));
    await expect(await c.findByText("El pago está aprobado.")).toBeVisible();
  },
};

function DosPagos() {
  const [pago, setPago] = useState("PAY-7");
  const operations = useMemo(() => {
    const primero = servidorDeRevision().doorOf("Ana");
    const segundo = servidorDeRevision().doorOf("Ana");
    return {
      async call(called: never, input: { id?: string }) {
        if (input.id !== "PAY-8") return primero.call(called, input);
        await new Promise((done) => setTimeout(done, 400));
        return segundo.call(called, input);
      },
    } as unknown as OperationTransport;
  }, []);
  return (
    <GlobalContext operations={operations} language="es">
      <Block
        title={pago}
        actions={
          <Button size="sm" onClick={() => setPago("PAY-8")}>
            Ver PAY-8
          </Button>
        }
      >
        <Revision quien="Ana" pago={pago} />
      </Block>
    </GlobalContext>
  );
}

/** Al pasar a otro pago, el anterior se va en el acto: mientras el nuevo abre no queda ningún
 *  botón que apruebe el equivocado. */
export const PasarAOtroPago: Story = {
  render: () => <DosPagos />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    await userEvent.type(await c.findByRole("textbox", { name: "Nota" }), "Del primero");
    await userEvent.click(c.getByRole("button", { name: "Anotar" }));
    await expect(await c.findByText("Ana: Del primero")).toBeVisible();
    await userEvent.click(c.getByRole("button", { name: "Ver PAY-8" }));
    await expect(c.queryByRole("button", { name: "Aprobar" })).toBeNull();
    await expect(await c.findByRole("button", { name: "Aprobar" })).toBeVisible();
    await expect(c.queryByText("Ana: Del primero")).toBeNull();
  },
};

/** A process longer than the window, with its step at the foot. */
function LongReview() {
  return (
    <InteractionScreen<typeof revisionInteraction, RevisionState>
      interaction={revisionInteraction}
      id="PAY-7"
      activity="revisando"
    >
      <ol aria-label="Movimientos" className="text-meta text-ink">
        {Array.from({ length: 60 }, (_, n) => (
          <li key={n}>{`Movimiento ${n + 1}`}</li>
        ))}
      </ol>
      <Notas />
      <InteractionScreen.Gesture
        name="add_note"
        label="Anotar"
        input={{ text: "Coincide" }}
      />
      <InteractionScreen.Gesture name="approve" label="Aprobar" primary />
    </InteractionScreen>
  );
}

/** One person on each side of the same process, and Luis with nothing but his button. */
function LongReviewDesk() {
  const server = useMemo(() => servidorDeRevision(), []);
  const doors = useMemo(
    () => ({ Ana: server.doorOf("Ana"), Luis: server.doorOf("Luis") }),
    [server],
  );
  const approveAsLuis = () =>
    void doors.Luis.call(revisionInteraction.approve, { id: "PAY-7", version: 2 } as never);
  return (
    <GlobalContext operations={doors.Ana} language="es">
      <div className="flex flex-col items-start gap-3 p-6">
        <LongReview />
        <Button size="sm" onClick={approveAsLuis}>
          Luis aprueba
        </Button>
      </div>
    </GlobalContext>
  );
}

/** **La respuesta se ve donde uno está.** El paso se da al pie de un proceso largo y la respuesta
 *  se escribe arriba: la pantalla la trae a la vista, y un lector de pantalla la anuncia. */
export const LaRespuestaALaVista: Story = {
  render: () => <LongReviewDesk />,
  play: async ({ canvasElement }) => {
    const c = within(canvasElement);
    const isInView = (element: HTMLElement) => {
      const { top, bottom } = element.getBoundingClientRect();
      return top >= 0 && bottom <= window.innerHeight;
    };
    const note = await c.findByRole("button", { name: "Anotar" });
    await userEvent.click(note);
    await c.findByText("Ana: Coincide");

    /* The server's own reason: the note was already there. */
    note.scrollIntoView({ block: "end" });
    await expect(isInView(c.getByText("Movimiento 1"))).toBe(false);
    await userEvent.click(note);
    const reason = await c.findByText(/Esa nota ya está anotada/);
    await waitFor(() => expect(isInView(reason)).toBe(true));

    /* Somebody answered first: brought into view too, and heard. */
    const approve = c.getByRole("button", { name: "Aprobar" });
    approve.scrollIntoView({ block: "end" });
    await userEvent.click(c.getByRole("button", { name: "Luis aprueba" }));
    await expect(isInView(reason)).toBe(false);
    await userEvent.click(approve);
    const notice = await c.findByText(/Alguien contestó antes/);
    await waitFor(() => expect(isInView(notice)).toBe(true));
    await expect(notice.closest("[role=alert]")).not.toBeNull();
  },
};

/** What the application's error boundary does with a screen that fails: here, it says why. */
class Frontera extends Component<{ children: ReactNode }, { why: string | null }> {
  state = { why: null };
  static getDerivedStateFromError(error: Error) {
    return { why: error.message };
  }
  render() {
    return this.state.why ?? this.props.children;
  }
}

/** **Un paso mal escrito se dice.** Un botón que no está porque el servidor no lo permite ahora y uno
 *  que nunca va a estar porque su nombre no existe se veían igual: nada. El segundo es un error. */
export const UnPasoMalEscrito: Story = {
  render: () => (
    <GlobalContext operations={servidorDeRevision().doorOf("Ana")} language="es">
      <Frontera>
        <InteractionScreen interaction={revisionInteraction} id="PAY-7">
          <InteractionScreen.Gesture name="aprove" label="Aprobar" />
        </InteractionScreen>
      </Frontera>
    </GlobalContext>
  ),
  play: async ({ canvasElement }) => {
    await expect(
      await within(canvasElement).findByText(
        /this interaction has no «aprove»\. It has .*approve/,
      ),
    ).toBeVisible();
  },
};
