# Queries, cache and live changes

A screen reads through the application's use cases with `useServiceQuery` — an operation by its
method on the client, `useServiceQuery(paymentsClient.due.read, { due_id })` —: one answer per
query, shared by every screen that asks, kept in a `QueryCache`. Entity reads go through
`cachedOperations`: a repeated question comes from memory and two readers of one question share
one request. **Whoever writes, every reading on screen reads again**: each write is announced on
the process's change feed (`processChanges`), the cache forgets what it touched, and `useCollection`,
`useRecord`, `useHistory`, `useGroups` and the rest read again with their own filter, order and
page. With a live channel, a write made by someone else does the same.

## The problem: a screen that shows yesterday's answer

A clerk posts an invoice from its record. The list behind it still says «draft», the customer's
balance in the side panel did not move, and the counter of open invoices in the menu is wrong
until a reload. Each screen added a `reload()` after the actions it knew about and missed the
ones it did not. Two panels opening the same record sent two requests; a colleague's write in
another browser is never seen.

## The engineering concept

- **Cache invalidation by entity**: an answer is keyed by its question and tagged by the entities
  it read; a write names the entities it touched, and everything tagged with them is forgotten.
- **Request deduplication**: a question asked again while its answer is on its way joins it.
- **Notify, then re-read** ([DESIGN in sincpro_criteria](https://github.com/Sincpro-SRL/sincpro_criteria/blob/main/docs/DESIGN.md)):
  a live channel says «this may be stale», never the rows; each screen reads again with its own
  question, under its own permissions.

## How the industry solves it, and the alternatives

| Approach                                      | How                                                 | Trade-off                                                    |
| --------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------ |
| `reload()` after each action                  | The screen that acted refreshes                     | Explicit; every other screen is stale                        |
| TanStack Query / SWR with manual invalidation | `invalidateQueries(key)` after each mutation        | Mature cache; the app must name every key a write touches    |
| Pushing row diffs (GraphQL subscriptions)     | The server streams changed rows                     | Immediate; permissions, filters and order re-done per client |
| Sincpro change feed + `cachedOperations`      | Writes announce their entities; readings read again | No screen calls `reload()`; the server answers each question |

## How Sincpro does it, and why

- **The write says what it touched.** Every operation adapter of client-framework announces a
  write on `processChanges` with the entities its operation names; the cache and every reading
  match by model, never by route.
- **A screen never calls `reload()`.** Each reading of this package follows the feed and reads
  again keeping its filter, order and page; a record being edited keeps what was typed.
  `useWrites(entity)` lets a reading of the application's own follow the same feed.
- **A write always wins.** A write while an answer is flying makes that answer old: it is handed
  to who waited, never kept.
- **One question, one request.** Two panels opening one record, a picker beside a column, are one
  request; each reader may give up on its own signal.
- **A query knows what it reads.** Asked by a method of the client, it follows the entities its
  operation declares in the contract; `follows` says others, or which ones a Command of the
  application's own reads. Who answers is part of its key: two servers of one contract never share
  an answer.

```mermaid
flowchart LR
  save["useRecord save · CommandButton · a use case's client"] -->|"write: entities [Invoice]"| feed["processChanges"]
  feed --> cache["cachedOperations.changed<br/>forgets Invoice answers"]
  feed --> readings["useListing · useRecord · useGroups · useHistory<br/>read again, same question"]
  live["live channel: «Invoice changed»"] --> feed
```

## Executable example

The second identical read comes from memory; a write elsewhere that names the invoices makes the
next read ask again; and a use case's query key is its context, its Command and its values:

```tsx runnable
import assert from "node:assert/strict";

import {
  BoundedContext,
  defineCollection,
  defineMeta,
  field,
  memoryTransport,
  operation,
  Query,
  restOperations,
  servicesWith,
} from "@sincpro/client-framework";
import { readCollection } from "@sincpro/client-framework/collections";
import { cachedOperations, queryKeyOf } from "@sincpro/client-framework/queries";

const invoiceMeta = defineMeta({
  aggregate: "Invoice",
  identity: "number",
  fields: { number: field.text({ label: "Number" }) },
});
const invoices = defineCollection({
  name: "Invoice",
  meta: invoiceMeta,
  search: operation({
    identity: "sales.list_invoices",
    role: "search",
    query: true,
    entities: ["Invoice"],
    targets: {},
    rest: { method: "GET", path: "/invoices" },
  }),
});

let requests = 0;
const operations = cachedOperations(
  restOperations(
    memoryTransport(
      { "/invoices": { meta: invoiceMeta, rows: [{ number: "F-1" }] } },
      { observe: () => void (requests += 1) },
    ),
  ),
);

await readCollection(invoices, {}, { operations });
await readCollection(invoices, {}, { operations });
assert.equal(requests, 1, "the same question: from memory");

operations.changed({
  operation: "sales.post_invoice",
  entities: ["Invoice"],
  keys: { Invoice: ["F-1"] },
});
await readCollection(invoices, {}, { operations });
assert.equal(requests, 2, "a write named the invoices: asked again");

class QueryBalance extends Query<number> {
  constructor(readonly customer_id: string) {
    super();
  }
}
const { Feature } = servicesWith<Record<never, never>>();
const billing = new BoundedContext("billing");
billing.feature(QueryBalance)(
  class ReadBalance extends Feature<QueryBalance, number> {
    async execute() {
      return 120;
    }
  },
);
assert.equal(
  queryKeyOf(billing, new QueryBalance("C-4")),
  'billing|billing.QueryBalance|{"customer_id":"C-4"}',
);
```

## Reference

### Every screen sees what was written

**What a use case wrote, every screen sees.** Each write an operation adapter of the framework sends is
announced on the process's change feed (`processChanges`, client-framework) — a screen's save, a
use case's generated client, a panel beside. The cache forgets what it touched, and every reading
on screen — `useCollection`, `useRecord`, `useHistory`, `useGroups`, `usePivot`, `useNameOf` — reads
again, keeping its filter, order and page; a record being edited keeps what was typed. A screen
never calls `reload()` after an action. A reading of an application's own follows the same feed:

```ts
const writes = useWrites("Invoice"); // how many times something said that an invoice changed
useEffect(() => { … }, [writes]);
```

What is live — a message, an interaction, two people on one record — and how to turn it on is
[LIVE.md](LIVE.md).

### What a screen asks

```tsx
// an operation: typed by its contract, read again when a write touches its entities
const due = useServiceQuery(paymentsClient.due.read, { due_id });

// the application's own: its bounded context and its `Query`, following what it says
const panel = useServiceQuery(paymentsBoundedContext, new QueryPanel(month), {
  follows: [dues],
  enabled: month !== "",
});
```

It is asked by itself, when the screen opens and again after any write to what it follows, so it only
reads. `useServiceQuery(paymentsClient.due.charge, …)` does not compile: the contract says that it
writes. Neither does a Command of one's own that does not say it only reads (`extends Query<Answer>`).
What writes is run on a gesture, with `useServiceCommand`.

`queryOf(…)` is the same query as a value: `prefetchQueries([queryOf(paymentsClient.due.read, {
due_id })])` reads it on the server that renders the page, and `getQueryData(state,
paymentsClient.due.read, { due_id })` reads its answer there.

## What it does not do

- It does not stream rows: a live channel only says what may be stale.
- It does not cache a use case's answer across processes or reloads: the `QueryCache` lives in
  the page's memory, and the server's answer is the truth.
