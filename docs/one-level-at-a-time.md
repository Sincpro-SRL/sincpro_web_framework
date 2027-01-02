# One level at a time, from zero

From a button to a product, in seven steps. Each one is useful by itself: stop at the one that solves your
screen. What each level is, and what to touch to change something, is in [the levels](levels.md); this page
is what you write in each, what you get for it, and when to go down.

## The problem

Somebody new opens the documentation of a framework that draws whole screens, and the first example is the
whole screen. Their button does not look like it, so they write everything by hand — or they use it, and the
first time it does not fit they do not know which part to take out.

## The engineering concept

**Progressive disclosure of complexity**: the first step asks for what you already know — a React component —
and each one after adds one idea. It works only if the piece of one step is used, unchanged, in the next:
what you learnt is not thrown away when you go up, and is there when you come down.

## How the industry solves it, and the alternatives

| Approach                      | How                                        | Trade-off                                              |
| ----------------------------- | ------------------------------------------ | ------------------------------------------------------ |
| One big example               | The whole application, cloned              | It runs in a minute; nobody knows which line does what |
| A reference of every piece    | A page per component                       | Complete; it does not say which one comes first        |
| Sincpro: one piece that grows | The same order, at each level, with a test | Seven short steps; the whole is seen only at the end   |

## How Sincpro does it, and why

- **The order is from below**, because each level is the one before it, put together. In your own work it is
  the other way: start at the highest that solves the screen, and go down in the part that asks for it.
- **Each level has its door**, so a step imports only what it speaks of.
- **Each step is proved without the next**: what needs no browser is not tested in one.

## Executable example

### Level 1 · a component

Properties in, a drawing out. React as always: nothing of ours but the look.

```tsx runnable
import assert from "node:assert/strict";

import { Block, Button } from "@sincpro/web-ui";
import { renderToString } from "react-dom/server";

function OrderSummary({
  number,
  isPaid,
  isPaying = false,
  onPay,
}: {
  number: string;
  isPaid: boolean;
  isPaying?: boolean;
  onPay: () => void;
}) {
  return (
    <Block title={`Order ${number}`}>
      {isPaid ? "Paid" : "To be paid"}
      <Button disabled={isPaid || isPaying} onClick={onPay}>
        Pay
      </Button>
    </Block>
  );
}
const nothing = () => undefined;
assert.match(
  renderToString(<OrderSummary number="O-7" isPaid={false} onPay={nothing} />),
  /Order O-7.*To be paid/s,
);
```

**You get** the look, the keyboard and the accessibility. **Go up** when the button has to do something.

### Level 2 · a use case

What the button does is not in the button: it is a Command of the area, executed by its bounded context, and it
runs the same from a screen, a job or a test.

```tsx runnable
import { BoundedContext, Command, servicesWith } from "@sincpro/client-framework";
import { useServiceCommand } from "@sincpro/client-framework/react";

type Receipt = { receipt: string };
class CommandPayOrder extends Command<Receipt> {
  constructor(readonly number: string) {
    super();
  }
}
type Cash = { isOpen: boolean };
const { Feature } = servicesWith<{ cash: Cash }>();
class CashIsClosed extends Error {
  static readonly failureKind = "domain";
}
class PayOrder extends Feature<CommandPayOrder, Receipt> {
  async execute({ number }: CommandPayOrder) {
    if (!this.cash.isOpen) throw new CashIsClosed("Open the cash register first");
    return { receipt: `R-${number}` };
  }
}
const cash: Cash = { isOpen: false };
const sales = new BoundedContext<{ cash: Cash }>("sales").addDependency("cash", cash);
sales.feature(CommandPayOrder, PayOrder);

// The rule is the area's, whoever asks — and it is proved with no screen
await assert.rejects(sales.execute(new CommandPayOrder("O-7")), CashIsClosed);
cash.isOpen = true;
assert.deepEqual(await sales.execute(new CommandPayOrder("O-7")), { receipt: "R-O-7" });

function PayOrderButton({ number }: { number: string }) {
  const pay = useServiceCommand(sales, CommandPayOrder);
  return (
    <OrderSummary
      number={number}
      isPaid={pay.answer !== undefined}
      isPaying={pay.isRunning}
      onPay={() => void pay.run(new CommandPayOrder(number))}
    />
  );
}
assert.match(renderToString(<PayOrderButton number="O-7" />), /To be paid/);
```

**You get** its trace, its error in words, one payment for two presses. The component of level 1 did not change.
**Go up** when the screen shows data: many of them, or one that is edited.

### Level 3 · many data, or one

**Many** data are a collection, and **one** is a record. They are two things, each with its own gestures: many
have pages, a search, an order, groups; one has what was typed, what is missing and how it is stored. Neither asks
where its data come from: these are objects written in the file.

```tsx runnable
import { useCollection, useRecord } from "@sincpro/client-framework/react";

const ORDERS = [
  { id: "o-7", number: "O-7", note: "", state: "open" },
  { id: "o-8", number: "O-8", note: "Deliver on Monday", state: "paid" },
];

function PendingOrders() {
  const orders = useCollection(ORDERS, { order: "-number", pageSize: 20 });
  return (
    <ul>
      {orders.rows.map((order) => (
        <li key={order.id}>{order.number}</li>
      ))}
    </ul>
  );
}
assert.match(renderToString(<PendingOrders />), /O-8.*O-7/s);

function OrderInHand({ onSave }: { onSave: (note: string) => void }) {
  const order = useRecord(ORDERS[0]!, { save: ({ form }) => onSave(form.note ?? "") });
  return (
    <>
      <PayOrderButton number={order.edit.values.number ?? ""} />
      <Button disabled={!order.edit.dirty} onClick={() => void order.edit.save()}>
        Save
      </Button>
    </>
  );
}
assert.match(renderToString(<OrderInHand onSave={nothing} />), /Order O-7/);
```

**You get** the state of a list and of a form, with nothing declared. What you draw with it is yours. **Go up**
when a list should look like a list, and a form like a form.

### Level 4 · data components

The same collection and the same record, drawn. A **structure** says what each field is called and holds; the
type is read off it. Who answers is whoever you say: here, two use cases of the area.

```tsx runnable
import {
  defineCollection,
  defineMeta,
  defineRecord,
  field,
  Query,
  type RecordOf,
} from "@sincpro/client-framework";
import { type Collection, CollectionList, RecordForm } from "@sincpro/web-framework/records";

const orderMeta = defineMeta({
  identity: "id",
  display: "number",
  name: "Orders",
  search: ["number", "note"],
  fields: {
    id: field.text({ readonly: true }),
    number: field.text({ label: "Number", readonly: true }),
    note: field.text({ label: "Note" }),
    state: field.choice(["open", "paid"], { label: "State", readonly: true }),
  },
});
type Order = RecordOf<typeof orderMeta>;
const stored = new Map<string, Order>([
  ["o-7", { id: "o-7", number: "O-7", note: "", state: "open" }],
]);

class QueryOrders extends Query<readonly Order[]> {}
class CommandWriteNote extends Command<Order> {
  constructor(
    readonly id: string,
    readonly note: string,
  ) {
    super();
  }
}
sales.feature(
  QueryOrders,
  class ReadOrders extends Feature<QueryOrders, readonly Order[]> {
    async execute() {
      return [...stored.values()];
    }
  },
);
sales.feature(
  CommandWriteNote,
  class WriteNote extends Feature<CommandWriteNote, Order> {
    async execute({ id, note }: CommandWriteNote) {
      const order = { ...stored.get(id)!, note };
      stored.set(id, order);
      return order;
    }
  },
);

// Many, and who answers for them. Every row it answers is searched, ordered and paged here
const orders = defineCollection({
  meta: orderMeta,
  name: "Order",
  search: (_asked, call) => sales.execute(new QueryOrders(), call),
});
// One, and who answers for it
const order = defineRecord({
  meta: orderMeta,
  name: "Order",
  get: (id) => stored.get(id),
  save: ({ id, values }, call) =>
    sales.execute(new CommandWriteNote(id, values.note ?? ""), call),
});

/** A piece of the application: it is handed a collection, and does not know who has it. */
function OrdersOf({ collection }: { collection: Collection<Order> }) {
  return <CollectionList collection={collection} columns={["number", "state"]} />;
}
const OrdersOnScreen = () => (
  <OrdersOf collection={useCollection(orders, { pageSize: 20 })} />
);
const OrderForm = ({ id }: { id: string }) => <RecordForm record={useRecord(order, id)} />;

// Nobody answered yet: each one says that it is on its way
assert.match(renderToString(<OrdersOnScreen />), /Orders.*Loading/s);
assert.match(renderToString(<OrderForm id="o-7" />), /Loading the record/);
```

**You get** the search bar, the filters, the groups, the pages and the faces of a list; the draft, what is missing
and the conflict with somebody else's write in a form; and a control for each field. Both call the sale an «Order»:
storing one reads the list again. **Go up** when it has to be found, linked and opened from anywhere.

**Drawn your way.** Under every drawing there is the record or the collection of level 3, so a drawing is replaced
and nothing of them is lost: what is missing, what was refused, the draft, the pages, the search.

|             | One                                           | Many                                               |
| ----------- | --------------------------------------------- | -------------------------------------------------- |
| As it comes | `<RecordForm record={one} />`                 | `<CollectionList collection={many} />`             |
| By parts    | `RecordField`s and blocks of yours, inside it | `CollectionList.*` and blocks of yours, inside it  |
| All yours   | `one.edit.values`, `edit.set`, `edit.save`    | `many.rows`, `search`, `filter`, `orderBy`, `next` |

```tsx runnable
import {
  Action,
  type FieldControl,
  RecordField,
  useScreenCollection,
} from "@sincpro/web-framework/records";
import { FormSection } from "@sincpro/web-ui";

/** A control of yours, for a text: it is handed the value, how to change it and its state. */
const BigNote = ({ value, set, label }: FieldControl<string>) => (
  <textarea
    aria-label={label}
    value={value ?? ""}
    onChange={(event) => set(event.target.value)}
  />
);
/** By parts: what is inside takes the place of the fields, and what stores them is still the form's. */
function NoteForm({ id }: { id: string }) {
  const one = useRecord(order, id);
  return (
    <RecordForm record={one} saveLabel="Keep the note">
      <p>{one.edit.values.note?.length ?? 0} letters</p>
      <FormSection title="What was agreed">
        <RecordField record={one} name="number" />
        <RecordField record={one} name="note" as={BigNote} />
      </FormSection>
    </RecordForm>
  );
}

/** A block of yours reads the list it is written in. */
function HowMany() {
  const many = useScreenCollection(orders);
  return <p>{many.rows.length} on screen</p>;
}
/** By parts: there is what is written, where it is written. `HowMany` is over the rows; after the
 *  table it would be under them. */
const OrdersToAnnotate = () => (
  <CollectionList collection={useCollection(orders)} record={order}>
    <CollectionList.Bar>
      <CollectionList.Search />
      <CollectionList.Pager />
    </CollectionList.Bar>
    <HowMany />
    <CollectionList.Table />
    <CollectionList.RowActions>
      <Action id="write" label="Write a note…">
        <p>A window of yours</p>
      </Action>
    </CollectionList.RowActions>
  </CollectionList>
);
assert.match(renderToString(<OrdersToAnnotate />), /on screen/);
assert.match(renderToString(<NoteForm id="o-7" />), /Loading the record/);
```

Story 147 has the six of them working, and the same test passes in the three of each.

### Level 5 · a name

An **entity** is a name for the two. With it there is a whole screen of one — its heading, its bar, its history —
and a list that opens it. Write nothing and it is there; write one part and the rest stays.

```tsx runnable
import { defineEntity } from "@sincpro/client-framework";
import { EntityList, RecordScreen, useScreenRecord } from "@sincpro/web-framework/views";

const orderEntity = defineEntity({
  name: "Order",
  boundedContext: "sales",
  collection: orders, // the one of level 4
  record: order,
});

function PayOnScreen() {
  const { record } = useScreenRecord(orderEntity);
  return <PayOrderButton number={record.number} />;
}
const OrderScreen = () => (
  <RecordScreen entity={orderEntity}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <PayOnScreen />
      <RecordScreen.Fields names={["state", "note"]} />
    </RecordScreen.Paper>
  </RecordScreen>
);
```

With a backend of sincpro_framework the generator writes this from its contract. **Go down** only in the part that
does not fit: `as` in one field, a component in place of one part, `useRecord` for the whole drawing. **Go up** to
give it to an application.

### Level 6 · a module

What the area brings to an application, in one value: another application mounts it as it is.

```tsx runnable
import { defineAction } from "@sincpro/web-framework";
import { type ApplicationModule, entityView } from "@sincpro/web-framework/workspace";

const salesModule: ApplicationModule = {
  name: "sales",
  boundedContexts: [sales],
  entities: [orderEntity],
  views: [
    entityView(orderEntity, {
      name: "Orders",
      list: ({ api }) => <EntityList entity={orderEntity} api={api} />,
      record: OrderScreen,
    }),
  ],
  actions: [
    defineAction(orderEntity, {
      id: "sales.pay",
      label: "Pay",
      command: ({ number }, _asked, call) => sales.execute(new CommandPayOrder(number), call),
      when: ["state", "=", "open"],
    }),
  ],
};
assert.deepEqual(
  salesModule.views?.map((one) => ("kind" in one ? one.kind : one.id)),
  ["order"],
);
```

**You get** its place in the menu and in ⌘K, its windows, and a way to add to the screens of another area
without importing it ([extension](extension.md)). **Go up** to put it beside others.

### Level 7 · the product

What is everybody's — the language, the currency, the time zone — and the modules it is made of:

```tsx
createRoot(document.getElementById("root")!).render(
  <GlobalContext language="en" currency="USD" timeZone="America/New_York">
    <UserWorkspace modules={[salesModule, accountingModule]} start={orderEntity.ref()} />
  </GlobalContext>,
);
```

The button of level 1 is in it, and it did not change once.

## Reference

| Level                       | Import from                                   | You give                       | Prove it                                     |
| --------------------------- | --------------------------------------------- | ------------------------------ | -------------------------------------------- |
| 1 · Components              | `@sincpro/web-ui`                             | properties                     | a story, or `renderToString`                 |
| 2 · Use cases               | `@sincpro/client-framework`, and its `/react` | a Command                      | `boundedContext.execute(…)`, with no screen  |
| 3 · Collections and records | `@sincpro/client-framework/react`             | rows, an object, or a function | the same use case, with no screen            |
| 4 · Data components         | `@sincpro/web-framework/records`              | a collection or a record       | a story, over rows written by hand           |
| 5 · Entities                | `@sincpro/web-framework/views`                | an entity                      | a story, over a server in memory             |
| 6 · Modules                 | `@sincpro/web-framework/workspace`            | views, entities and actions    | `joinedModules([…])` says what does not join |
| 7 · Product                 | `@sincpro/web-framework`                      | modules                        | [browser tests](browser-testing.md)          |

Who does not want to think in doors imports everything from `@sincpro/web-framework`. Level 0 — what a datum is —
is the structure of step 4: until then it is read off the data.

## What it does not do

- It does not teach the backend's side: what an entity publishes and how its rules are written is
  sincpro_framework's.
- It does not say which level your application must live in: most of them mix several in one screen.
