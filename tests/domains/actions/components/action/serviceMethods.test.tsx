import assert from "node:assert/strict";

import {
  AnsweredByServer,
  apiOf,
  ApplicationService,
  BoundedContext,
  Command,
  configureProcess,
  defineRecord,
  operation,
  type OperationTransport,
  Query,
  type RecordDefinition,
  TransportError,
} from "@sincpro/client-framework";
import type { OperationOptions, RemoteOperation } from "@sincpro/client-framework/contracts";
import {
  boundedContextOperations,
  commandOf,
  type RemoteCommand,
} from "@sincpro/client-framework/core";
import {
  getQueryData,
  prefetchQueries,
  queryKeyOf,
  queryOf,
} from "@sincpro/client-framework/queries";
import { bindableOperations, processChanges } from "@sincpro/client-framework/server";
import {
  GlobalContext,
  HydrationBoundary,
  type ServiceCommand,
  type ServiceQuery,
  useServiceCommand,
  useServiceQuery,
} from "@sincpro/web-framework";
import type { RegisteredAction } from "@sincpro/web-framework/domains/actions/components/action/registry";
import {
  type ActionRunner,
  useActionRunner,
} from "@sincpro/web-framework/domains/actions/components/action/runner";
import { act, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, test } from "vitest";

import { installDocument } from "../../../../support/document";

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
    root.render(<GlobalContext operations={transport}>{children}</GlobalContext>),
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
    // @ts-expect-error a function of one's own asks nobody: the compiler says it first
    () => queryOf(async () => 1),
    /A screen asks a method of a client \(clientOf\(…\)\), or a bounded context and its Query/,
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
  assert.equal(due.answer?.pending, 60);

  pending = 0;
  await act(async () =>
    processChanges.announce({
      operation: "payments.CommandChargeDue",
      entities: ["Due"],
      keys: { Due: ["c-7"] },
    }),
  );
  assert.equal(
    due.answer?.pending,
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

  await act(async () => void (await charge.run({ due_id: "c-7", amount: 60 })));
  assert.ok(charge.error instanceof TransportError);
  dropped = false;
  await act(async () => void (await charge.run({ due_id: "c-7", amount: 60 })));
  assert.equal(charge.answer?.receipt, "R-1");
  await act(async () => void (await charge.run({ due_id: "c-7", amount: 60 })));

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

test("a use case of several writes keeps the gesture's key until it answers: what it did is asked with the key it had", async () => {
  class CommandPay extends Command<ResponseCharge> {
    constructor(
      readonly dues: readonly string[],
      readonly proof: File,
      readonly onProgress: () => void,
    ) {
      super();
    }
  }
  class Pay extends ApplicationService<CommandPay, ResponseCharge> {
    async execute({ dues }: CommandPay) {
      let answer: ResponseCharge = { receipt: "" };
      for (const due_id of dues)
        answer = await this.featureBus.execute(
          commandOf(operations.CommandChargeDue, { due_id, amount: 60 }),
        );
      return answer;
    }
  }
  let refused = "c-8";
  const { paymentsBoundedContext, asked } = paymentsOver(({ identity, input }) => {
    const { due_id } = input as CommandChargeDue;
    if (due_id === refused) throw new TransportError(identity, 422, null);
    return { receipt: `R-${due_id}` };
  });
  paymentsBoundedContext.appService(CommandPay, Pay);
  let pay!: ServiceCommand<CommandPay, ResponseCharge>;
  function PayDues() {
    pay = useServiceCommand(paymentsBoundedContext, CommandPay);
    return null;
  }
  const leave = await mounted(<PayDues />, { call: async () => ({}) as never });
  const press = () =>
    act(async () => {
      const proof = new File(["proof"], "proof.pdf");
      await pay.run(new CommandPay(["c-7", "c-8"], proof, () => {}));
    });

  await press(); // c-7 is paid, c-8 is not
  assert.ok(pay.error instanceof TransportError);
  refused = "";
  await press();
  assert.equal(pay.answer?.receipt, "R-c-8");
  await press(); // it answered: this is another payment

  const keys = asked.map((one) => one.key);
  assert.ok(keys[0]);
  assert.deepEqual(keys.slice(2, 4), keys.slice(0, 2), "c-7 is not paid twice");
  assert.equal(new Set(keys).size, 4);
  await leave();
});

test("charged but not printed: pressing again prints, and charges nothing", async () => {
  const { paymentsBoundedContext, paymentsClient, asked } = paymentsOver(() => ({
    receipt: "R-1",
  }));
  let hasPaper = false;
  const printed: string[] = [];
  class ChargeDue extends AnsweredByServer<CommandChargeDue, ResponseCharge> {
    async execute(command: RemoteCommand<CommandChargeDue>) {
      const answer = await super.execute(command);
      if (!hasPaper) throw new Error("The printer has no paper");
      printed.push(answer.receipt);
      return answer;
    }
  }
  paymentsBoundedContext.feature(operations.CommandChargeDue, ChargeDue);
  let charge!: ServiceCommand<CommandChargeDue, ResponseCharge>;
  function Charge() {
    charge = useServiceCommand(paymentsClient.due.charge);
    return null;
  }
  const leave = await mounted(<Charge />, { call: async () => ({}) as never });

  await act(async () => void (await charge.run({ due_id: "c-7", amount: 60 })));
  hasPaper = true;
  await act(async () => void (await charge.run({ due_id: "c-7", amount: 60 })));
  assert.deepEqual(printed, ["R-1"]);
  assert.ok(asked[0]?.key);
  assert.equal(asked[1]?.key, asked[0]?.key, "the server answers the charge it already made");
  await leave();
});

test("an action hands what it runs its gesture: one per record, the same until it answers", async () => {
  const seen: string[] = [];
  let isRefused = true;
  const pay: RegisteredAction = {
    id: "pay",
    marker: { current: null },
    props: {
      current: {
        id: "pay",
        label: "Pay",
        run: async (due, _asked, gesture) => {
          seen.push(`${(due as { id: string }).id} ${gesture.idempotencyKey}`);
          if (isRefused) throw new Error("The bank refused it");
        },
      },
    },
  };
  let actions!: ActionRunner<{ id: string }>;
  function Dues() {
    actions = useActionRunner<{ id: string }>({
      name: "Dues",
      keyOf: (due) => due.id,
      meta: null,
      record: false,
    });
    return null;
  }
  const leave = await mounted(<Dues />, { call: async () => ({}) as never });
  const press = (id: string) => act(async () => void (await actions.run(pay, { id })));

  await press("c-7");
  assert.ok(actions.runOf("pay", { id: "c-7" }).error instanceof Error);
  await press("c-8");
  isRefused = false;
  await press("c-7");
  await press("c-7"); // it answered: another gesture

  const [first, other, again, next] = seen.map((one) => one.split(" ")[1]);
  assert.ok(first);
  assert.equal(again, first);
  assert.equal(new Set([first, other, next]).size, 3);
  await leave();
});

test("an action sends its operation on the record: by its client's method or as its record declares it", async () => {
  const { paymentsClient, asked } = paymentsOver(() => ({ receipt: "R-1" }));
  const due = defineRecord<{ id: string }>({
    name: "Due",
    commands: { charge: operations.CommandChargeDue },
  });
  const action = (
    props: Partial<RegisteredAction["props"]["current"]>,
  ): RegisteredAction => ({
    id: "charge",
    marker: { current: null },
    props: { current: { id: "charge", label: "Charge", ...props } },
  });
  let actions!: ActionRunner<{ id: string }>;
  function Dues() {
    actions = useActionRunner<{ id: string }>({
      name: "Dues",
      keyOf: (due) => due.id,
      meta: null,
      definition: due as RecordDefinition,
      record: true,
    });
    return null;
  }
  const sent: unknown[] = [];
  const leave = await mounted(<Dues />, {
    call: async (one, input) => {
      sent.push([one.identity, input]);
      return {} as never;
    },
  });
  const press = async (props: Parameters<typeof action>[0]) => {
    await act(async () => void (await actions.run(action(props), { id: "c-7" })));
    return actions.runOf("charge", { id: "c-7" }).error as Error | null;
  };

  assert.equal(await press({ command: paymentsClient.due.charge }), null);
  assert.equal(await press({ command: due.commands.charge }), null);
  const charged = ["payments.CommandChargeDue", { due_id: "c-7" }];
  assert.deepEqual(sent, [charged, charged]);
  assert.equal(asked.length, 0, "it goes through the screen's operations, as its reads do");

  const rehearse = async (support: { dryRunnable?: boolean }) => {
    const command = { ...operations.CommandChargeDue, ...support };
    await act(async () => void (await actions.rehearse(action({ command }), { id: "c-7" })));
    return actions.runOf("charge", { id: "c-7" }).error;
  };
  assert.match(String(await rehearse({})), /payments.CommandChargeDue/);
  assert.match(String(await rehearse({ dryRunnable: false })), /payments.CommandChargeDue/);
  assert.deepEqual(sent, [charged, charged]);
  assert.equal(await rehearse({ dryRunnable: true }), null);
  assert.deepEqual(sent.at(-1), [
    "payments.CommandChargeDue",
    { due_id: "c-7", dry_run: true },
  ]);

  // Another entity's, and nothing that says which one: it is not sent.
  const block = operation<{ member_id: string }, null>({
    identity: "members.CommandBlockMember",
    role: "command",
    query: false,
    entities: ["Member"],
    targets: { Member: "member_id" },
  });
  assert.match(
    (await press({ command: block }))?.message ?? "",
    /acts on Member: neither Due/,
  );
  assert.equal(await press({ command: block, body: () => ({ member_id: "m-1" }) }), null);
  assert.deepEqual(sent.at(-1), ["members.CommandBlockMember", { member_id: "m-1" }]);
  // A use case of the application is a command as any other: it is handed the record.
  const handed: unknown[] = [];
  const remind = async (one: { id: string }) => void handed.push(one.id);
  assert.equal(await press({ command: remind }), null);
  assert.deepEqual(handed, ["c-7"]);
  assert.match((await press({}))?.message ?? "", /has nothing to run/);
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
  await act(async () => void (await charge.run({ due_id: "c-7", amount: 60 })));
  assert.ok(charge.error instanceof CashIsClosed);
  assert.equal(asked.length, 0);
  await leave();
});

test("a screen that asks never writes: what may is refused, and says where it goes", async () => {
  const { paymentsClient, paymentsBoundedContext, asked } = paymentsOver(() => ({
    receipt: "R-1",
  }));
  const charge = { due_id: "c-7", amount: 60 };
  // The compiler says it first; this is what a screen nobody checks is told.
  assert.throws(
    // @ts-expect-error — an operation that writes is no query
    () => queryOf(paymentsClient.due.charge, charge),
    /payments\.CommandChargeDue may write.*useServiceCommand.*ReadOnly/,
  );
  // @ts-expect-error — nor is it kept as one
  assert.throws(() => queryKeyOf(paymentsClient.due.charge, charge), /may write/);

  class CommandPay extends Command<string> {}
  class QueryPanel extends Query<string> {}
  assert.throws(
    // @ts-expect-error — a Command of one's own that does not say it only reads
    () => queryOf(paymentsBoundedContext, new CommandPay()),
    /CommandPay may write.*class CommandPay extends Query/,
  );
  assert.equal(
    queryOf(paymentsBoundedContext, new QueryPanel()).key,
    "payments|QueryPanel|{}",
  );
  assert.equal(asked.length, 0);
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
    return <p>{`${due.status}:${due.answer?.pending ?? "-"}`}</p>;
  }
  const html = renderToString(
    <GlobalContext operations={{ call: async () => ({}) as never }} language="es">
      <HydrationBoundary state={state}>
        <Due id="c-7" />
        <Due id="c-8" />
      </HydrationBoundary>
    </GlobalContext>,
  );
  assert.equal(html, "<p>ready:60</p><p>loading:-</p>");
  assert.equal(asked.length, 1);
});

// Never called: each `@ts-expect-error` is a mistake the compiler catches (`make typecheck`).
function useMistakesTheCompilerCatches() {
  const { paymentsClient, paymentsBoundedContext } = paymentsOver(() => ({}));
  const due = useServiceQuery(paymentsClient.due.read, { due_id: "c-7" });
  const pending: number | undefined = due.answer?.pending;
  void pending;
  useServiceQuery(paymentsClient.readSummary);
  useServiceQuery(paymentsClient.readSummary, { month: "2027-01" }, { enabled: false });
  // @ts-expect-error — a field the operation does not take
  useServiceQuery(paymentsClient.due.read, { id: "c-7" });
  // @ts-expect-error — what it requires is left out
  useServiceQuery(paymentsClient.due.read);
  // @ts-expect-error — it answers no `total`
  void due.answer?.total;
  const charge = useServiceCommand(paymentsClient.due.charge);
  // @ts-expect-error — the amount is a number
  void charge.run({ due_id: "c-7", amount: "60" });
  // @ts-expect-error — what it requires is left out
  void charge.run();
  void useServiceCommand(paymentsClient.readSummary).run();
  // A query may be run on a gesture too: «Look for it now».
  void useServiceCommand(paymentsClient.due.read).run({ due_id: "c-7" });
  // @ts-expect-error — it would be charged when the screen opens, and again after each charge
  useServiceQuery(paymentsClient.due.charge, { due_id: "c-7", amount: 60 });
  class CommandClose extends Command<string> {}
  void useServiceCommand(paymentsBoundedContext, CommandClose).run(new CommandClose());
  // @ts-expect-error — a Command of one's own that does not say it only reads
  useServiceQuery(paymentsBoundedContext, new CommandClose());
}
void useMistakesTheCompilerCatches;
