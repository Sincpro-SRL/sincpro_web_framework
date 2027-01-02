# Commands and use cases: acting from a screen

A screen acts in two ways. **A command of a record, or of the ones chosen** — post an invoice, remind these
dues — is on what is on screen: `record.commands.post`, `collection.commands.remind`. It is run there, or handed
to a `CommandButton`; it is offered on each row (`commands`, `useRowCommands`), and run once per record of a
selection with `useBatchCommand`. **A use case that is about no record** — a `Feature` or
`ApplicationService` of `@sincpro/client-framework` — is run with `useServiceCommand` and drawn
with `ServiceButton`. They share one gesture: off while it runs, a refusal where it happened, a
dry run before what destroys, and one idempotency key per gesture so a retry runs once.

## The problem: a double charge and a refusal nobody reads

A cashier presses «Charge» and the network drops the answer. They press again and the customer is
charged twice. Another presses «Cancel order» on the wrong row and nothing asked first. A refusal
(«the period is closed») appears as a generic toast in the corner while the button that caused it
looks like it worked. A batch of 300 payments stops at the first failure and nobody knows which
ones ran.

## The engineering concept

- **Command pattern** ([GoF](https://refactoring.guru/design-patterns/command)): an action is a
  value — its name and its input — sent to whoever runs it.
- **Idempotency keys** ([IETF draft](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/)):
  the client names each attempt, and the server answers a repeated key with the first answer.
- **Dry run**: the same use case run without effects shows what it would do, before the person
  confirms.

## How the industry solves it, and the alternatives

| Approach                                  | How                                                            | Trade-off                                                             |
| ----------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| `onClick={() => fetch(...)}`              | A request per button                                           | Direct; double submits, lost refusals, no dry run                     |
| Mutation hooks (TanStack `useMutation`)   | Status, error and retries around a promise                     | Solid state; idempotency and confirmation are the app's               |
| Confirmation dialogs written per action   | A modal before each destructive call                           | Explicit; says «are you sure?», not what will happen                  |
| Sincpro `CommandButton` / `ServiceButton` | The gesture, the key, the dry run and the refusal in one piece | One behaviour for every action; the use case stays in the application |

## How Sincpro does it, and why

- **A command is the value itself, never its name.** `command={record.commands.close}`: one that is not there, or a
  field it does not take, does not compile. Who answers it is an operation of a server or a function of the
  application, and the button does not know which.
- **What is on screen knows which one it is.** Its definition and its key are not written again on each button, and when
  a command is over the record — or the list — is read again, once.
- **What it needs is said or asked.** A command that takes something does not compile with neither `body` nor `ask` — on a
  button, in an `<Action>`, among the commands of a row —, and what is said or asked is something it takes:
  `ask={["methodd"]}` does not compile either.
- **One that acts on something else says on which.** Sent without it, it would be refused for a field the person
  never saw: it fails before it leaves, and says what is missing.
- **One key per gesture.** `runOnRecord` sends the record's id where the operation names it and the
  gesture's idempotency key; `retryKeys` keeps the key while the answer is unknown, so a retry
  after a lost answer runs once. A use case of the application's own keeps it until it answers:
  the step that failed may come after one that was done, and each step asks with the key it had.
- **Ask what it would do.** An action that destroys runs dry first (`rehearse`, or the
  Command's own dry run) and shows the answer before «Confirm».
- **Ask what it needs.** `ask={[…]}` lists the answers an action takes, and its window opens with the
  cursor in the first one left to give (not on a phone); «Confirm» stays off until they are given. How
  long or what shape an answer must be is the use case's to refuse.
- **A refusal is shown where it happened**; an unexpected failure is reported once.

```mermaid
sequenceDiagram
  actor person as Person
  participant button as CommandButton
  participant server as sincpro_framework
  person->>button: presses «Cancel order»
  button->>server: the Command, dry run
  server-->>button: what it would do
  button->>person: shows it; «Confirm» once the answers are given
  person->>button: Confirm
  button->>server: the Command · Idempotency-Key k-1
  server--xbutton: (the answer is lost)
  button->>server: retried · Idempotency-Key k-1
  server-->>button: the first answer — run once
```

## Executable example

A command is run on one record, whoever answers it: a use case of the application is handed the record, and an
operation of a server is sent its key where it takes it, with the gesture's:

```tsx runnable
import assert from "node:assert/strict";

import {
  BoundedContext,
  Command,
  defineRecord,
  operation,
  type OperationTransport,
  servicesWith,
} from "@sincpro/client-framework";
import { runOnRecord } from "@sincpro/client-framework/records";

type Issue = { id: string; title: string };

// A use case of the application
class CommandNotify extends Command<string> {
  constructor(
    readonly title: string,
    readonly to: string,
  ) {
    super();
  }
}
const { Feature } = servicesWith<Record<never, never>>();
const supportBoundedContext = new BoundedContext("support").feature(
  CommandNotify,
  class Notify extends Feature<CommandNotify, string> {
    async execute({ title, to }: CommandNotify) {
      return `${to} was told of «${title}»`;
    }
  },
);

// An operation of a server's contract: what the generator writes
const closeIssue = operation<{ issue_id: string; reason: string }, { closed: boolean }>({
  identity: "support.CommandCloseIssue",
  role: "command",
  query: false,
  entities: ["Issue"],
  targets: { Issue: "issue_id" },
});

const issue = defineRecord({
  name: "Issue",
  get: (id): Issue => ({ id, title: "The report is slow" }),
  commands: {
    close: closeIssue,
    notify: ({ title }: Issue, { to }: { to: string }, call) =>
      supportBoundedContext.execute(new CommandNotify(title, to), call),
  },
});

const sent: unknown[][] = [];
const operations: OperationTransport = {
  call: async (...asked: unknown[]) => {
    sent.push(asked);
    return { closed: true } as never;
  },
};
const { close, notify } = issue.commands;
const gesture = { operations, idempotencyKey: "k-1" };
await runOnRecord(issue, close, { id: "I-7" }, { reason: "duplicate" }, gesture);
assert.deepEqual(sent, [
  [close, { reason: "duplicate", issue_id: "I-7" }, { idempotencyKey: "k-1" }],
]);
assert.equal(
  await runOnRecord(issue, notify, { id: "I-7" }, { to: "Ana" }),
  "Ana was told of «The report is slow»",
);
```

## Reference

### One trace from the click to the database

What happens when a screen runs one of the application's use cases — one trace from the click to
the database:

```mermaid
sequenceDiagram
  actor person as Person
  participant screen as Screen<br/>(useServiceCommand)
  participant service as CloseAndNotify<br/>(ApplicationService)
  participant feature as Issues<br/>(Feature)
  participant client as Generated client<br/>(bound transport)
  participant server as sincpro_framework

  person->>screen: presses «Close»
  screen->>service: run(input) — isRunning
  service->>service: interceptor opens project/CloseAndNotify
  service->>feature: this.feature.Issues.close(…)
  feature->>feature: child span project/Issues.close
  feature->>client: this.client.closeIssue(…)
  client->>server: POST … traceparent, sincpro-context
  server-->>client: answer (the server's span is a child of the client's)
  client-->>screen: answer — or a failure: refused (shown) / unexpected (reported once)
```

### Running a use case: `useServiceCommand` and `ServiceButton`

An operation is its method on the client, given its input — typed by the contract, with one
idempotency key per gesture, the same until it answers or the input changes:

```tsx
function CloseButton({ issueId }: { issueId: string }) {
  const close = useServiceCommand(projectClient.issue.close); // run · isRunning · answer · error
  return (
    <>
      <Button disabled={close.isRunning} onClick={() => close.run({ issue_id: issueId })}>
        Close
      </Button>
      {close.error ? <Refused error={close.error} /> : null}
    </>
  );
}
```

What the application wrote itself — several calls, a decision between them — is its bounded
context and its Command:

```tsx
const close = useServiceCommand(projectBoundedContext, CommandCloseAndNotify);
await close.run(new CommandCloseAndNotify(issueId));
```

Pressed again after a failure, it is the same gesture: closing asks with the key it had, and only
the notice that was missing is sent. A new value each time — the moment, a new record's id — is
made once, in the Command.

`projectClient` is made over the bounded context (`clientOf(boundedContextOperations(…))`), so
both are its use cases: a rule written there answers this button, a `CommandButton` and the
record's own «Save» alike.

Or the button that draws it — `CommandButton`'s gesture for a use case: off while it runs, a
refusal where it happened, and an action that destroys asks first what it would do (the use case
run dry) and shows it:

```tsx
<ServiceButton
  label="Cancel"
  run={(_asked, gesture) =>
    projectBoundedContext.execute(new CommandCancelIssue(issue.id), gesture)
  }
  rehearse={() => projectBoundedContext.execute(new CommandCancelIssue(issue.id, true))}
/>
```

`run` receives what was asked and the gesture, which `execute` takes as it is; `<Action run>`
receives the record first. One that does not pass it on is executed as a new one each time.

### A command as a button: `CommandButton`

Of the record on screen, of the ones chosen, or of any other record:

```tsx
const record = useRecord(due, "c-1");
<CommandButton command={record.commands.settle} body={{ method: "cash" }} label="Settle" />;

const list = useCollection(dues);
const { selection } = useSelection(list);
<CommandButton
  command={list.commands.remind}
  chosen={selection}
  ask={["text"]}
  label="Remind…"
/>;

// one that is not on screen: whose it is, and which
<CommandButton definition={due} command={due.commands.reopen} id="c-7" label="Reopen" />;
```

| On                          | `command`                                                                                              | Besides                        |
| --------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------ |
| The record on screen        | `record.commands.settle` — the one `useRecord`, `useScreenRecord` or `actions={(record) => …}` answers | —                              |
| The ones chosen of the list | `collection.commands.remind`                                                                           | `chosen`                       |
| Any other record            | `due.commands.settle`, of its definition                                                               | `definition`, `id` or `record` |

`useCommandAction` takes the same three, for a dock. Written as an `<Action>`, a command is the value of the
definition, and its place says what it is run on: a row, the record, or — in `CollectionList.SelectionActions` — the
ones chosen, by a command of their collection. What it is sent with is said as it is, or read from that place:

```tsx
<Action id="settle" label="Settle" command={due.commands.settle} body={{ method: "cash" }} />
<Action id="charge" label="Charge" command={due.commands.charge} body={(one) => ({ amount: one.pending })} />
```

Story 146.

### An action that asks first

An action that asks before it runs says which answers it needs — «Confirmar» stays off, and the
dialog says what is missing, until they are given; how long or what shape an answer must be is
the use case's to refuse:

```tsx
<CommandButton
  command={receipt.commands.reject}
  label="Reject…"
  ask={[{ name: "reason", label: "Reason", widget: "textarea", required: true }]}
/>
```

A field is the record's of that name when it has one, filled with what it holds.

## What it does not do

- It holds no business rule: what an action may do, and when, is the server's or the use case's.
- It does not invent confirmations: an action that destroys shows its own dry run's answer.
