import type { OperationTransport } from "@sincpro/client-framework";
import {
  FrameworkProvider,
  InteractionScreen,
  useScreenInteraction,
} from "@sincpro/web-framework";
import { Block, Button, Callout, Field, TextInput } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import {
  revisionInteraction,
  type RevisionState,
  servidorDeRevision,
} from "./support/interaccion";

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
        <FrameworkProvider
          key={quien}
          operations={puertas[quien]}
          locale="es"
          notices={avisa ? servidor.notices : undefined}
        >
          <section aria-label={`Pantalla de ${quien}`}>
            <Block title={`Pantalla de ${quien}`}>
              <div className="flex flex-col items-start gap-3">
                <Revision quien={quien} />
              </div>
            </Block>
          </section>
        </FrameworkProvider>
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
    <FrameworkProvider operations={operations} locale="es">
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
    </FrameworkProvider>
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
