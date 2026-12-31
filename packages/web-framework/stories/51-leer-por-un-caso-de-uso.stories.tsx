import {
  BoundedContext,
  Command,
  memoryTransport,
  operation,
  type OperationTransport,
  Query,
  restOperations,
  servicesWith,
} from "@sincpro/client-framework";
import { GlobalContext, useServiceCommand, useServiceQuery } from "@sincpro/web-framework";
import { Button } from "@sincpro/web-ui";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { useMemo, useState } from "react";
import { expect, userEvent, waitFor, within } from "storybook/test";

import { restEntity } from "./support/entidad";

const meta: Meta = {
  title: "Casos de uso/51 · Leer por un caso de uso",
  parameters: {
    docs: {
      description: {
        component:
          "Lo que una pantalla **lee** por un caso de uso —el saldo de un socio, que no es una lista ni un registro— se lee con `useServiceQuery(boundedContext, new QuerySaldo(socio), { follows })`: la clase dice que solo lee (`extends Query`), porque la pantalla la pide sola, las veces que haga falta. Se ejecuta al montar, **otra vez cuando cambian sus valores** (otro socio), cuando cambia el contexto del proceso (otra empresa) y cuando alguien escribe en una entidad que sigue. Nunca muestra la respuesta de otros valores: otro socio empieza «leyendo». Las respuestas quedan en caché por consulta: dos pantallas con la misma consulta comparten un pedido, y volver a un socio ya leído lo muestra al instante. `useServiceCommand(boundedContext, CommandPagar)` es el de las **acciones**: se ejecuta cuando la persona aprieta.",
      },
    },
  },
};
export default meta;
type Story = StoryObj;

type Saldo = { member: string; balance: string };
type Dependencies = { operations: OperationTransport };
const { Feature } = servicesWith<Dependencies>();

class QuerySaldo extends Query<Saldo> {
  constructor(readonly member_id: string) {
    super();
  }
}

class CommandPagar extends Command<{ ok: boolean }> {
  constructor(
    readonly member_id: string,
    readonly amount: string,
  ) {
    super();
  }
}

/** The payments: what a payment writes, and what the balance follows. */
const pagos = restEntity("socios:pago", { list: "/pagos", create: "POST /pagos" });

/** A member's balance: a Query of the association's contract. */
const saldoDe = operation<{ member_id: string }, Saldo>({
  identity: "socios.QuerySaldo",
  role: "query",
  query: true,
  entities: [],
  targets: {},
  rest: { method: "GET", path: "/socios/{member_id}/saldo" },
});

class LeerSaldo extends Feature<QuerySaldo, Saldo> {
  execute(query: QuerySaldo) {
    return this.operations.call<Saldo>(saldoDe, { member_id: query.member_id });
  }
}

class Pagar extends Feature<CommandPagar, { ok: boolean }> {
  execute(command: CommandPagar) {
    return this.operations.call<{ ok: boolean }>(pagos.operations.commands.create!, {
      member_id: command.member_id,
      amount: command.amount,
    });
  }
}

/** The association's bounded context over its own in-memory server. Ana's balance is slow to
 *  answer — the tab a person leaves before it arrives. */
function asociacion() {
  const saldos: Record<string, number> = { ana: 120, beto: 45 };
  /** Whose balance was asked, in order: what the server was really asked. */
  const lecturas: string[] = [];
  const transport = memoryTransport(
    {},
    {
      latency: 60,
      read: async (route) => {
        const id = route.split("/")[2] ?? "";
        lecturas.push(id);
        if (id === "ana") await new Promise((done) => setTimeout(done, 900));
        return { member: id, balance: (saldos[id] ?? 0).toFixed(2) };
      },
      handle: (_method, _route, body) => {
        const pago = body as { member_id: string; amount: string };
        saldos[pago.member_id] = (saldos[pago.member_id] ?? 0) - Number(pago.amount);
        return { ok: true };
      },
    },
  );
  const operations = restOperations(transport);
  const socios = new BoundedContext<Dependencies>("socios");
  socios.addDependency("operations", operations);
  socios.feature(QuerySaldo)(LeerSaldo);
  socios.feature(CommandPagar)(Pagar);
  return {
    operations,
    lecturas,
    socios,
  };
}

function Cuenta({ app }: { app: ReturnType<typeof asociacion> }) {
  const [quien, setQuien] = useState("beto");
  const saldo = useServiceQuery(app.socios, new QuerySaldo(quien), { follows: [pagos] });
  const pagar = useServiceCommand(app.socios, CommandPagar);
  return (
    <div className="flex max-w-md flex-col gap-3 p-6">
      <div className="flex gap-2">
        {["ana", "beto"].map((one) => (
          <Button
            key={one}
            size="sm"
            role={one === quien ? "primary" : "ghost"}
            onClick={() => setQuien(one)}
          >
            {one === "ana" ? "Ana" : "Beto"}
          </Button>
        ))}
      </div>
      <p aria-label="Saldo" className="text-meta">
        {saldo.status === "ready" && saldo.response !== undefined
          ? `${saldo.response.member}: ${saldo.response.balance}`
          : "Leyendo…"}
      </p>
      <Button size="sm" onClick={() => void pagar.execute(new CommandPagar(quien, "20"))}>
        Pagar 20
      </Button>
    </div>
  );
}

function Escena() {
  const app = useMemo(asociacion, []);
  return (
    <GlobalContext operations={app.operations} language="es">
      <Cuenta app={app} />
    </GlobalContext>
  );
}

export const OtroSocioNuncaMuestraElSaldoDelQueSeDejo: Story = {
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const saldo = canvas.getByLabelText("Saldo");
    await waitFor(() => expect(saldo).toHaveTextContent("beto: 45.00"));
    // Another member: reading — never Beto's balance under Ana's name.
    await userEvent.click(canvas.getByRole("button", { name: "Ana" }));
    await expect(saldo).toHaveTextContent("Leyendo…");
    // Back before Ana's slow answer arrives: Beto's, and Ana's late answer never lands.
    await userEvent.click(canvas.getByRole("button", { name: "Beto" }));
    await waitFor(() => expect(saldo).toHaveTextContent("beto: 45.00"));
    await new Promise((done) => setTimeout(done, 1200));
    await expect(saldo).toHaveTextContent("beto: 45.00");
  },
};

export const UnPagoLoLeeDeNuevo: Story = {
  render: () => <Escena />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const saldo = canvas.getByLabelText("Saldo");
    await waitFor(() => expect(saldo).toHaveTextContent("beto: 45.00"));
    // A write to what the reading follows — sent by another use case — reads it again.
    await userEvent.click(canvas.getByRole("button", { name: "Pagar 20" }));
    await waitFor(() => expect(saldo).toHaveTextContent("beto: 25.00"));
  },
};

/** The balance of whoever signs in: nobody yet, so nothing to read. */
function CuentaConSesion({ app }: { app: ReturnType<typeof asociacion> }) {
  const [quien, setQuien] = useState("");
  const saldo = useServiceQuery(app.socios, new QuerySaldo(quien), { enabled: quien !== "" });
  return (
    <div className="flex max-w-md flex-col gap-3 p-6">
      <Button size="sm" onClick={() => setQuien("beto")}>
        Entrar como Beto
      </Button>
      <p aria-label="Saldo" className="text-meta">
        {saldo.status === "ready" && saldo.response !== undefined
          ? `${saldo.response.member}: ${saldo.response.balance}`
          : "Leyendo…"}
      </p>
      <p aria-label="Pedidos" className="text-meta">
        {app.lecturas.join(", ")}
      </p>
    </div>
  );
}

function EscenaConSesion() {
  const app = useMemo(asociacion, []);
  return (
    <GlobalContext operations={app.operations} language="es">
      <CuentaConSesion app={app} />
    </GlobalContext>
  );
}

export const EsperaHastaTenerAQuienLeer: Story = {
  render: () => <EscenaConSesion />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const saldo = canvas.getByLabelText("Saldo");
    // Nobody signed in: the reading waits — «loading» — and the server is asked nothing.
    await new Promise((done) => setTimeout(done, 400));
    await expect(saldo).toHaveTextContent("Leyendo…");
    // Enabled: it reads, once, for whoever signed in.
    await userEvent.click(canvas.getByRole("button", { name: "Entrar como Beto" }));
    await waitFor(() => expect(saldo).toHaveTextContent("beto: 45.00"));
    await expect(canvas.getByLabelText("Pedidos")).toHaveTextContent(/^beto$/);
  },
};
