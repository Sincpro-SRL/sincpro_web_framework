# One bounded context adds to another's screens

A record belongs to one bounded context, and others know things about it: billing knows what a
member owes, courses which ones they take. `recordPoint(entity)` is the place every record's screen
has for that; `extensionPoint<T>(key)` opens one anywhere else (a portal's home, a menu).
`UserWorkspace modules` is where the application says what it is made of: each area in one value
(`ApplicationModule`), with its bounded contexts, its views, its entities, their models, what may be
done to a record (`defineAction`) and what it adds to the others.

## The problem

A member's record shows their account, their dues and their payments. Written by hand, the record's
file imports billing's block and accounts' block, and those two import the member's entity to read
it: three bounded contexts that import one another. Removing billing breaks the member's screen;
selling the product without courses means editing it; and the first exception thrown by the
payments' block takes the member's form with it, and what was typed there.

Putting the application together has the same shape: the entities of every context in one file, their
models in another, their views in a third, their menu in a fourth. A new context touches the four, and
the forgotten one shows late: a list with rows and no columns.

## The engineering concept

- **[Dependency inversion](https://en.wikipedia.org/wiki/Dependency_inversion_principle)**: who adds
  knows the place; the place knows nobody. The arrow between two contexts goes one way.
- **Extension point / contribution**, as
  [VS Code](https://code.visualstudio.com/api/references/contribution-points) and
  [Backstage](https://backstage.io/docs/frontend-system/architecture/extensions) name it: a place
  declares what it takes, and others contribute to it.
- **Composition root**: one file says what the application is made of. Nothing registers itself on
  import, so what is not in that list is not there.
- **Bulkhead**: a piece that breaks takes only its own place, with an
  [error boundary](https://react.dev/reference/react/Component) around each.

## How the industry solves it, and the alternatives

| Approach                                 | How                                              | Trade-off                                                                         |
| ---------------------------------------- | ------------------------------------------------ | --------------------------------------------------------------------------------- |
| The owner imports each block             | The record's file lists them                     | Plain and typed; the owner knows everybody, and the imports go round              |
| View inheritance (Odoo)                  | A module patches the owner's view by XPath       | Reaches anything; breaks when the owner moves a tag, and says so in production    |
| A registry filled on import              | Each module calls `register("name", component)`  | Little code; depends on the order of imports, and what a string names has no type |
| Sincpro: typed places, given at the root | `point.add({ id, … })` in `UserWorkspace`'s list | The place decides what it takes; a place nobody opened cannot be added to         |

## How Sincpro does it, and why

- **The place of a record is its entity's.** `recordPoint(memberEntity)` needs nothing from the members'
  context but the entity: no screen opens it, and the framework's own record screen already draws it.
- **What a place takes is its type.** `recordPoint` takes a `Block`, `Actions`, `Metrics` and `links`; a prop it
  does not know does not compile. The place is never looked up by a string.
- **It is data until the application is given it.** `add` returns a value; a bounded context lists its
  own, and the application lists its bounded contexts. Read that list and you know what is there.
- **Order is asked for by name, not by number.** `before` or `after` another piece's id, whichever was
  given first. A neighbour that is not installed is not a mistake — the piece goes in the order it was
  given —; one whose context IS installed is a misspelling, and the console says it.
- **Each piece stands alone.** One that throws says so in its place («Try again»), is reported once as
  `piece <id>`, and the record goes on. Its code may come when it is first drawn
  ([`lazy`](https://react.dev/reference/react/lazy)).
- **Permissions are the application's.** The list is made for who is signed in: a context gives what
  it adds as a function of what they may do (`additions: can(PAYMENTS) ? […] : []`), and one they have
  no right to is not there.

```mermaid
flowchart LR
  subgraph billing [billing]
    dues["Dues block"]
    pay["RegisterPayment"]
  end
  subgraph members [members]
    entity["members entity"]
    record["member's record"]
  end
  root["UserWorkspace<br/>modules"]
  dues -- "recordPoint(memberEntity).add" --> root
  pay --> root
  billing -- imports --> entity
  members --> root
  root -- "draws, in order, each alone" --> record
```

## Executable example

Billing adds to the member's record and to the portal's home. The order is the one asked for, and a
piece that broke would take only its place:

```tsx runnable
import assert from "node:assert/strict";

import { defineEntity, defineMeta, field } from "@sincpro/client-framework";
import { extensionPoint } from "@sincpro/client-framework/composition";
import { AdditionsProvider, useAdded } from "@sincpro/client-framework/screens";
import {
  type ApplicationModule,
  Isolated,
  recordPoint,
  useScreenRecord,
} from "@sincpro/web-framework";
import type { ComponentType } from "react";
import { renderToString } from "react-dom/server";

type Member = { id: string; name: string };
const memberEntity = defineEntity<Member>({ name: "Member", boundedContext: "members" });

// The portal opens a place of its own, and says what it takes.
const home = extensionPoint<{ View: ComponentType }>("portal.home");

// Billing knows members and the portal's home. Neither knows billing.
function Dues() {
  const { record } = useScreenRecord(memberEntity);
  return <p>What {record.name} owes</p>;
}
const billing: ApplicationModule = {
  name: "billing",
  metas: {
    "billing:due": defineMeta({
      aggregate: "Due",
      identity: "id",
      name: "Dues",
      fields: { id: field.text({ label: "Code" }) },
    }),
  },
  additions: [
    recordPoint(memberEntity).add({ id: "billing.dues", Block: Dues }),
    home.add({ id: "billing.balance", View: () => <li>Your balance is up to date</li> }),
  ],
};
const courses: ApplicationModule = {
  name: "courses",
  views: [],
  additions: [
    home.add({
      id: "courses.next",
      before: "billing.balance",
      View: () => <li>Your next course</li>,
    }),
  ],
};

// Whoever owns a place draws what was added to it.
function Home() {
  return useAdded(home).map(({ id, View }) => (
    <Isolated key={id} id={id}>
      <View />
    </Isolated>
  ));
}

const html = renderToString(
  <AdditionsProvider additions={[...billing.additions!, ...courses.additions!]}>
    <Home />
  </AdditionsProvider>,
);
assert.ok(html.indexOf("Your next course") < html.indexOf("Your balance is up to date"));
```

## Reference

### `recordPoint(entity)`: a record's screen

```tsx
recordPoint(memberEntity).add({
  id: "billing.dues", // unique in the place; its bounded context's name first
  after: "accounts.account", // optional: beside which one
  Block: Dues,
  Actions: RegisterPayment,
  links: (member) => [
    { icon: Receipt, label: "Payments", list: payments, title: member.name, where: … },
  ],
});
```

| It takes  | What it is                                                      | Where it is drawn                                                                                              |
| --------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `Block`   | A component; it reads the record with `useScreenRecord(entity)` | In the paper: after the pages in the framework's screen, where `RecordScreen.Added` is in one written by parts |
| `Actions` | A component that draws `<Action>`s                              | In the dock, after the screen's own; the call to action is the screen's while it has one                       |
| `links`   | The same as `RecordScreen links`, from the record               | In the rail, counted and opened by the screen, after its own                                                   |

A screen written by parts says where the blocks go, as it does with every part:

```tsx
<RecordScreen entity={memberEntity}>
  <RecordScreen.Rail />
  <RecordScreen.Paper>
    <RecordScreen.Fields />
    <RecordScreen.Added />
  </RecordScreen.Paper>
</RecordScreen>
```

Without it the blocks are not drawn, and the console says whose were left out; actions and links have
their place whatever the paper says. Inside a `RecordScreen.Aggregate`, `Added` draws what was added
to THAT record. Nothing is drawn on a record that is not stored yet: nobody knows anything about it.
Story 129.

<a id="a-view-of-anothers-record"></a>

### `defineView(entity, …)`: another way of looking at a record

A payment is one record, and it is looked at as a payment, as its receipt, as its journal entry or as
the form of the cash register. Each is a view of it, and any module brings one:

```tsx
// accounting: it knows payments; payments does not know accounting
export const journalEntry = defineView(paymentEntity, {
  id: "accounting.journal-entry",
  title: "Journal entry",
  when: ["state", "=", "posted"], // offered only on the posted ones
  load: () => import("./journal_entry"), // or `record: JournalEntry`
});

// payments: the same form, in the context of the cash register
export const atTheRegister = defineView(paymentEntity, {
  id: "payments.register",
  title: "Cash register",
  starting: { method: "cash" }, // what one created here starts with
  record: () => <RecordScreen entity={paymentEntity} fields={["amount", "customer_id"]} />,
});

export const accounting: ApplicationModule = {
  name: "accounting",
  views: [journalEntry, listView(toPost)],
};
```

- **The record is one.** ⌘K finds it once, and each view is a reference to it —
  `journalEntry.ref("P-0001")` —: a link, a tab and a window keep which one it was.
- **The views are offered over the record's screen**, whoever draws it: a strip, the open one marked.
  One is changed in place, and what was typed and not stored is asked about first.
- **What is drawn is the same record**: `RecordScreen`, `useRecord` or a drawing of one's own, with its
  draft, its conflict and its use cases.
- **A list opens its records in the one it is for**: `defineList(paymentEntity, { …, opens: journalEntry })`.
- **A module that is not installed brings no view**, and a link to one shows the record.

| Of a view                      | What it is                                                                         |
| ------------------------------ | ---------------------------------------------------------------------------------- |
| `id`, `title`, `icon`          | Its name in links, its words in the strip and in the tab                           |
| `when`                         | On which records it is offered: a function of the record, or a criteria expression |
| `before`, `after`              | Beside which other view it goes                                                    |
| `starting`                     | What a record created in it starts with (`view.newRef(values)`)                    |
| `record` or `load`             | Its screen, or the chunk that brings it                                            |
| `<RecordInView entity record>` | The same strip and the same choice, on a page of the application's own             |
| `useRecordViews(entity)`       | The views there are, for a drawing of one's own                                    |

A view of nothing — a calculator, a till, a board — is a [`screenView`](workspace.md), and a way of
looking at many records is a [named list](collections.md). Story 138.

<a id="an-action-written-once"></a>

### `defineAction(entity, …)`: what may be done to a record, written once

«Post» an invoice was written on its screen, again on its row, and was not in ⌘K; the two that were
there disagreed on when it is offered. The module that knows it writes it once, and publishes it:

```tsx
// accounting: it knows invoices; invoices does not know accounting
export const post = defineAction(invoiceEntity, {
  id: "accounting.post",
  label: "Post",
  command: accountingClient.invoice.post,
  when: ["state", "=", "draft"], // offered only on the drafts
  primary: true,
  look: { icon: BookCheck },
});

export const voidInvoice = defineAction(invoiceEntity, {
  id: "accounting.void",
  label: "Void…",
  command: accountingClient.invoice.void,
  destructive: true, // what it would do is asked first, and shown
  look: {
    icon: BookX,
    onRows: false,
    ask: [{ name: "reason", label: "Reason", required: true }],
  },
});

export const accounting: ApplicationModule = {
  name: "accounting",
  actions: [post, voidInvoice],
};
```

One that does something of the application's own — nothing a server publishes — executes its use case, in the same
place. What it would do is said by `rehearsal`, in words or by a use case that answers them, and one that is
`destructive` has it:

```tsx
export const forgive = defineAction(dueEntity, {
  id: "payments.forgive",
  label: "Forgive",
  command: (due, { reason }, call) =>
    paymentsBoundedContext.execute(new CommandForgiveDue(due.id, String(reason)), call),
  rehearsal: (due) => ({ text: `${due.concept} is no longer owed`, data: {} }),
  destructive: true,
  look: { icon: HandCoins, ask: [{ name: "reason", label: "Reason", required: true }] },
});
```

| Where it is offered            | How                                                                               |
| ------------------------------ | --------------------------------------------------------------------------------- |
| The record's screen            | In the dock, after the screen's own; a destructive one, in «More»                 |
| The rows of its entity's lists | As an icon, when it has one; not in the trash, nor in a list opened to choose     |
| ⌘K, over the record on screen  | With everything else the dock offers; it runs in the screen, with its window      |
| A block about it (`Aggregate`) | With that record's steps, saying whose it is                                      |
| A list or cards of one's own   | `<PublishedActions on={invoiceEntity} />`, written in [`useActions`](PATTERNS.md) |

- **It is the client's** (`@sincpro/client-framework`): when it is offered, its words and what is
  sent are the same on a phone. `look` is what the web draws it with.
- **What it sends and what it asks is checked where it is written**: `body: (invoice) => ({ … })` and
  `look.ask` name fields its command takes, and a misspelled one does not compile.
- **A screen says it its own way** by writing it: an `<Action>` with the same `id` takes its place there. One
  that offers none says `publishedActions={false}`, on `RecordScreen` and on `EntityList`.
- **`when` is a hint, never protection**: the server decides, and its refusal is said in the window.
- **One that breaks takes only itself**, is reported as `piece <id>` and is not offered.

| Of an action       | What it is                                                                 |
| ------------------ | -------------------------------------------------------------------------- |
| `id`, `label`      | Its name, its module's first; its words, or a function of the record       |
| `command`, `body`  | A method of the client or an operation of the entity; what it is sent with |
| `boundedContext`   | Who executes `command` when it makes a Command of the application's own    |
| `rehearsal`        | What such a one would do: in words, or a Command that answers them         |
| `when`, `disabled` | On which records it is offered; when it is offered and not to be pressed   |
| `primary`          | THE action of the record; the screen's own goes first                      |
| `destructive`      | What it would do is asked first: the server's dry run, or its `rehearsal`  |
| `look`             | `icon`, `shortcut`, `tucked` (in «More»), `ask`, `dialog`, `onRows`        |

On a page of the application's own routes there is no workspace to give them:
`<PublishedActionsProvider actions={joinedModules(modules).actions}>` does. Story 139.

### A place of your own

| Piece                           | What it does                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------- |
| `extensionPoint<T>(key)`        | Opens a place; `T` is what it takes. Two points with one key are the same place |
| `point.add({ id, before?, … })` | One piece for it: a value, given to the application                             |
| `useAdded(point)`               | The pieces, in order, for whoever draws the place                               |
| `<Isolated id>`                 | Draws one so that only it can break, and waits for it when it is `lazy`         |
| `<AdditionsProvider additions>` | Gives them, in a face with a shell of its own; `UserWorkspace` already does     |

A place is part of its owner's public contract, as a Command is: export it by the owner's door, beside
its entities.

### A bounded context, whole: `ApplicationModule`

```tsx
// domains/billing/entrypoints/admin/index.ts
export const billingScreens = (operations: OperationTransport): ApplicationModule => ({
  name: "billing",
  entities: [invoiceEntity, paymentEntity],
  metas: metasOf(contract, "billing"),
  events: eventMetasOf(contract),
  views: [
    entityView(invoiceEntity, { name: "Invoices" }),
    entityView(paymentEntity, { name: "Payments" }),
    atTheRegister,
  ],
  additions: [recordPoint(memberEntity).add({ id: "billing.dues", Block: Dues })],
});

// the application
<UserWorkspace operations={operations} modules={[membersScreens, billingScreens]} />;
```

`name` and `views` are always said (a context that only adds has `views: []`); the rest when there is
any. Two contexts with one name, or two pieces with one id in one place, are an error at start-up. The
app's own `views`, `entities`, `metas` and `events` are for what belongs to no bounded context, and
count over theirs.

### While the application runs

The list may change: another plan, another role, a module loaded with `import()`.

```tsx
<UserWorkspace modules={[members, billing, ...(plan.courses ? [courses] : [])]} … />
```

- **Added**, its views open, its lists have their columns, a relation to its entities is resolved, and
  its pieces appear in the records already open. What was being typed in them stays.
- **Taken away**, its pieces go and its views no longer open; one that was open says that nobody knows
  how to draw it. What the application learned (its models) is kept.
- A list written inline is fine; each context in it has to be the same value from one render to the
  next (a constant, or a `useMemo`): another one draws its views again from nothing.

Story 130.

## What it does not do

- It adds to records and to the places an application opens. A list's columns are still the list's
  own (`CollectionList.Column`).
- It does not change what the owner wrote: a piece is added, never put in the place of another.
- It does not load code from somewhere else: a bounded context is a value of the same build.
- «Try again» draws the piece again; it does not ask for its code again. A `lazy` whose code could not
  be downloaded stays so until the page is reloaded: React keeps its answer.
- `useAdded` does not wrap the pieces: a place that draws them without `Isolated` breaks with them.
