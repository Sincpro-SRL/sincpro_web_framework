# One level at a time, from zero

From a button to a product, in six steps. Each one is useful by itself: stop at the one that solves your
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
| Sincpro: one piece that grows | The same order, at each level, with a test | Six short steps; the whole is seen only at the end     |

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
      isPaid={pay.response !== undefined}
      isPaying={pay.busy}
      onPay={() => void pay.execute(new CommandPayOrder(number))}
    />
  );
}
assert.match(renderToString(<PayOrderButton number="O-7" />), /To be paid/);
```

**You get** its trace, its error in words, one payment for two presses. The component of level 1 did not change.
**Go up** when the screen is about something that is stored.

### Level 3 · a record

An entity says what an order is and who answers for it. `useRecord` holds one: read, typed into, refused, in
conflict, stored. What you draw with it is yours.

```tsx runnable
import { defineMeta, entity, records, field, operation } from "@sincpro/client-framework";
import { useRecord } from "@sincpro/client-framework/react";
import { RecordField } from "@sincpro/web-framework/records";

type Order = { id: string; number: string; note: string; state: "open" | "paid" };
const orderEntity = entity<Order>("sales:order", {
  model: "Order",
  meta: defineMeta({
    aggregate: "Order",
    identity: "id",
    display: "number",
    name: "Orders",
    fields: {
      id: field.text({ label: "Code", readonly: true }),
      number: field.text({ label: "Number", readonly: true }),
      note: field.text({ label: "Note" }),
      state: field.choice(["open", "paid"], { label: "State", readonly: true }),
    },
  }),
});
const orders = records(orderEntity, {
  search: operation<{ criteria?: unknown }, { orders: Order[] }>({
    identity: "sales.SearchOrder",
    role: "search",
    query: true,
    entities: ["Order"],
    targets: {},
  }),
  get: operation<{ id: string }, { order: Order }>({
    identity: "sales.GetOrder",
    role: "get",
    query: true,
    entities: ["Order"],
    targets: { Order: "id" },
  }),
  edit: operation<{ id: string; values: Partial<Order> }, { order: Order }>({
    identity: "sales.EditOrder",
    role: "edit",
    query: false,
    entities: ["Order"],
    targets: { Order: "id" },
  }),
});

function OrderForm({ id }: { id: string }) {
  const order = useRecord(orders, id);
  if (order.status !== "ready") return null;
  return (
    <>
      <PayOrderButton number={order.record.number} />
      <RecordField record={order} name="note" />
      <Button onClick={() => void order.edit.save()}>Save</Button>
    </>
  );
}
```

`entity` is written by the generator from your backend's contract; by hand, it is this. **You get** the draft,
the unsaved warning, the conflict with somebody else's write, and the control each field asks for. **Go up**
when what you are drawing is what every record has: a heading, a bar, its history.

### Level 4 · a view

The whole screen, made of parts. Write nothing and it is there; write one part and the rest stays.

```tsx runnable
import { EntityList, RecordScreen, useScreenRecord } from "@sincpro/web-framework/views";
import { useListing } from "@sincpro/client-framework/react";

const Orders = () => (
  <EntityList listing={useListing(orders)} columns={["number", "state"]} />
);

function PayOnScreen() {
  const { record } = useScreenRecord(orders);
  return <PayOrderButton number={record.number} />;
}
const OrderScreen = () => (
  <RecordScreen entity={orders}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <PayOnScreen />
      <RecordScreen.Fields names={["state", "note"]} />
    </RecordScreen.Paper>
  </RecordScreen>
);
```

**You get** the search, the groups, the pages, the export, the history, the keys and the two styles. **Go down**
only in the part that does not fit: `as` in one field, a component in place of one part, `useRecord` for the whole
drawing. **Go up** when it has to be found.

### Level 5 · a module

What the area brings to an application, in one value: another application mounts it as it is.

```tsx runnable
import { defineAction } from "@sincpro/web-framework";
import { type ApplicationModule, entityView } from "@sincpro/web-framework/workspace";

const salesModule: ApplicationModule = {
  name: "sales",
  boundedContexts: [sales],
  entities: [orders],
  views: [entityView(orders, { name: "Orders", list: Orders, record: OrderScreen })],
  actions: [
    defineAction(orders, {
      id: "sales.note",
      label: "Write a note…",
      command: orders.operations.edit,
      when: { field: "state", operator: "=", value: "open" },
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

### Level 6 · the product

What is everybody's — the language, the currency, the time zone — and the modules it is made of:

```tsx
createRoot(document.getElementById("root")!).render(
  <GlobalContext language="en" currency="USD" timeZone="America/New_York">
    <UserWorkspace modules={[salesModule, accountingModule]} start={orders.ref()} />
  </GlobalContext>,
);
```

The button of level 1 is in it, and it did not change once.

## Reference

| Level          | Import from                                                         | You give                    | Prove it                                     |
| -------------- | ------------------------------------------------------------------- | --------------------------- | -------------------------------------------- |
| 1 · Components | `@sincpro/web-ui`                                                   | properties                  | a story, or `renderToString`                 |
| 2 · Use cases  | `@sincpro/client-framework`, and its `/react`                       | a Command                   | `boundedContext.execute(…)`, with no screen  |
| 3 · Records    | `@sincpro/client-framework/react`, `@sincpro/web-framework/records` | an entity and an id         | the same use case, then a story              |
| 4 · Views      | `@sincpro/web-framework/views`                                      | an entity, or nothing       | a story, over a server in memory             |
| 5 · Modules    | `@sincpro/web-framework/workspace`                                  | views, entities and actions | `joinedModules([…])` says what does not join |
| 6 · Product    | `@sincpro/web-framework`                                            | modules                     | [browser tests](browser-testing.md)          |

Who does not want to think in doors imports everything from `@sincpro/web-framework`.

## What it does not do

- It does not teach the backend's side: what an entity publishes and how its rules are written is
  sincpro_framework's.
- It does not say which level your application must live in: most of them mix several in one screen.
