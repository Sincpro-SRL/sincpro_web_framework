import assert from "node:assert/strict";

import {
  defineCollection,
  defineEntity,
  defineRecord,
  operation,
  type OperationTransport,
} from "@sincpro/client-framework";
import { chosen } from "@sincpro/client-framework/collections";
import { runOnRecord } from "@sincpro/client-framework/records";
import type { CommandState } from "@sincpro/client-framework/screens";
import {
  CollectionList,
  CommandButton,
  defineAction,
  EntityList,
  EntityRecord,
  GlobalContext,
  useBatchCommand,
  useCollection,
  useRecord,
  useRecordCommand,
  useRowCommands,
  useSelection,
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

const search = operation<{ criteria?: unknown }, { issues: Issue[] }>({
  identity: "project.QueryListIssues",
  role: "search",
  query: true,
  entities: ["Issue"],
  targets: {},
  rest: { method: "GET", path: "/issues" },
});
const commands = {
  send: commandOf<{ issue_id: string; message: string }, { run_id: string }>(
    "project.CommandSendIssue",
    "/issues/{issue_id}/messages",
  ),
  stop: commandOf<{ issue_id: string }, null>(
    "project.CommandStopIssue",
    "/issues/{issue_id}/stop",
  ),
};
const issueEntity = defineEntity({
  name: "Issue",
  boundedContext: "project",
  collection: { search },
  record: { commands },
});

// Never called: what it holds is checked by the compiler (`make typecheck`). Each
// `@ts-expect-error` is a mistake the server used to find at runtime; if the types stopped
// catching it, the directive itself would fail the build.
function useMistakesTheCompilerCatches() {
  const send = useRecordCommand(issueEntity.record, issueEntity.record.commands.send);
  void send.run("i1", { message: "y el reporte también" });
  void send.rehearse("i1", { message: "y el reporte también" });
  void send.run("i1");

  // @ts-expect-error — a field the Command does not take
  void send.run("i1", { mesage: "y el reporte también" });
  // What a Command answers is its operation's, with no type argument written.
  void send.run("i1", { message: "…" }).then((answer) => answer?.run_id);
  // @ts-expect-error — a Command the record does not declare
  useRecordCommand(issueEntity.record, issueEntity.record.commands.sned);

  // A row's Commands are its record's, and the body each one takes.
  const collection = useCollection(issueEntity.collection);
  useRowCommands(collection, issueEntity.record, [
    {
      command: issueEntity.record.commands.send,
      label: "Enviar",
      icon: Send,
      body: () => ({ message: "…" }),
    },
    { command: issueEntity.record.commands.stop, label: "Detener", icon: Send },
  ]);
  // A Command over many records takes the same names and bodies as over one.
  const sendAll = useBatchCommand(
    issueEntity.collection,
    issueEntity.record,
    issueEntity.record.commands.send,
  );
  void sendAll.run(chosen(["i1", "i2"]), { message: "a todos" });
  // @ts-expect-error — a field the Command does not take, run over many
  void sendAll.run(chosen(["i1"]), { mesage: "a todos" });
  useBatchCommand(
    issueEntity.collection,
    issueEntity.record,
    // @ts-expect-error — a Command the record does not declare, run over many
    issueEntity.record.commands.sned,
  );

  // @ts-expect-error — never by its name: one misspelled would compile
  useRowCommands(collection, issueEntity.record, [{ command: "send", label: "Enviar" }]);
  useRowCommands(collection, issueEntity.record, [
    {
      command: issueEntity.record.commands.send,
      label: "Enviar",
      icon: Send,
      // @ts-expect-error — a row's body checked against its own Command
      body: () => ({ mesage: "…" }),
    },
  ]);

  return (
    <>
      <CommandButton
        definition={issueEntity.record}
        command={issueEntity.record.commands.send}
        body={{ message: "…" }}
        label="Enviar"
      />
      {/* @ts-expect-error — the button checks the body against its Command too */}
      <CommandButton
        definition={issueEntity.record}
        command={issueEntity.record.commands.send}
        body={{ mesage: "…" }}
        label="Enviar"
      />
    </>
  );
}

/** What a module publishes on an issue: what it sends and what it asks a person are fields its Command
 *  takes, checked where they are written. */
const words = { id: "project.send", label: "Enviar", command: commands.send };
export const publishedActions = [
  defineAction(issueEntity, { ...words, look: { ask: ["message"] } }),
  defineAction(issueEntity, {
    ...words,
    body: () => ({ message: "…" }),
    look: { icon: Send },
  }),
  // @ts-expect-error — a person is not asked for a field the Command does not take
  defineAction(issueEntity, { ...words, look: { ask: ["mesage"] } }),
  // @ts-expect-error — nor is one sent
  defineAction(issueEntity, { ...words, body: () => ({ mesage: "…" }) }),
  // @ts-expect-error — what the web draws it with is the web's: a look has no such field
  defineAction(issueEntity, { ...words, look: { icno: Send } }),
  // A use case of one's own says no more of what it takes than what it reads.
  defineAction(issueEntity, {
    id: "project.note",
    label: "Anotar…",
    command: (issue, { text }, call) => `${issue.id} ${text} ${call.idempotencyKey}`,
    look: { ask: ["text"] },
  }),
];

type Due = { id: string; concept: string; state: string };
const due = defineRecord({
  get: (id): Due => ({ id, concept: "January", state: "open" }),
  commands: {
    settle: (one, { method }: { method: string }) => ({ receipt: `${one.id} ${method}` }),
    reopen: () => null,
  },
});
const dues = defineCollection({
  rows: [{ id: "c-1", concept: "January", state: "open" }] as Due[],
  commands: {
    remind: (chosen, { text }: { text: string }) =>
      `${chosen.by === "keys" ? chosen.keys.length : "all"}: ${text}`,
  },
});

const dueEntity = defineEntity({
  name: "Due",
  boundedContext: "payments",
  collection: dues,
  record: due,
});

/** The same of the record and of the collection on screen, which say whose they are. */
function OnScreen() {
  const record = useRecord(due, "c-1");
  const list = useCollection(dues);
  const { selection } = useSelection(list);
  const receipts: string[] = [];
  return (
    <>
      <CommandButton
        command={record.commands.settle}
        body={{ method: "cash" }}
        label="Settle"
        onDone={({ receipt }) => receipts.push(receipt)}
      />
      <CommandButton command={record.commands.settle} ask={["method"]} label="Settle…" />
      <CommandButton command={record.commands.reopen} label="Reopen" />
      <CommandButton
        command={list.commands.remind}
        chosen={selection}
        ask={["text"]}
        label="…"
      />
      {/* @ts-expect-error — by what method is neither said nor asked */}
      <CommandButton command={record.commands.settle} label="Settle" />
      {/* @ts-expect-error — a field the command does not take */}
      <CommandButton command={record.commands.settle} body={{ way: "cash" }} label="Settle" />
      <EntityRecord
        entity={issueEntity}
        actions={(issue) => [
          <CommandButton
            key="send"
            command={issue.commands.send}
            body={{ message: "…" }}
            label="Enviar"
          />,
          // @ts-expect-error — a Command the record does not declare
          <CommandButton key="sned" command={issue.commands.sned} label="Enviar" />,
        ]}
      />
      <CollectionList
        collection={list}
        selectionActions={(chosen, { commands }) => [
          <CommandButton
            key="remind"
            command={commands.remind}
            chosen={chosen.selection}
            body={{ text: "hi" }}
            label="Remind"
          />,
          <CommandButton
            key="remnd"
            // @ts-expect-error — the collection has no such command
            command={commands.remnd}
            chosen={chosen.selection}
            label=""
          />,
        ]}
      />
      <EntityList
        entity={dueEntity}
        selectionActions={(chosen, { commands }) => (
          <CommandButton
            command={commands.remind}
            chosen={chosen.selection}
            ask={["text"]}
            label="Remind…"
          />
        )}
      />
      {/* @ts-expect-error — of which ones is not said */}
      <CommandButton command={list.commands.remind} body={{ text: "hi" }} label="Remind" />
    </>
  );
}

test("an entity's Commands are its contract's operations, by name", () => {
  assert.equal(issueEntity.record.commands.send.identity, "project.CommandSendIssue");
  assert.equal(issueEntity.record.commands.stop.rest?.path, "/issues/{issue_id}/stop");
});

test("what a typed Command takes is the compiler's to check: this file only has to compile", () => {
  assert.equal(typeof useMistakesTheCompilerCatches, "function");
  assert.equal(typeof OnScreen, "function");
});

test("a Command for one record names it where its operation says, with the gesture's key", async () => {
  const sent: unknown[][] = [];
  const operations: OperationTransport = {
    call: async (...args: unknown[]) => {
      sent.push(args);
      return { ok: true } as never;
    },
  };
  const send = issueEntity.record.commands.send;
  const answer = await runOnRecord(
    issueEntity.record,
    send,
    { id: "i 7" },
    { message: "hola" },
    { operations, idempotencyKey: "k-1" },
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
    send = useRecordCommand(issueEntity.record, issueEntity.record.commands.send);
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
  assert.equal(send.isRunning, true);
  await see("hidden");
  await act(async () => {
    answer({ run_id: "r-1" });
    await ran;
  });
  await see("visible");
  assert.equal(send.isRunning, false);
  await act(async () => root.unmount());
});

test("a row command targets the model's numeric zero key without a field catalog", async () => {
  const { container } = installDocument();
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(container());
  const numbered = defineCollection<{ number: number }>({
    name: "Issue",
    identity: "number",
    search,
  });
  const issue = defineRecord<{ number: number }>({
    name: "Issue",
    identity: "number",
    commands: { stop: commands.stop },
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
    const collection = useCollection(numbered);
    const { rowActions } = useRowCommands(collection, issue, [
      { command: commands.stop, label: "Stop", icon: Send },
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
