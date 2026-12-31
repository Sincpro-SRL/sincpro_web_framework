# Values and records: how anything reads on screen

Everything a screen shows about a value or a record is read from the model the server publishes,
the same way everywhere. `textOf(meta, field, value, locale)` is the text a value reads as — a
choice's label, a date, an exact amount, money in its currency, a file's name. `summaryOf(meta,
record)` is what a record is at any size — its name, description, state, type, picture, who made
and changed it — and `cardOf`, `relationOf` and `presented` draw it as a card, a relation, a row,
an option or a tile.

## The problem: a cell, a card and a link that disagree

An invoice's state is `paid`. The table writes «paid», the record's header «Pagada», the card
«PAID» and the customer's link shows the invoice's id instead of its number. The amount `1150.50`
is «1150.5» in one place and «1.150,50» in another; a date is in the server's timezone in the
list and the browser's in the form. Each screen formatted its own values, and each one was
right for the screen that wrote it.

## The engineering concept

- **Metadata-driven presentation**: the view reads what a field _is_ (its type, choices, labels,
  widget) from a published model, as Odoo renders fields from `fields_get` and admin frameworks
  render from a schema.
- **Internationalization** with the platform's
  [`Intl`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl):
  numbers, money and dates written in the region's conventions, words in the language's.
- **Presentation Model** ([Fowler](https://martinfowler.com/eaaDev/PresentationModel.html)): a
  record's summary is the state the view draws, computed once from the record and its model.

## How the industry solves it, and the alternatives

| Approach                                       | How                                                  | Trade-off                                                                     |
| ---------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------------------- |
| Format in each component                       | `toLocaleString`, a map of labels per screen         | Quick; every screen disagrees with the next                                   |
| Server-side views (Odoo XML)                   | The server says how a field is drawn                 | Consistent; layout and colour leave the client's hands                        |
| A formatting library (date-fns, Intl wrappers) | Shared helpers                                       | Consistent format; labels, choices and money still per screen                 |
| Sincpro `textOf` / `summaryOf`                 | One reading of each value and record, from the model | A cell, a card and a link cannot disagree; the screen keeps layout and colour |

## How Sincpro does it, and why

- **The server describes, the screen decides.** The model says what a field is — its label in each
  language, its choices, its type and widget. Where it goes, how prominent it is and what colour
  a state is are the screen's, said once with `presented(entity, { tones, row, card, option, tile })`.
- **One reading.** Cells, facts, chips, cards, options and the crumb all call `textOf` and
  `summaryOf`, so a value reads the same everywhere. A decimal stays exact: the digits the server
  sent are written, never a float.
- **Conventions, named when they differ.** A record's parts follow English names (`state`,
  `type`, `description`, `image`, `created_at`…). A model whose state is `estado` says so with
  `summary: { state: "estado" }`; guessing is never safe, so a field not named plays no part.
- **What a record does not have is not drawn**: no picture, no image; no state, no tag.

```mermaid
flowchart LR
  meta["Meta<br/>(the contract, or defineMeta)"] --> text["textOf<br/>«Pagada» · 12/03/2026 · 1150,50"]
  meta --> summary["summaryOf<br/>name · description · state · type<br/>image · created · updated"]
  record["a record"] --> text
  record --> summary
  declared["entity(…, { summary })"] -.->|"its own field names"| summary
  text --> cells["columns · facts · chips"]
  summary --> card["cardOf → RecordCard"]
  summary --> relation["relationOf → RelationValue"]
```

## Executable example

An invoice model declared by hand; its state, date and exact total read in Spanish, and its
summary names it by its number:

```tsx runnable
import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import { summaryOf, textOf } from "@sincpro/client-framework/records";

const invoiceMeta = defineMeta({
  aggregate: "Invoice",
  identity: "number",
  display: "number",
  fields: {
    number: field.text({ label: { default: "Number", es: "Número" }, readonly: true }),
    state: field.choice(["draft", "paid"], {
      label: "State",
      labels: {
        draft: { default: "Draft", es: "Borrador" },
        paid: { default: "Paid", es: "Pagada" },
      },
    }),
    total: field.number({ label: "Total", exact: true }),
    due: field.date({ label: "Due" }),
  },
});

const invoice = { number: "F-1", state: "paid", total: "1150.50", due: "2026-03-12" };

assert.equal(textOf(invoiceMeta, "state", invoice.state, "es"), "Pagada");
assert.equal(textOf(invoiceMeta, "state", invoice.state, "en"), "Paid");
assert.equal(textOf(invoiceMeta, "due", invoice.due, "es"), "12/03/2026");
assert.equal(textOf(invoiceMeta, "total", invoice.total, "es"), "1150,50");
assert.equal(
  textOf(invoiceMeta, "state", null, "es"),
  null,
  "nothing to read: the caller draws empty",
);

const summary = summaryOf(invoiceMeta, invoice, { locale: "es" });
assert.equal(summary.name, "F-1");
assert.equal(summary.state, "Pagada");
assert.equal(summary.image, null, "no picture: none is drawn");
```

## Reference

### Naming a record's parts: `summary`

`summary` is how an application says which of its fields plays each part of a record — its
state, its type, its description, its picture, who made it. The convention only knows English
names (`state`/`status`, `type`/`kind`/`category`, `description`/`summary`, `image`…): a model
whose state is `estado` names it, or its header shows no state and its rows no tag. Guessing is
not safe — an entity may hold two choices — so a field not named this way plays no part.

```ts
// quipu's payment: Spanish field names, said once.
export const payments = {
  ...generated.pagos,
  summary: { state: "estado", description: "descripcion" },
};
```

### How a record looks: `presented`

**How a record looks** is the client's, declared once with the entity (`presented`): its row,
card and option, the columns of a table of it, the colour of each value of a choice and of each
kind of fact in its history. Cells, rows, cards, the record's tag and its activity use them:

```ts
export const payments = presented(generated.payments, {
  tones: { estado: { EN_REVISION: "warn", VALIDADO: "good", RECHAZADO: "bad" } },
  facts: { pago_aprobado: "good", pago_rechazado: "bad" }, // by a fact's `name`, or its last part
  columns: ["periodo", "monto", "estado"],
});
```

How a record of an entity LOOKS — as a choice, a row, a card, a tile — is said once, around the
entity, and every place that draws one uses it (`EntityPicker`, `EntityTags`, ⌘K, `EntityList`'s
rows, board and tiles). Each size answers web-ui's props for it, over the default; give only what changes:

```tsx
export const customers = presented(
  // Generated: `generated.customers`. By hand: its search, as in «Lists of records».
  entity<Customer>("sales:customer", { model: "Customer", search: searchCustomers }),
  {
    option: (c) => ({ meta: `NIT ${c.tax_id}`, aside: <Balance value={c.balance} /> }),
    row: (c) => (c.blocked ? { tags: <Tag tone="bad">Blocked</Tag> } : {}),
    card: (c) => ({ subtitle: c.city }),
    tile: (c) => ({ media: { src: c.logo_url }, figure: <Balance value={c.balance} /> }),
  },
);
```

A picker says the key, and the record behind it when it is in hand — chosen in the field or in the
workspace's list alike —, so a screen that keeps a name beside the key asks nothing again:

```tsx
<EntityPicker entity={customers} value={id} onChange={(id, chosen) => set({ id, name: chosen?.name ?? id })} />
<EntityTags
  entity={people}
  value={guests.map((guest) => guest.id)}
  onChange={(keys, chosen) =>
    setGuests(keys.map((id) => ({ id, name: chosen.get(id)?.name ?? id })))
  }
/>
```

Who is not there is created from the field: [Creating who is not there](workspace.md#create-from-a-field).

`EntityTags` gives the records by their key, not as a second list: one saved long ago may still be on
its way, and a list without it would put every name after it on the wrong key. Story 128.

Any record, at any size, from its summary:

```tsx
const summarize = useSummaryOf(customers);
<RecordCard
  {...cardOf(summarize(row))}
  onOpen={() => openIn(api, customers.ref(row.id), "page")}
/>;
```

### A field's name, and a record's key

One language names a field everywhere — a column, a fact, a form's field, a step, a state read by
hand —, and every function that takes a name takes all of it:

| Written          | Is                                                                     |
| ---------------- | ---------------------------------------------------------------------- |
| `due_date`       | a field of the record                                                  |
| `receipt.number` | a part of a value the record embeds, at any depth                      |
| `customer`       | a relation to one, and its key `customer_id`: **one field, two names** |

The model asks for `customer_id`, the screen draws `customer`, the server refuses either: it is the
same field. What is said of one name — required, read only, refused, missing — holds for the other
(`fieldAliasesOf`), and a key the model gives no word reads as its relation («Customer»).

| Ask                                              | Answers                                                          |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| `fieldLabelOf(meta, name, locale)`               | the word a screen shows for it                                   |
| `placeLabelOf(meta, place, values, locale)`      | the same from where it is: «Receipt · Number», «Lines 3 · Price» |
| `isEmptyField(meta, name, values)`               | whether it says nothing, by what it is: a money by its amount    |
| `isPlaceOf(meta, name, place)`                   | whether what the server points at is that field, or inside it    |
| `recordKeyOf(meta, record)` / `keyFieldOf(meta)` | what a record is asked for by, and the field that holds it       |
| `recordNameOf(meta, record, locale)`             | what a person calls it                                           |
| `keyTextOf(value)`                               | the text that tells a value from another: `""` for none          |

### A model by hand: `defineMeta`

A bounded context with no sincpro_framework behind it declares its model by hand and is drawn the same
way:

```ts
const tickets = defineMeta({
  aggregate: "Ticket",
  identity: "id",
  display: "title",
  search: ["title"],
  fields: {
    id: field.text({ readonly: true }),
    title: field.text({ label: { es: "Título" }, required: true }),
    stage: field.choice(["new", "done"], { labels: { new: { es: "Nuevo" } } }),
  },
});
```

## What it does not do

- It does not decide layout or colour from the server: `presented` and the screen's own code do.
- It does not guess a record's parts from field names other than the conventional ones: an
  entity names them in `summary`.
