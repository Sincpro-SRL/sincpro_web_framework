# What has a name: its list, its pickers and its screen

An **entity** is a name for many data and for one: `defineEntity({ name: "Due", collection, record })`. What has a
name can be found, linked, told that it changed — and drawn with nothing written: `EntityList`, `EntityPicker`,
`EntityTags`, `RecordScreen`. Each of them is a piece of the level below, told what the entity knows of itself.
Data with no name have the same lists and the same forms: [many data](collections.md), [one](records.md).

## The problem: everything needs an entity, or nothing has one

Where every list, form and picker asks for an entity, three rows written by hand need a key, a model and somebody
who pretends to be a server. Where none does, the payment that points at a due does not know how to show its name,
⌘K finds nothing, and each screen writes again which window opens what.

## The engineering concept

- **[Registry](https://martinfowler.com/eaaCatalog/registry.html)**: one well-known place where what has a name is
  found by it.
- **[Decorator](https://refactoring.guru/design-patterns/decorator), by properties**: a piece that adds what it
  knows to another one, without hiding it: everything it says may be said by whoever uses it.

## How the industry solves it, and the alternatives

| Approach                                       | How                                                     | Trade-off                                                                   |
| ---------------------------------------------- | ------------------------------------------------------- | --------------------------------------------------------------------------- |
| Everything is a model (Odoo, low-code)         | A list and a form are views of a registered model       | Complete; what is not a model has no list                                   |
| A resource with a provider (React Admin)       | `<Resource name="dues">`, and one provider for them all | Little to write; a name is a text, and each list goes through the same door |
| Nothing has a name                             | Components and properties                               | Nothing to learn; links, pickers and search are written in each screen      |
| Sincpro: a name over a collection and a record | `defineEntity`, and pieces that read it                 | One more idea, only when something has to be found by its name              |

## How Sincpro does it, and why

- **An entity adds no way of reading nor of writing.** `dueEntity.collection` and `dueEntity.record` are the ones
  that were defined, with a name: `useCollection(dueEntity.collection)` is any collection.
- **What the entity says is a property of the piece below.** `EntityList` hands `CollectionList` what it already
  takes, and a screen that wants one of them its way writes that one:

  | The entity knows                                     | `CollectionList` is told         |
  | ---------------------------------------------------- | -------------------------------- |
  | who reads, stores and commands one (`record`)        | `record`                         |
  | how one looks (`presented`)                          | `look`                           |
  | its named list: title, columns, filters, faces       | `title`, `columns`, `filters`…   |
  | where a record opens (`ref`), and the trail it walks | `onOpen`, `onOpenIn`, `nameCell` |
  | where its list opens, cut to some (`listRef`)        | `onOpenGroup`                    |
  | where a new one opens (`newRef`)                     | `onCreate`                       |
  | that it was opened to choose (`chooserRef`)          | `onChoose`, `onChooseMany`       |

- **A field that points at it draws its name.** A relation says a name (`"Customer"`); what the application
  declared (`GlobalContext entities`, or the entities of its modules) says who that is. A field that points at
  something with no name is told on the spot: `<RecordField name="customer_id" from={customers} />`.
- **What is missing is not offered.** An entity nobody searches has no list, one nobody stores is only read, and
  one nobody creates has no «New».
- **With a backend of sincpro_framework it is written by the generator**, from its contract: the application only
  says how it looks.

```mermaid
flowchart LR
  C["defineCollection"] --> E["defineEntity"]
  R["defineRecord"] --> E
  E --> EL["EntityList"] -- "the same properties" --> CL["CollectionList"]
  E --> EP["EntityPicker"] -- "from, look, record" --> RP["RecordPicker"]
  E --> RS["RecordScreen"] --> RF["RecordField"]
```

## Executable example

An installment with its two sides, a named list of it, and a receipt that only opens one:

```tsx runnable
import assert from "node:assert/strict";

import {
  defineEntity,
  defineList,
  defineMeta,
  defineRecord,
  field,
  type RecordOf,
} from "@sincpro/client-framework";
import { EntityList, presented, useCollection } from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

const installmentMeta = defineMeta({
  identity: "id",
  display: "concept",
  search: ["concept"],
  fields: {
    id: field.text({ readonly: true }),
    concept: field.text({ label: "Concept", required: true }),
    state: field.choice(["open", "paid"], { label: "State" }),
  },
});
type Installment = RecordOf<typeof installmentMeta>;
const stored: readonly Installment[] = [
  { id: "0", concept: "January", state: "paid" },
  { id: "1", concept: "February", state: "open" },
];

// One, used alone: the receipt reads it, and asks for no list and no name
const installment = defineRecord({
  meta: installmentMeta,
  get: (id) => stored.find((one) => one.id === id),
});

export const installmentEntity = presented(
  defineEntity({
    name: "Installment",
    boundedContext: "payments",
    meta: installmentMeta,
    collection: { rows: stored },
    record: installment,
  }),
  { tones: { state: { open: "warn", paid: "good" } } },
);
export const openInstallments = defineList(installmentEntity, {
  id: "open",
  title: "Open installments",
  criteria: ["state", "=", "open"],
});

assert.equal(installmentEntity.key, "payments:installment");
assert.deepEqual(installmentEntity.ref("0"), {
  domain: "payments",
  kind: "installment",
  id: "0",
});
assert.equal(installmentEntity.record.get, installment.get, "the one that was defined");

/** The list opens its own collection, or is handed the one the screen holds. */
const Installments = () => <EntityList entity={installmentEntity} columns={["concept"]} />;
function OpenOnes() {
  const collection = useCollection(openInstallments, { pageSize: 10 });
  return <EntityList entity={openInstallments} collection={collection} />;
}
assert.match(renderToString(<Installments />), /January.*February/s);
const open = renderToString(<OpenOnes />);
assert.match(open, /Open installments.*February/s);
assert.ok(!open.includes("January"));
```

Stories 143 and 144 open them in a workspace.

## Reference

### Its pieces

| Piece                                 | What it draws                                                          | The one below, with no name                   |
| ------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------- |
| `EntityList entity`                   | its list; in a workspace, a row opens its record                       | [`CollectionList collection`](collections.md) |
| `EntityPicker entity`, `EntityTags`   | one, or several, chosen among them                                     | `RecordPicker from`, `RecordTags from`        |
| `RecordScreen entity`, `EntityRecord` | the screen of one: its heading, its bar, its stages, its history       | [`RecordForm record`](records.md)             |
| `ListScreen entity`                   | its list, as a view that reads its workspace by itself                 | `CollectionList collection`                   |
| `RelatedRecord entity`                | one of another record, read by its summary and opened where it belongs | `RecordCard`, of web-ui                       |
| `defineAction(entity, …)`             | an action on its records, offered on its rows, its screen and in ⌘K    | `<Action command={…} />`                      |

`EntityList` takes everything `CollectionList` does, and has the same parts (`EntityList.Table`,
`EntityList.RowActions`…). What it says by itself — who stores one, where a row opens, what «New» starts, what a
choice answers — is the screen's when the screen says it: `onCreate`, `nameCell`, `onChoose`, `record`… It opens its
own collection, asked with `criteria`, `order`, `pageSize`, `params`, `paging` and `tree`; with `collection` it draws
the one the screen holds, for another piece of it to read too.

### Records of your own

When no service has them — a table of the device, another company's API, rows already in hand —, each thing says
who answers it:

```tsx
const paidAtTheBank = defineEntity({
  name: "Payment",
  boundedContext: "bank",
  meta: paymentMeta,
  collection: {
    // Another company's API: its words and its cents stop here.
    search: async () => (await bank.movements()).map(paymentOf),
  },
  record: {
    get: async (id) => paymentOf(await bank.movement(id)),
    commands: {
      dispute: ({ id }, { reason }: { reason: string }, call) =>
        bankBoundedContext.execute(new CommandDispute(id, reason), call),
    },
  },
});
```

The list, the record, the search bar, the picker and the actions are the same ones. What is not written is not
offered: with no `save` the record is only read, with no `create` there is no «New», and an entity whose records
nobody can search is a view of its records alone, out of «Go to» and of ⌘K. Story 143.

### Destructive actions

What a deletion would do is asked first. An operation of the server answers it when it declares `dryRunnable`; the
generated client reads this from the contract. For handwritten operations, declare it only when the handler honors
`dry_run` without writing. A use case of the application says it itself (`rehearsal`). A failed preview leaves the
command unsent.

## What it does not do

- It reads and stores nothing by itself: that is its collection's and its record's.
- It is not required: a list, a form, a picker and a view are made without one.
