import assert from "node:assert/strict";

import {
  AnsweredByServer,
  apiOf,
  bindableOperations,
  BoundedContext,
  boundedContextOperations,
  Command,
  configureProcess,
  operation,
  type OperationOptions,
  type OperationTransport,
  processChanges,
  type RemoteCommand,
  type RemoteOperation,
  TransportError,
} from "@sincpro/client-framework";
import {
  FrameworkProvider,
  getQueryData,
  HydrationBoundary,
  prefetchQueries,
  queryKeyOf,
  queryOf,
  type ServiceCommand,
  type ServiceQuery,
  useServiceCommand,
  useServiceQuery,
} from "@sincpro/web-framework";
import { act, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, test } from "vitest";

import { installDocument } from "./support/document";

type CommandReadDue = { due_id: string };
type ResponseDue = { due_id: string; pending: number };
type CommandChargeDue = { due_id: string; amount: number };
type ResponseCharge = { receipt: string };
type CommandReadSummary = { month?: string };

/** What the generator writes from the server's contract. */
const operations = {
  CommandReadDue: operation<CommandReadDue, ResponseDue>({
    identity: "payments.CommandReadDue",
    role: "get",
    query: true,
    entities: ["Due"],
    targets: { Due: "due_id" },
  }),
  CommandChargeDue: operation<CommandChargeDue, ResponseCharge>({
    identity: "payments.CommandChargeDue",
    role: "command",
    query: false,
    entities: ["Due"],
    targets: { Due: "due_id" },
  }),
  CommandReadSummary: operation<CommandReadSummary | undefined, { owed: number }>({
    identity: "payments.CommandReadSummary",
    role: "query",
    query: true,
    entities: [],
    targets: {},
  }),
};
const api = {
  due: { read: operations.CommandReadDue, charge: operations.CommandChargeDue },
  readSummary: operations.CommandReadSummary,
};

type Asked = { identity: string; input: unknown; key: string | undefined };

/** «payments» over a server that remembers what it was asked and answers what it is told. */
function paymentsOver(
  answer: (asked: Asked) => unknown,
  { name = "payments" }: { name?: string } = {},
) {
  const asked: Asked[] = [];
  const server = bindableOperations({
    call: async <T,>(one: RemoteOperation, input: unknown, options?: OperationOptions) => {
      const call = { identity: one.identity, input, key: options?.idempotencyKey };
      asked.push(call);
      return answer(call) as T;
    },
  });
  const paymentsBoundedContext = new BoundedContext<{ server: OperationTransport }>(name)
    .addDependency("server", server)
    .extend(AnsweredByServer.of(operations));
  const paymentsClient = apiOf(api, boundedContextOperations(paymentsBoundedContext));
  return { paymentsBoundedContext, paymentsClient, asked };
}

/** Mounts `children` under a provider over `operations`; answers how to take it away. */
async function mounted(children: ReactNode, transport: OperationTransport) {
  const { container } = installDocument();
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(container());
  await act(async () =>
    root.render(<FrameworkProvider operations={transport}>{children}</FrameworkProvider>),
  );
  return () => act(async () => root.unmount());
}

afterEach(() => configureProcess());

test("a method of a client is the query: who answers, what is asked and with which values", () => {
  const { paymentsClient } = paymentsOver(() => ({}));
  const { paymentsClient: peruClient } = paymentsOver(() => ({}), { name: "payments_peru" });

  assert.equal(
    queryKeyOf(paymentsClient.due.read, { due_id: "c-7" }),
    'payments|payments.CommandReadDue|{"due_id":"c-7"}',
  );
  assert.notEqual(
    queryKeyOf(peruClient.due.read, { due_id: "c-7" }),
    queryKeyOf(paymentsClient.due.read, { due_id: "c-7" }),
    "two servers of one contract never share an answer",
  );
  assert.equal(
    queryKeyOf(paymentsClient.readSummary),
    "payments|payments.CommandReadSummary|{}",
  );
  assert.deepEqual(queryOf(paymentsClient.due.read, { due_id: "c-7" }).models, ["Due"]);
  assert.throws(
    () => queryOf(async () => 1),
    /A screen asks a method of a client \(clientOf\(…\)\), or a bounded context and its Command/,
  );
});

test("a screen shows what an operation answers, and asks again when a write touches its entities", async () => {
  let pending = 60;
  const { paymentsClient, asked } = paymentsOver(() => ({ due_id: "c-7", pending }));
  let due!: ServiceQuery<ResponseDue>;
  function Due() {
    due = useServiceQuery(paymentsClient.due.read, { due_id: "c-7" });
    return null;
  }
  const leave = await mounted(<Due />, { call: async () => ({}) as never });
  assert.equal(due.status, "ready");
  assert.equal(due.response?.pending, 60);

  pending = 0;
  await act(async () =>
    processChanges.announce({
      operation: "payments.CommandChargeDue",
      entities: ["Due"],
      keys: { Due: ["c-7"] },
    }),
  );
  assert.equal(
    due.response?.pending,
    0,
    "its contract says it reads Due: no `follows` written",
  );
  assert.equal(asked.length, 2);
  await leave();
});

test("on a gesture, a retry of what went unanswered carries the same key; another gesture, another", async () => {
  let dropped = true;
  const { paymentsClient, asked } = paymentsOver(({ identity }) => {
    if (dropped) throw new TransportError(identity, null, null);
    return { receipt: "R-1" };
  });
  let charge!: ServiceCommand<CommandChargeDue, ResponseCharge>;
  function Charge() {
    charge = useServiceCommand(paymentsClient.due.charge);
    return null;
  }
  const leave = await mounted(<Charge />, { call: async () => ({}) as never });

  await act(async () => void (await charge.execute({ due_id: "c-7", amount: 60 })));
  assert.ok(charge.error instanceof TransportError);
  dropped = false;
  await act(async () => void (await charge.execute({ due_id: "c-7", amount: 60 })));
  assert.equal(charge.response?.receipt, "R-1");
  await act(async () => void (await charge.execute({ due_id: "c-7", amount: 60 })));

  const [first, retried, again] = asked.map((one) => one.key);
  assert.ok(first);
  assert.equal(
    retried,
    first,
    "nobody knows whether the first ran: the server answers it once",
  );
  assert.notEqual(again, first, "a second charge is another gesture");
  await leave();
});

test("the application's own code answers the screen, and the screen does not change", async () => {
  class CashIsClosed extends Error {
    static readonly failureKind = "domain";
  }
  const { paymentsBoundedContext, paymentsClient, asked } = paymentsOver(() => ({}));
  class ChargeDue extends AnsweredByServer<CommandChargeDue, ResponseCharge> {
    async execute(command: RemoteCommand<CommandChargeDue, ResponseCharge>) {
      if (command.amount > 0) throw new CashIsClosed("Open the cash register first");
      return super.execute(command);
    }
  }
  paymentsBoundedContext.feature(operations.CommandChargeDue, ChargeDue);
  let charge!: ServiceCommand<CommandChargeDue, ResponseCharge>;
  function Charge() {
    charge = useServiceCommand(paymentsClient.due.charge);
    return null;
  }
  const leave = await mounted(<Charge />, { call: async () => ({}) as never });
  await act(async () => void (await charge.execute({ due_id: "c-7", amount: 60 })));
  assert.ok(charge.error instanceof CashIsClosed);
  assert.equal(asked.length, 0);
  await leave();
});

test("prefetched on the server by its method, the screen finds it and asks nothing", async () => {
  const { paymentsClient, asked } = paymentsOver(({ input }) => ({
    ...(input as CommandReadDue),
    pending: 60,
  }));
  const state = await prefetchQueries([queryOf(paymentsClient.due.read, { due_id: "c-7" })]);
  assert.equal(getQueryData(state, paymentsClient.due.read, { due_id: "c-7" })?.pending, 60);

  function Due({ id }: { id: string }) {
    const due = useServiceQuery(paymentsClient.due.read, { due_id: id });
    return <p>{`${due.status}:${due.response?.pending ?? "-"}`}</p>;
  }
  const html = renderToString(
    <FrameworkProvider operations={{ call: async () => ({}) as never }} locale="es">
      <HydrationBoundary state={state}>
        <Due id="c-7" />
        <Due id="c-8" />
      </HydrationBoundary>
    </FrameworkProvider>,
  );
  assert.equal(html, "<p>ready:60</p><p>loading:-</p>");
  assert.equal(asked.length, 1);
});

// Never called: each `@ts-expect-error` is a mistake the compiler catches (`make typecheck`).
function useMistakesTheCompilerCatches() {
  const { paymentsClient, paymentsBoundedContext } = paymentsOver(() => ({}));
  const due = useServiceQuery(paymentsClient.due.read, { due_id: "c-7" });
  const pending: number | undefined = due.response?.pending;
  void pending;
  useServiceQuery(paymentsClient.readSummary);
  useServiceQuery(paymentsClient.readSummary, { month: "2027-01" }, { enabled: false });
  // @ts-expect-error — a field the operation does not take
  useServiceQuery(paymentsClient.due.read, { id: "c-7" });
  // @ts-expect-error — what it requires is left out
  useServiceQuery(paymentsClient.due.read);
  // @ts-expect-error — it answers no `total`
  void due.response?.total;
  const charge = useServiceCommand(paymentsClient.due.charge);
  // @ts-expect-error — the amount is a number
  void charge.execute({ due_id: "c-7", amount: "60" });
  // @ts-expect-error — what it requires is left out
  void charge.execute();
  void useServiceCommand(paymentsClient.readSummary).execute();
  class CommandClose extends Command<string> {}
  void useServiceCommand(paymentsBoundedContext, CommandClose).execute(new CommandClose());
}
void useMistakesTheCompilerCatches;
