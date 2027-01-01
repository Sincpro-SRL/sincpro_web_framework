# Several aggregates in one screen

A sale, its invoice and its deliveries are three records of three owners, and a person follows them as
one thing. `useAggregates` says which ones they are and governs them together; `AggregatesProvider`
shares them, so that any section asks for its own; `AggregatesScreen` is the screen already made. The
invoice's section is written once, and drawn on the invoice's record, on the sale's follow-up and on a
page of the portal.

## The problem

A record screen is about ONE record: its title, its save and what it waits for are that record's.
Whatever else is drawn on it is a guest, which is edited and saved apart. That is right for an invoice
that shows its customer. It is not right for the screen that follows a sale: the sale, the invoice and
the deliveries move by turns, and none is the owner of the others.

Written by hand with one hook per record, each of those screens solves the same five things again:

1. The invoice is read off the sale, so it waits for it — and there may be none yet.
2. Storing the sale changes what the invoice is read off, and what was being typed in the invoice
   vanishes.
3. Two «Save» buttons, or one that sends two requests and forgets to say that only the first arrived.
4. A sale and its invoice created together: the invoice needs a key that does not exist yet.
5. Leaving with something typed in the second record asks nobody.

## The engineering concept

- **[Aggregate](https://martinfowler.com/bliki/DDD_Aggregate.html)**: a cluster of objects stored as a
  unit. It is the boundary of a transaction, so a screen over three of them has three transactions, and
  says so.
- **[Presentation Model](https://martinfowler.com/eaaDev/PresentationModel.html)**: the state and the
  behaviour of a screen, apart from what draws it. `useAggregates` is that object for several
  aggregates; the widgets read it.
- **Provider and context**, the shape of React Hook Form's
  [`FormProvider`](https://react-hook-form.com/docs/formprovider): the form is made once, and any field
  under it finds it.

It is deliberately not a [Unit of Work](https://martinfowler.com/eaaCatalog/unitOfWork.html): a browser
cannot undo what a server stored. All or nothing is a rule of the business, and rules live in the
backend — see [All or nothing](#all-or-nothing).

## How the industry solves it, and the alternatives

| Approach                                           | How                                                   | Trade-off                                                                                                    |
| -------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| One model per form (Odoo)                          | The invoice's fields are `related` fields of the sale | One save for free; the sale's model grows with every screen, and the invoice is written past its own rules   |
| One form over a composite answer                   | An endpoint per screen returns and takes everything   | One request; each screen is an endpoint, and its write repeats the rules of three contexts                   |
| One hook per record, by hand                       | `useRecord` three times                               | Nothing to learn; the five things above, in every screen                                                     |
| Sincpro: each aggregate its own, governed together | `useAggregates({ sale: …, invoice: … })`              | Each one is read, validated and stored by its own operations; a screen says what was stored and what was not |

Three shapes of the hook itself were weighed:

| Shape                                                 | Why, or why not                                                                                       |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Readings made outside: `useAggregates(sale, invoice)` | The invoice's `useRecord` runs before anybody can hold it while the sale is being stored              |
| A builder: `aggregates().with("sale", …).with(…)`     | Order is explicit and typed; a chain is made again on every render, and reads unlike every other hook |
| **An object of declarations** (chosen)                | Names, types and order in one literal; each declaration reads the ones before it, already typed       |

## How Sincpro does it, and why

- **Each one is declared by its name.** Everything is inferred from its entity:
  `records.invoice.record?.total` is typed, and a field that does not exist does not compile.
- **Which one it is may be read off the ones before it.** `resource` as a function receives them; one
  still on its way is waited for, and two that hang off the same sale are asked for at once.
- **None is a state of its own.** `null`, `undefined` or an empty key is `absent`: never the form of a
  new record nobody asked for. A new one is said: `invoices.newRef()`.
- **What is being typed is never taken away.** Whatever the sale answers after it is stored, the invoice
  being typed into stays until it is saved or discarded. Only another sale opened starts them over.
- **One save, in the order they are written.** It stops at the first one refused. What was stored is
  stored: pressed again, only the rest travels. `outcome` says which ones, and the bar writes it.
- **A new one is stored after the ones it points at.** `foreignKeys` says what it takes from them; until
  then nobody is asked for that field, and a save that waits for it says so of the sale, not of a key.
- **The sections do not know where they are.** `RecordScreen.Aggregate` is the same block on a record's
  screen, here and in a page: each is about its record, never about the screen.
- **One place for the workflow.** The actions of every aggregate are in the dock, with one call to action,
  each saying whose it is, in the order their sections are written. With no dock around — a page of the application's —, each block draws its own.

```mermaid
sequenceDiagram
  actor Person
  participant Screen as useAggregates
  participant Sales as sales
  participant Billing as billing
  Person->>Screen: save()
  Screen->>Screen: a required field is empty? nothing travels
  Screen->>Sales: Edit(sale)
  Sales-->>Screen: stored, with its key
  Screen->>Billing: Edit(invoice, sale_id)
  Billing-->>Screen: refused: the tax number has letters
  Screen-->>Person: Saved: Sale 42. Not saved: Invoice 118. Tax number: digits only.
  Person->>Screen: corrects it, save()
  Screen->>Billing: Edit(invoice)
  Billing-->>Screen: stored
```

### Which screen is it?

| What a person does                                                | The screen                                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------- |
| Works on one record, and reads or fixes another beside it         | [`RecordScreen`](records.md) with `RecordScreen.Aggregate` |
| Follows several that move by turns, none the owner of the others  | `AggregatesScreen`                                         |
| Moves one process forward, and the server says which step follows | [`InteractionScreen`](interactions.md)                     |
| Reads what they add up to, among thousands                        | [A list](lists.md) over a read model of the backend        |

### All or nothing

When both or neither must be stored, it is ONE Command of the backend, in one transaction. The screen
does not change: `store` is what the same save calls.

```tsx
const aggregates = useAggregates(
  {
    sale: { entity: sales, resource: id },
    invoice: { entity: invoices, resource: ({ sale }) => sale.record?.invoice_id },
  },
  {
    store: ({ sale, invoice }) =>
      salesBoundedContext.execute(
        new CommandCorrectSale(sale.id, sale.edit.values, invoice.edit.values),
      ),
  },
);
```

Refused, it throws: nothing was stored, nothing typed is lost, and the bar says why.

### N of one

How many deliveries there are is data, not a declaration: a section lists them and draws one
`RecordScreen.Aggregate` for each. While it is on screen, each joins the save of the others.

```tsx
function DeliverySections() {
  const { id } = useAggregate(sales);
  const { rows } = useListing(deliveries, {
    criteria: { selection: { field: "sale_id", operator: "=", value: id } },
  });
  return rows.map((delivery) => (
    <RecordScreen.Aggregate key={delivery.id} entity={deliveries} id={delivery.id}>
      <RecordScreen.Fields names={["destination"]} />
    </RecordScreen.Aggregate>
  ));
}
```

A list that may be long is a list: `EntityList embedded`, with its pages.

## Executable example

The invoice is read off the sale. A section finds its own aggregate and says how it stands; nobody handed
it down, and nobody asked for an invoice before knowing which one:

```tsx runnable
import assert from "node:assert/strict";

import {
  entity,
  records,
  memoryTransport,
  operation,
  restOperations,
} from "@sincpro/client-framework";
import {
  AggregatesProvider,
  dirtyOfAggregates,
  GlobalContext,
  useAggregate,
  useAggregates,
} from "@sincpro/web-framework";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";

type Sale = { id: string; customer: string; invoice_id: string | null };
type Invoice = { id: string; tax_number: string };

const searchOf = <T,>(model: string) =>
  operation<{ criteria?: unknown }, { items: T[] }>({
    identity: `${model}.search`,
    role: "search",
    query: true,
    entities: [model],
    targets: {},
  });
const sales = records(entity<Sale>("sales:sale", { model: "Sale" }), {
  search: searchOf<Sale>("Sale"),
});
const invoices = records(entity<Invoice>("billing:invoice", { model: "Invoice" }), {
  search: searchOf<Invoice>("Invoice"),
});

// Written by whoever owns the invoice: it asks for its aggregate, and no screen hands it down.
function InvoiceSection() {
  const invoice = useAggregate(invoices);
  if (invoice.status === "absent") return <p>Not invoiced yet</p>;
  if (invoice.status !== "ready") return <p>Reading the invoice…</p>;
  return <p>Tax number {invoice.record.tax_number}</p>;
}

function SaleFollowUp({ id }: { id: string | null }) {
  const aggregates = useAggregates({
    sale: { entity: sales, resource: id },
    invoice: { entity: invoices, resource: ({ sale }) => sale.record?.invoice_id },
  });
  // One bar for all of them: nothing is typed, so there is nothing to save.
  assert.equal(dirtyOfAggregates(aggregates), undefined);
  return (
    <AggregatesProvider aggregates={aggregates}>
      <InvoiceSection />
    </AggregatesProvider>
  );
}

const operations = restOperations(memoryTransport({}));
const drawn = (screen: ReactNode) =>
  renderToString(<GlobalContext operations={operations}>{screen}</GlobalContext>);

// The sale is on its way, and which invoice it has is not known until it answers.
assert.equal(drawn(<SaleFollowUp id="S-42" />), "<p>Reading the invoice…</p>");
// There is none: it says so, and no form of a new one is drawn.
assert.equal(drawn(<SaleFollowUp id={null} />), "<p>Not invoiced yet</p>");

// Reading one that is written after it is a mistake of the declaration, said at once.
function Backwards() {
  useAggregates<{ invoice: Invoice; sale: Sale }>({
    invoice: { entity: invoices, resource: ({ sale }) => sale.record?.invoice_id },
    sale: { entity: sales, resource: "S-42" },
  });
  return null;
}
assert.throws(
  () => drawn(<Backwards />),
  /"invoice" reads "sale", which is not written before it/,
);
```

What takes a browser — one save for all, one refused and resumed, both created, the same section in three
screens, all or nothing — is story 131.

## Reference

### `useAggregates(declarations, options?)`

| Declaration   | What it is                                                                                                                                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entity`      | The aggregate's entity                                                                                                                                               |
| `resource`    | Its key, its reference (`entity.newRef()` creates one) or none (`null`); or a function of the aggregates written before it. Reading one written after it is an error |
| `foreignKeys` | What a new one takes from the ones before it when it is stored                                                                                                       |

| Option    | What it does                                                                                                                      |
| --------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `onSaved` | Everything was stored: each one with its key, the ones just created too. Never told of a sale that is no longer the one on screen |
| `store`   | Stores them all with one use case, in place of one save each                                                                      |

The names are the same on every render: one that may not be there is said by its `resource`, `null`.

| Answer                         | What it is                                                                                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `records`                      | Each one by its name: what `useRecord` answers, or `status: "absent"`                                                                                                          |
| `unsaved`, `changes`, `saving` | Of all of them                                                                                                                                                                 |
| `pending`                      | What a save stores now, in its order                                                                                                                                           |
| `missing`                      | The required fields left empty, by aggregate: while there are any, nothing travels                                                                                             |
| `save()`                       | Stores what is unsaved, and resolves with the `outcome`. Pressed twice, it is the same save                                                                                    |
| `outcome`                      | The last save: `isComplete`, the ones `saved`, the one `refused` — its reason in its own `edit` — and the `failure` of `store`. `null` once discarded or another one is opened |
| `discard()`, `reload()`        | Of all of them                                                                                                                                                                 |

### Around it

| Piece                                                                 | What it does                                                                                                                                                |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AggregatesProvider aggregates`                                       | Shares them. It draws nothing                                                                                                                               |
| `useAggregate(entity, name?)`                                         | One of them, from any section. Two of one entity are told apart by the name they were declared with                                                         |
| `useAggregatesContext()`                                              | What governs them: for a save button of the application's                                                                                                   |
| `useJoinedAggregate(reading)`                                         | A record a block reads by itself enters the save while the block is on screen. `RecordScreen.Aggregate` does it                                             |
| `useScreenRecord(entity)`                                             | Inside a `RecordScreen.Aggregate`, its record: always read                                                                                                  |
| `dirtyOfAggregates(aggregates)`                                       | «Save / Discard» for web-ui's `<Record dirty>` or a bar of the application's: which ones it stores, and what it waits for                                   |
| `refusalOfAggregates(aggregates)`                                     | What the last save left undone, in a sentence                                                                                                               |
| `AggregatesScreen aggregates title subtitle tag moment actions links` | The screen: without children, one block per aggregate; with them, what the paper holds. Its parts are the ones of `RecordScreen` that need no single record |

`AggregatesScreen.Actions` belongs to an aggregate, inside its `AggregatesScreen.Aggregate`. What is
about several of them — one Command over all — is the screen's `actions`.

In a view of the workspace the screen names its tab and asks before leaving with something unsaved.
Outside one it is the same screen, with no crumbs.

## What it does not do

- **It does not undo.** One stored before another was refused stays stored, and the screen says so. All
  or nothing is `store`, over one Command of the backend.
- **It does not create N new children.** One new record is declared; a list of new lines is the lines of
  its parent ([records](records.md)), stored with it.
- **It does not read on the server.** `useRecord` takes a server's reading (`initial`); the set does not
  yet, and reads in the browser.
- **It does not keep a draft of the set.** Each record that keeps drafts keeps its own.
- **A folded section does not unfold by itself** when what it holds is refused: the bar names it.
