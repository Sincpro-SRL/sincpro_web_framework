# Several aggregates in one screen

A sale, its invoice and its deliveries are three records of three owners, and a person follows them as
one thing. What governs them — which one is read off another, what is unsaved in any, one save for
all — is client-framework's `useAggregates`, the same in a browser and on a phone:
[Several records, one save](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/aggregates.md).
Here is what draws them: `AggregatesScreen`, the screen already made, and the block of one record that
any screen takes. The invoice's section is written once, and drawn on the invoice's record, on the
sale's follow-up and on a page of the portal.

## The problem

A record screen is about ONE record: its title, its bar and its actions are that record's. Whatever
else is drawn on it is a guest. That is right for an invoice that shows its customer. It is not right
for the screen that follows a sale, where the sale, the invoice and the deliveries move by turns and
none is the owner of the others.

Drawn by hand, each of those screens settles the same things again: the invoice's section is written
once more and drifts from the invoice's own screen; the actions of three records compete for one bar,
and nobody can tell whose «Cancel» it is; there are two «Save», or one that does not say what it
stores; and the tab has no name, because no record gives it one.

## The engineering concept

- **[Composite](https://refactoring.guru/design-patterns/composite)**: one piece and a group of them are
  treated the same. The block of a record is drawn alone or among others, and does not know which.
- **[Presentation Model](https://martinfowler.com/eaaDev/PresentationModel.html)**: the state and the
  behaviour of a screen are apart from what draws it. `useAggregates` is that object; the widgets here
  read it.

## How the industry solves it, and the alternatives

| Approach                                                        | How                                             | Trade-off                                                                                                 |
| --------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| A screen per record, joined by links (Odoo's smart buttons)     | The invoice opens from a button of the sale     | Nothing to write; following one sale is going back and forth, and each is stored on its own               |
| A screen written for the three                                  | Its sections are its own                        | It fits the case; the invoice is drawn again, and is not the one its own screen draws                     |
| Sincpro: a section per record, and a screen that takes them all | `RecordScreen.Aggregate`, in any of the screens | Written once; the section may not assume which screen is around it, and asks for its record by what it is |

## How Sincpro does it, and why

- **The sections do not know where they are.** `RecordScreen.Aggregate` is the same block on a record's
  screen, here and in a page: each is about its record, never about the screen.
- **One place for the workflow.** The actions of every aggregate are in the dock, with one call to action,
  each saying whose it is, in the order their sections are written. With no dock around — a page of the
  application's —, each block draws its own.
- **One bar for the save.** It says which ones it stores when they are more than one, what it waits for
  and whose it is, and, when one is refused, which were stored before it and why that one was not.
- **The screen is told its name.** None of its records is its owner, so `title` is the screen's to say. In
  a view of the workspace it names the tab, and leaving with something unsaved in any of them asks.

### Which screen is it?

| What a person does                                                | The screen                                                 |
| ----------------------------------------------------------------- | ---------------------------------------------------------- |
| Works on one record, and reads or fixes another beside it         | [`RecordScreen`](records.md) with `RecordScreen.Aggregate` |
| Follows several that move by turns, none the owner of the others  | `AggregatesScreen`                                         |
| Moves one process forward, and the server says which step follows | [`InteractionScreen`](interactions.md)                     |
| Reads what they add up to, among thousands                        | [A list](collections.md) over a read model of the backend  |

### The screen

```tsx
function SaleFollowUp({ id }: { id: string }) {
  const aggregates = useAggregates({
    sale: { record: saleEntity.record, opened: id },
    invoice: {
      record: invoiceEntity.record,
      opened: ({ sale }) => sale.record?.invoice_id,
    },
  });
  const { sale } = aggregates.records;
  return (
    <AggregatesScreen aggregates={aggregates} title={sale.record?.number}>
      <AggregatesScreen.Aggregate entity={saleEntity} />
      <AggregatesScreen.Aggregate entity={invoiceEntity} absent="Not invoiced yet" />
      <DeliverySections />
    </AggregatesScreen>
  );
}
```

### N of one

How many deliveries there are is data, not a declaration: a section lists them and draws one
`RecordScreen.Aggregate` for each. While it is on screen, each joins the save of the others.

```tsx
function DeliverySections() {
  const { id } = useAggregate(saleEntity.record);
  const { rows } = useCollection(deliveryEntity.collection, {
    criteria: ["sale_id", "=", id],
  });
  return rows.map((delivery) => (
    <RecordScreen.Aggregate key={delivery.id} entity={deliveryEntity} id={delivery.id}>
      <RecordScreen.Fields names={["destination"]} />
    </RecordScreen.Aggregate>
  ));
}
```

A list that may be long is a list: `CollectionList embedded`, with its pages.

## Executable example

A page of the application's own, with its bar: the invoice's section finds its aggregate, and the bar is
there only while something is unsaved.

```tsx runnable
import assert from "node:assert/strict";

import { defineRecord } from "@sincpro/client-framework";
import {
  AggregatesProvider,
  dirtyOfAggregates,
  useAggregate,
  useAggregates,
} from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

type Sale = { id: string; customer: string; invoice_id: string | null };
type Invoice = { id: string; tax_number: string };

const SALES: Sale[] = [{ id: "S-42", customer: "Globex", invoice_id: "F-118" }];
const INVOICES: Invoice[] = [{ id: "F-118", tax_number: "1023456" }];

// Two bounded contexts, each with its own: who answers for one sale, and for one invoice
const sale = defineRecord<Sale>({ get: async (id) => SALES.find((one) => one.id === id) });
const invoice = defineRecord<Invoice>({
  get: async (id) => INVOICES.find((one) => one.id === id),
});

// Written by whoever owns the invoice: it asks for its aggregate, and no screen hands it down.
function InvoiceSection() {
  const { status, record } = useAggregate(invoice);
  if (status === "absent") return <p>Not invoiced yet</p>;
  return (
    <p>{record === null ? "Reading the invoice…" : `Tax number ${record.tax_number}`}</p>
  );
}

function SaleFollowUp({ id }: { id: string | null }) {
  const aggregates = useAggregates({
    sale: { record: sale, opened: id },
    invoice: { record: invoice, opened: ({ sale }) => sale.record?.invoice_id },
  });
  // One bar for all of them: nothing is typed, so there is nothing to save.
  assert.equal(dirtyOfAggregates(aggregates), undefined);
  return (
    <AggregatesProvider aggregates={aggregates}>
      <InvoiceSection />
    </AggregatesProvider>
  );
}

// The sale is on its way, and which invoice it has is not known until it answers.
assert.equal(renderToString(<SaleFollowUp id="S-42" />), "<p>Reading the invoice…</p>");
// There is none: it says so, and no form of a new one is drawn.
assert.equal(renderToString(<SaleFollowUp id={null} />), "<p>Not invoiced yet</p>");
```

What takes a browser — one save for all, one refused and resumed, both created, the same section in three
screens, all or nothing — is story 131.

## Reference

| Piece                                                                 | What it does                                                                                                                                                |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AggregatesScreen aggregates title subtitle tag moment actions links` | The screen: without children, one block per aggregate; with them, what the paper holds. Its parts are the ones of `RecordScreen` that need no single record |
| `RecordScreen.Aggregate entity id name`                               | The block of one record, in any screen: its heading, its fields and its actions. Among the aggregates of a screen it needs no `id`                          |
| `useScreenRecord(entity)`                                             | Inside that block, its record: always read                                                                                                                  |
| `dirtyOfAggregates(aggregates)`                                       | «Save / Discard» for web-ui's `<Record dirty>` or a bar of the application's: which ones it stores, and what it waits for                                   |

`useAggregates`, `AggregatesProvider`, `useAggregate`, `useJoinedAggregate` and the sentence of what a save
left undone, `refusalOfAggregates`, are client-framework's, and are imported from here too. Their
reference is in
[its page](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/aggregates.md#reference).

`AggregatesScreen.Actions` belongs to an aggregate, inside its `AggregatesScreen.Aggregate`. What is
about several of them — one Command over all — is the screen's `actions`.

In a view of the workspace the screen names its tab and asks before leaving with something unsaved.
Outside one it is the same screen, with no crumbs.

## What it does not do

- **A folded section does not unfold by itself** when what it holds is refused: the bar names it.
- **It does not undo what was stored**, and it reads in the browser, not on the server: see what
  [client-framework's page](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/aggregates.md#what-it-does-not-do)
  says of it.
