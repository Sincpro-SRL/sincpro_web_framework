import assert from "node:assert/strict";

import {
  chosen,
  entity,
  operation,
  type OperationTransport,
  records,
} from "@sincpro/client-framework";
import {
  callFor,
  CommandButton,
  type CommandState,
  GlobalContext,
  useBatchCommand,
  useCommand,
  useListing,
  useRowCommands,
} from "@sincpro/web-framework";
import { Send } from "lucide-react";
import { act, Activity } from "react";
import { test } from "vitest";

import { installDocument } from "../../../support/document";

type Issue = { id: string; title: string };

/** A Command of an issue, as a generated client's `operations` declares it: typed data. */
const commandOf = <I, O>(identity: string, path: string) =>
  operation<I, O>({
    identity,
    role: "command",
    query: false,
    entities: ["Issue"],
    targets: { Issue: "issue_id" },
    rest: { method: "POST", path },
  });

const issues = records(entity<Issue>("project:issue", { model: "Issue" }), {
  search: operation<{ criteria?: unknown }, { issues: Issue[] }>({
    identity: "project.QueryListIssues",
    role: "search",
    query: true,
    entities: ["Issue"],
    targets: {},
    rest: { method: "GET", path: "/issues" },
  }),
  commands: {
    send: commandOf<{ issue_id: string; message: string }, { run_id: string }>(
      "project.CommandSendIssue",
      "/issues/{issue_id}/messages",
    ),
    stop: commandOf<{ issue_id: string }, null>(
      "project.CommandStopIssue",
      "/issues/{issue_id}/stop",
    ),
  },
});

// Never called: what it holds is checked by the compiler (`make typecheck`). Each
// `@ts-expect-error` is a mistake the server used to find at runtime; if the types stopped
// catching it, the directive itself would fail the build.
function useMistakesTheCompilerCatches() {
  const send = useCommand(issues, "send");
  void send.run("i1", { message: "y el reporte también" });
  void send.rehearse("i1", { message: "y el reporte también" });
  void send.run("i1");

  // @ts-expect-error — a field the Command does not take
  void send.run("i1", { mesage: "y el reporte también" });
  // What a Command answers is its operation's, with no type argument written.
  void send.run("i1", { message: "…" }).then((answer) => answer?.run_id);
  // @ts-expect-error — a Command the entity does not declare
  useCommand(issues, "sned");

  // Written type arguments keep the loose shape every screen had: forge's
  // `useCommand<Issue, Answer>(issues, "open")` still compiles.
  void useCommand<Issue, { id: string }>(issues, "anything").run("i1", { any: 1 });

  // A row's Commands are its entity's: their names, and the body each one takes.
  const listing = useListing(issues);
  useRowCommands(listing, [
    { command: "send", label: "Enviar", icon: Send, body: () => ({ message: "…" }) },
    { command: "stop", label: "Detener", icon: Send },
  ]);
  // A Command over many records takes the same names and bodies as over one.
  const sendAll = useBatchCommand(issues, "send");
  void sendAll.run(chosen(["i1", "i2"]), { message: "a todos" });
  // @ts-expect-error — a field the Command does not take, run over many
  void sendAll.run(chosen(["i1"]), { mesage: "a todos" });
  // @ts-expect-error — a Command the entity does not declare, run over many
  useBatchCommand(issues, "sned");

  // @ts-expect-error — a Command the entity does not declare, on a row
  useRowCommands(listing, [{ command: "sned", label: "Enviar", icon: Send }]);
  useRowCommands(listing, [
    // @ts-expect-error — a row's body checked against its own Command
    { command: "send", label: "Enviar", icon: Send, body: () => ({ mesage: "…" }) },
  ]);

  return (
    <>
      <CommandButton entity={issues} command="send" body={{ message: "…" }} label="Enviar" />
      {/* @ts-expect-error — the button checks the body against its Command too */}
      <CommandButton entity={issues} command="send" body={{ mesage: "…" }} label="Enviar" />
    </>
  );
}

test("an entity's Commands are its contract's operations, by name", () => {
  assert.equal(issues.operations.commands.send.identity, "project.CommandSendIssue");
  assert.equal(issues.operations.commands.stop.rest?.path, "/issues/{issue_id}/stop");
});

test("what a typed Command takes is the compiler's to check: this file only has to compile", () => {
  assert.equal(typeof useMistakesTheCompilerCatches, "function");
});

test("a Command for one record names it where its operation says, with the gesture's key", async () => {
  const sent: unknown[][] = [];
  const operations: OperationTransport = {
    call: async (...args: unknown[]) => {
      sent.push(args);
      return { ok: true } as never;
    },
  };
  const send = issues.operations.commands.send;
  const answer = await callFor(
    operations,
    issues,
    send,
    "i 7",
    { message: "hola" },
    { idempotencyKey: "k-1" },
  );
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual(sent, [
    [send, { message: "hola", issue_id: "i 7" }, { idempotencyKey: "k-1" }],
  ]);
});

test("an answer that comes while its screen is hidden is there on coming back", async () => {
  const { container } = installDocument();
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(container());
  let answer: (value: unknown) => void = () => undefined;
  const operations: OperationTransport = {
    call: () => new Promise((resolve) => (answer = resolve as typeof answer)),
  };
  let send!: CommandState<{ run_id: string }>;
  function Screen() {
    send = useCommand(issues, "send");
    return null;
  }
  const see = (mode: "visible" | "hidden") =>
    act(async () =>
      root.render(
        <GlobalContext operations={operations}>
          <Activity mode={mode}>
            <Screen />
          </Activity>
        </GlobalContext>,
      ),
    );

  await see("visible");
  let ran: Promise<unknown> = Promise.resolve();
  await act(async () => void (ran = send.run("i 7")));
  assert.equal(send.busy, true);
  await see("hidden");
  await act(async () => {
    answer({ run_id: "r-1" });
    await ran;
  });
  await see("visible");
  assert.equal(send.busy, false);
  await act(async () => root.unmount());
});

test("a row command targets the model's numeric zero key without a field catalog", async () => {
  const { container } = installDocument();
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(container());
  const issue = entity<{ number: number }>("project:issue", {
    model: "Issue",
    identity: "number",
  });
  const numbered = records(issue, {
    search: operation<undefined, { issues: { number: number }[] }>({
      identity: "project.QueryListIssues",
      role: "search",
      query: true,
      entities: ["Issue"],
      targets: {},
    }),
    commands: { stop: issues.operations.commands.stop },
  });
  const sent: unknown[] = [];
  const row = { number: 0 };
  const operations: OperationTransport = {
    call: async (one, input) => {
      if (one.query) return { issues: [row] } as never;
      sent.push(input);
      return null as never;
    },
  };
  let stop!: () => void;
  function Board() {
    const listing = useListing(numbered);
    const { rowActions } = useRowCommands(listing, [
      { command: "stop", label: "Stop", icon: Send },
    ]);
    stop = rowActions(row)[0]!.onSelect;
    return null;
  }
  try {
    await act(async () =>
      root.render(
        <GlobalContext operations={operations}>
          <Board />
        </GlobalContext>,
      ),
    );
    await act(async () => stop());
    assert.deepEqual(sent, [{ issue_id: "0" }]);
  } finally {
    await act(async () => root.unmount());
  }
});
