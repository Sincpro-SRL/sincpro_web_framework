import { memoryTransport, restOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import {
  Dashboard,
  EntityList,
  entityView,
  FrameworkProvider,
  ReadingsBoundary,
  RecordScreen,
  SincproApp,
  useAutoReload,
  useListing,
} from "@sincpro/web-framework";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { type ReactNode, useMemo } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { type Cobro, cobros, servidorCobros } from "./support/cobros";
import { metasOfTables } from "./support/entidad";
import { servidorPersonas, SOCIA, type Socio, socios } from "./support/personas";

const meta: Meta = {
  title: "Casos de uso/114 · Recargar cada cierto tiempo",
  parameters: {
    docs: {
      description: {
        component:
          "Una caja, una recepción o un tablero en la pared miran datos que cambian otros. `autoReload` pone el botón de recargar y, al lado, **cada cuánto hacerlo solo** — la misma prop en `EntityList`, `RecordScreen` y `Dashboard`. Se relee todo lo que está en pantalla (el registro, sus relaciones, su historial) sin listarlo, y nunca desde la memoria. **Espera** mientras hay algo escrito sin guardar, con la pestaña oculta o sin conexión. Con `onReturn` no hace falta un intervalo: no pregunta nada mientras se trabaja y lee una vez al volver a la pestaña — y con `useAutoReload` alrededor de la aplicación, vale para todo lo que esté en pantalla.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

/** The server's own rows: a story changes them as another person would, telling nobody. */
type Server = {
  tables: ReturnType<typeof servidorPersonas>["tables"];
  handle: ReturnType<typeof servidorPersonas>["handle"];
  payments: AnyRecord[];
};
let server: Server;

function startServer() {
  const people = servidorPersonas();
  const payments = servidorCobros().tables["/cobros"]!;
  const rows = payments.rows.map((row) => ({ ...row }));
  server = {
    tables: { ...people.tables, "/cobros": { ...payments, rows } },
    handle: people.handle,
    payments: rows,
  };
}

/** Someone else, from another computer. */
function someoneChanges(route: string, id: string, values: AnyRecord) {
  const row = server.tables[route]!.rows.find((one) => one["id"] === id)!;
  Object.assign(row, values);
}

function Payments() {
  return (
    <EntityList
      listing={useListing(cobros)}
      columns={["detalle", "estado", "total"]}
      autoReload={{ seconds: 1, choices: [1, 30, 60] }}
    />
  );
}

function Member() {
  return (
    <RecordScreen entity={socios} autoReload={{ seconds: 1 }}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Fields title="Datos" names={["nombre", "email", "telefono"]} />
        <RecordScreen.Related
          entity={cobros}
          title="Pagos"
          where={(member: Socio) => ({
            field: "socio_id",
            operator: "=",
            value: member.id,
          })}
        />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

function TodaysBoard() {
  return (
    <Dashboard
      title="Cobranza"
      autoReload={{ seconds: 1 }}
      stats={
        <Dashboard.Count
          entity={cobros}
          label="Aprobados"
          criteria={{ selection: { field: "estado", operator: "=", value: "APROBADO" } }}
        />
      }
    >
      {null}
    </Dashboard>
  );
}

/** A whole application, with the cache it always has: an answer kept for 30 seconds. */
function App({ start }: { start: "payments" | "member" | "board" }) {
  const operations = useMemo(
    () =>
      restOperations(memoryTransport(server.tables, { latency: 20, handle: server.handle })),
    [],
  );
  const views = useMemo(
    () => [
      entityView(socios, { operations, name: "Socios", record: Member }),
      entityView(cobros, { operations, name: "Pagos", list: Payments }),
      {
        domain: "cobranza",
        kind: "tablero",
        title: () => "Tablero",
        load: async () => TodaysBoard,
      },
    ],
    [operations],
  );
  const opened = {
    payments: { domain: "cobranza", kind: "cobro" },
    member: socios.ref(SOCIA),
    board: { domain: "cobranza", kind: "tablero" },
  }[start];
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-ground">
      <SincproApp
        operations={operations}
        views={views}
        entities={[socios, cobros]}
        start={opened}
        metas={metasOfTables(server.tables)}
      />
    </div>
  );
}

/** A list that reads nothing again by itself: what is around it does. */
function PlainPayments() {
  return <EntityList listing={useListing(cobros)} columns={["detalle", "estado", "total"]} />;
}

/** Around whatever the application shows, inside its provider: no interval, only the return. */
function ReadOnReturn({ children }: { children: ReactNode }) {
  const reloading = useAutoReload({ onReturn: true });
  return <ReadingsBoundary readings={reloading.readings}>{children}</ReadingsBoundary>;
}

const reviewed = (): Cobro =>
  server.payments.find((one) => one["estado"] === "EN_REVISION") as unknown as Cobro;

/** Otra persona aprueba un pago y la lista lo muestra sola. El intervalo se cambia ahí mismo,
 *  o se apaga; el botón recarga en el momento. */
export const UnaLista: Story = {
  beforeEach: startServer,
  render: () => <App start="payments" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const payment = reviewed();
    await canvas.findByText(payment.detalle);
    someoneChanges("/cobros", payment.id, { detalle: "Aprobado por tesorería" });
    await expect(await canvas.findByText("Aprobado por tesorería")).toBeVisible();

    // Switched off, only the button reads.
    await userEvent.click(canvas.getByRole("button", { name: /1 s/ }));
    await userEvent.click(
      await within(document.body).findByRole("menuitem", { name: /^No/ }),
    );
    someoneChanges("/cobros", payment.id, { detalle: "Corregido después" });
    await new Promise((done) => setTimeout(done, 1500));
    await expect(canvas.queryByText("Corregido después")).toBeNull();
    await userEvent.click(canvas.getByRole("button", { name: "Recargar" }));
    await expect(await canvas.findByText("Corregido después")).toBeVisible();
  },
};

/** El registro y lo que cuelga de él, sin que la pantalla diga qué hay que releer. */
export const UnRegistroConSusPagos: Story = {
  beforeEach: startServer,
  render: () => <App start="member" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const email = await canvas.findByRole("textbox", { name: /Correo/ });
    const payment = server.payments.find((one) => one["socio_id"] === SOCIA)!;
    await canvas.findByText(String(payment["detalle"]));
    someoneChanges("/socios", SOCIA, { email: "nuevo@correo.bo" });
    someoneChanges("/cobros", String(payment["id"]), { detalle: "Pago corregido" });
    await waitFor(() => expect(email).toHaveValue("nuevo@correo.bo"));
    await expect(await canvas.findByText("Pago corregido")).toBeVisible();
  },
};

/** Con algo escrito sin guardar no se relee: lo que se escribió no se pierde ni se mueve. */
export const EsperaMientrasSeEscribe: Story = {
  beforeEach: startServer,
  render: () => <App start="member" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const phone = await canvas.findByRole("textbox", { name: /Teléfono/ });
    await userEvent.clear(phone);
    await userEvent.type(phone, "70000001");
    const before = (canvas.getByRole("textbox", { name: /Correo/ }) as HTMLInputElement)
      .value;
    someoneChanges("/socios", SOCIA, { email: "otra@persona.bo" });
    await new Promise((done) => setTimeout(done, 2200));
    await expect(canvas.getByRole("textbox", { name: /Teléfono/ })).toHaveValue("70000001");
    await expect(canvas.getByRole("textbox", { name: /Correo/ })).toHaveValue(before);
  },
};

/** Un tablero en la pared: la cifra cambia sin parpadear. */
export const UnTablero: Story = {
  beforeEach: startServer,
  render: () => <App start="board" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const approved = server.payments.filter((one) => one["estado"] === "APROBADO").length;
    await canvas.findByText(String(approved));
    someoneChanges("/cobros", reviewed().id, { estado: "APROBADO" });
    await expect(await canvas.findByText(String(approved + 1))).toBeVisible();
  },
};

/** Nadie mira la pestaña: no se pregunta nada. Al volver, se lee una vez lo que quedó pendiente. */
export const LaPestanaOculta: Story = {
  beforeEach: () => {
    startServer();
    return () => {
      // The own property goes, and the document answers for itself again.
      Reflect.deleteProperty(document, "visibilityState");
    };
  },
  render: () => <App start="payments" />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const show = (state: DocumentVisibilityState) => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: state,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    const payment = reviewed();
    await canvas.findByText(payment.detalle);
    show("hidden");
    // A reading already asked may still be on its way: the change comes after it.
    await new Promise((done) => setTimeout(done, 300));
    someoneChanges("/cobros", payment.id, { detalle: "Cambió mientras no mirabas" });
    await new Promise((done) => setTimeout(done, 1500));
    await expect(canvas.queryByText("Cambió mientras no mirabas")).toBeNull();
    show("visible");
    await expect(
      await canvas.findByText("Cambió mientras no mirabas", {}, { timeout: 700 }),
    ).toBeVisible();
  },
};

/** Sin intervalo: una mirada a otra pestaña no relee nada; volver después de un rato, sí. */
export const SoloAlVolver: Story = {
  beforeEach: () => {
    startServer();
    const clock = Date.now;
    return () => {
      Date.now = clock;
      Reflect.deleteProperty(document, "visibilityState");
    };
  },
  render: function Render() {
    const operations = useMemo(
      () =>
        restOperations(
          memoryTransport(server.tables, { latency: 20, handle: server.handle }),
        ),
      [],
    );
    return (
      <FrameworkProvider
        operations={operations}
        locale="es"
        metas={metasOfTables(server.tables)}
      >
        <ReadOnReturn>
          <PlainPayments />
        </ReadOnReturn>
      </FrameworkProvider>
    );
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const show = (state: DocumentVisibilityState) => {
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        value: state,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    const payment = reviewed();
    await canvas.findByText(payment.detalle);
    someoneChanges("/cobros", payment.id, { detalle: "Aprobado por tesorería" });

    // A glance at another tab.
    show("hidden");
    show("visible");
    await new Promise((done) => setTimeout(done, 400));
    await expect(canvas.queryByText("Aprobado por tesorería")).toBeNull();

    // A while: the clock moves, nobody waits for it.
    show("hidden");
    const clock = Date.now;
    Date.now = () => clock() + 60_000;
    show("visible");
    await expect(await canvas.findByText("Aprobado por tesorería")).toBeVisible();
  },
};
