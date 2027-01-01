# The levels, from a button to a product

A screen is built from below: components, a use case, a record, a whole view, a module, a product.
**Each level is the one below, already put together**, so an application starts at the highest one
that solves its screen and goes down only in the part that asks for it. What each level adds and
which architecture it follows — ports and adapters, commands apart from queries, MVVM, plug-ins —
is client-framework's page,
[The levels](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/levels.md);
this one is how they are built on the web. New here? [One level at a time, from zero](one-level-at-a-time.md).

## The problem

A shop charges a due from its own button. Later it wants the due's form, a list of them, a place in
the menu, and the same button inside all of it. Taken from a platform that draws screens from a
model, the form is quick and the button does not fit. Written by hand, the button fits and each
screen solves again the draft, the conflict and the refusal.

## The engineering concept

Composition in two directions:

- **Vertical**: a piece is made of pieces of the level below — a button, a field that knows its
  record, a record's screen, a module, a product.
- **Horizontal**: a screen is made of what several areas give — the payment's own data, the dues it
  covers, its journal entry — and none of them imports the other.

## How the industry solves it, and the alternatives

| Approach                              | How                                                 | Trade-off                                                                       |
| ------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| A component library                   | Everything about data is the application's          | Free to draw; drafts, conflicts and refusals are written per screen             |
| Screens declared over a model         | The platform draws the form and the list            | Fast while it foresees the screen; what it does not is another way of working   |
| A headless library per concern        | A query, a form and a table, each its own           | Free to draw; the application joins three ideas of what a record is             |
| Sincpro: levels made of public pieces | Take the whole screen, one part of it, or its state | Each piece has to be made openable, and each level is checked to work by itself |

## How Sincpro does it, and why

| Level          | Here                                                                                                                         | It is given                             |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1 · Components | [`@sincpro/web-ui`](https://github.com/Sincpro-SRL/sincpro_web_ui): `Button`, `Field`, `List`, `Record`                      | properties                              |
| 2 · Use cases  | `useServiceCommand`, `useServiceQuery`                                                                                       | a method of the client, or one's own    |
| 3 · Records    | `useRecord`, `useListing` (the state), `RecordField`, `EntityPicker`, `Action` (the drawing)                                 | an entity                               |
| 4 · Views      | `RecordScreen`, `EntityList` and their parts, `Dashboard`, `InteractionScreen`, `AggregatesScreen`, or a screen of one's own | an entity, a process, or nothing        |
| 5 · Modules    | `ApplicationModule`, `defineView`, `defineAction`, `recordPoint`, `extensionPoint`; `UserWorkspace`: windows, menu, search   | views, entities, what it adds to others |
| 6 · Product    | `GlobalContext`, the modules it mounts, and the application's own router when it has one                                     | modules                                 |

- **The highest level that solves it, first.** `<RecordScreen entity={dues} />` is the whole screen.
  One of its parts written replaces that part; the rest stays.
- **Going down keeps what there was.** `useRecord` is the state `RecordScreen` draws, so a record
  drawn by hand has the same draft, the same conflict and the same use cases.
- **A view needs no entity.** A calculator, a till, a board or the settings of a printer is a
  `screenView`: it opens, is searched and is composed as any other.
- **A name that is not there does not compile.** A field is one of the record's
  (`FieldName<Due>`), an action's command is the operation itself, and what a screen asks by itself
  only reads.
- **Horizontal composition goes one way.** Who adds knows the place; the place knows nobody: a block,
  an action or a whole view of another module's record ([extension](extension.md)). When several areas take part in one process, an
  `ApplicationService` coordinates it, never the screen.

```mermaid
flowchart LR
  subgraph own [the due's module]
    S["DueSummary · 1"] --> C["ChargeDue · 2"]
    C --> F["DueForm · 3"]
    C --> R["DueScreen · 4"]
    R --> M["payments · 5"]
  end
  A["accounting · 5"] -- "adds the journal entry" --> R
  M --> P["the product · 6"]
  A --> P
```

## Executable example

The same due at each level. Every piece uses the one before it, unchanged:

```tsx runnable
import assert from "node:assert/strict";
import {
  AnsweredByServer,
  apiOf,
  BoundedContext,
  boundedContextOperations,
  entity,
  records,
  operation,
  type OperationTransport,
} from "@sincpro/client-framework";
import { Block, Button } from "@sincpro/web-ui";
import {
  type ApplicationModule,
  entityView,
  RecordField,
  RecordScreen,
  useRecord,
  useScreenRecord,
  useServiceCommand,
} from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

type Due = { id: string; concept: string; pending: number; due_date: string };

// What the generator writes from the contract, and the two lines of its bounded context
const operations = {
  QueryDue: operation<{ id: string }, Due>({
    identity: "payments.QueryDue",
    role: "get",
    query: true,
    entities: ["Due"],
    targets: { Due: "id" },
  }),
  QueryDues: operation<{ criteria?: unknown } | undefined, { dues: Due[] }>({
    identity: "payments.QueryDues",
    role: "search",
    query: true,
    entities: ["Due"],
    targets: {},
  }),
  CommandEditDue: operation<{ id: string; values: Partial<Due> }, Due>({
    identity: "payments.CommandEditDue",
    role: "edit",
    query: false,
    entities: ["Due"],
    targets: { Due: "id" },
  }),
  CommandChargeDue: operation<{ due_id: string }, { receipt: string }>({
    identity: "payments.CommandChargeDue",
    role: "command",
    query: false,
    entities: ["Due"],
    targets: { Due: "due_id" },
  }),
};
const dues = records(entity<Due>("payments:due", { model: "Due" }), {
  search: operations.QueryDues,
  get: operations.QueryDue,
  edit: operations.CommandEditDue,
  commands: { charge: operations.CommandChargeDue },
});
const server: OperationTransport = { call: async () => ({ receipt: "R-1" }) as never };
const paymentsBoundedContext = new BoundedContext<{ server: OperationTransport }>("payments")
  .addDependency("server", server)
  .extend(AnsweredByServer.of(operations));
const paymentsClient = apiOf(
  { due: { charge: operations.CommandChargeDue } },
  boundedContextOperations(paymentsBoundedContext),
);

// Level 1 · components: properties and nothing else
function DueSummary(props: {
  concept: string;
  pending: number;
  busy: boolean;
  onCharge: () => void;
}) {
  return (
    <Block title={props.concept}>
      Owes {props.pending}
      <Button disabled={props.busy} onClick={props.onCharge}>
        Charge
      </Button>
    </Block>
  );
}

// Level 2 · a use case: the button charges
function ChargeDue({ due }: { due: Due }) {
  const charge = useServiceCommand(paymentsClient.due.charge);
  return (
    <DueSummary
      concept={due.concept}
      pending={due.pending}
      busy={charge.busy}
      onCharge={() => void charge.execute({ due_id: due.id })}
    />
  );
}

// Level 3 · a record: read, edited and stored; the drawing is one's own
function DueForm({ id }: { id: string }) {
  const due = useRecord(dues, id);
  if (due.status !== "ready") return null;
  return (
    <>
      <ChargeDue due={due.record} />
      <RecordField record={due} name="due_date" />
      <Button onClick={() => void due.edit.save()}>Save</Button>
    </>
  );
}

// Level 4 · the whole view, already made, with one part of one's own
function ChargeOnScreen() {
  const { record } = useScreenRecord(dues);
  return <ChargeDue due={record} />;
}
function DueScreen() {
  return (
    <RecordScreen entity={dues}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <ChargeOnScreen />
        <RecordScreen.Fields />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}

// Level 5 · a module: where it is found. Level 6 mounts it: <UserWorkspace modules={[payments]} />
const payments: ApplicationModule = {
  name: "payments",
  boundedContexts: [paymentsBoundedContext],
  entities: [dues],
  views: [entityView(dues, { name: "Dues", record: DueScreen })],
};

// Levels 1 and 2 need nothing around them: no provider, no workspace
const due = { id: "C-10", concept: "October", pending: 60, due_date: "2026-12-31" };
assert.match(renderToString(<ChargeDue due={due} />), /October.*Owes.*60.*Charge/s);
assert.equal(payments.views?.[0]?.kind, "due");
void DueForm;
```

Story `137 · La misma cuota, nivel por nivel` runs it in a browser: one test — the area's rule refuses
the charge, then lets it through — passes unchanged at levels 2, 3, 4 and 5.

## Reference

### What to touch to change something

| To change…                                | Touch                                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
| which fields are shown, and in what order | `fields` of `RecordScreen`, `columns` of `EntityList`                                            |
| one field's control                       | `as` of `RecordField`, or `controls` of `RecordScreen.Fields`                                    |
| every amount, or every date, of it all    | [`FieldControlsProvider`](records.md#a-control-for-a-kind-of-value), once around the application |
| a section, the bar, the actions           | that part of the screen: what is not written stays                                               |
| what happens on a save or a command       | the use case: a service of one's own for its operation                                           |
| the whole drawing                         | `useRecord` or `useListing`, and one's own components                                            |
| a screen of one's own, opened by others   | its parts: [`part` and `resolveParts`](PATTERNS.md#a-screen-of-your-own-by-parts)                |
| windows, menu and search                  | one's own router: `GlobalContext routes`                                                         |

### From where each level is imported

| Level | Door                               | It never brings       |
| ----- | ---------------------------------- | --------------------- |
| 3     | `@sincpro/web-framework/records`   | a view or a workspace |
| 4     | `@sincpro/web-framework/views`     | a workspace           |
| 5     | `@sincpro/web-framework/workspace` | —                     |
| all   | `@sincpro/web-framework`           | —                     |

What a built-in screen does, an application does with public pieces: a test holds it, and each name that is
closed says which public one does the same (`tests/entrypoints/closed.test.ts`).

### What the compiler refuses

```tsx
useServiceQuery(paymentsClient.due.charge, { due_id });       // it writes
<RecordField record={due} name="due_dat" />                   // the record has no such field
<Action id="charge" label="Charge" command="chrge" />         // a command is the operation, not its name
```

`FieldName<Due>` is the type of a field's name: the record's own fields, and the parts of a value it
embeds by their path (`receipt.number`). A template drawn over any record that is a fact
(`<T extends Fact>`) names what every fact has. A record nobody typed takes any text.

## What it does not do

- It does not choose the level for the application, nor require one: several live in one screen.
- It does not hold the business's rules: they are the use case's and the backend's.
