# Lists: N records, searched, grouped and paged by the server

A list is an entity and the names of its fields. `useListing(entity)` holds the question — the
search, the filters, the order, the page, the groups — and `ListScreen` / `EntityList` draw it
with web-ui's `List`: a search bar with a criteria builder, a table, rows, a board, tiles, a
sheet, a pivot, and the catalog faces (queue, compare, review, calendar, Gantt, timeline, map,
plan), sums per group, the export and the selection. `defineList` names a slice (a fixed
scope, its columns and filters) as data. The server answers every gesture.

## The problem: a list that freezes at a hundred thousand rows

A ledger has 200,000 movements. A list that downloads them to sort and filter freezes the tab; a
list that pages by offset repeats and skips rows while someone posts; «load more» grows until the
browser runs out of memory; the search fires on every keystroke and an older answer overwrites a
newer one; the count is computed by scanning the table; grouping by account sums in the browser
what the database could sum in one statement.

## The engineering concept

- **Server-driven data grids**: filtering, ordering, grouping and paging are questions to the
  server; the grid holds one page.
- **Keyset pagination** ([Use The Index, Luke](https://use-the-index-luke.com/no-offset)): page
  4,000 costs what page 1 costs, and rows do not shift while data changes.
- **Debounce and cancellation**: typing waits for a pause, and a newer question cancels the older
  one ([`AbortController`](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)).

## How the industry solves it, and the alternatives

| Approach                                  | How                                                      | Trade-off                                                     |
| ----------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------- |
| Client-side tables (load all, sort in JS) | One request, everything in memory                        | Instant gestures; dies at scale                               |
| Headless table libraries (TanStack Table) | Server mode with manual pagination and sorting           | Flexible; the app wires every request, filter and count       |
| Admin frameworks (React Admin, Refine)    | A list component over a data provider                    | Fast to start; filters and groups in each provider's dialect  |
| Sincpro `useListing` / `EntityList`       | A criteria per gesture, keyset pages, the model's fields | One read grammar with the backend; nothing summed on the page |

## How Sincpro does it, and why

- **Nothing is computed on the page.** Every gesture is a [criteria](https://github.com/Sincpro-SRL/sincpro_criteria)
  the server answers: search, filter, order, group, count, sums and the pivot.
- **One page on screen.** A list holds one page and walks the server's cursor; «load more» stops
  at a ceiling and asks to narrow the search; the count is the server's, capped.
- **Three levels.** `EntityList listing={…} columns={…}` draws everything; its parts
  (`EntityList.Bar`, `.Search`, `.Table`, `.Board`, `.Pager`, `.Queue`, `.Compare`…) leave one
  region yours; `useListing` gives the state to draw your own; `readListing` reads a page with
  no React at all.
- **Catalog faces name fields.** web-ui takes functions over the record (`categoryOf`,
  `startOf`, `at`). The framework maps those from the model: `queue={{ category: "state" }}`,
  `compare`, `review`, `calendar={{ start: "invoice_date" }}`, `map={{ lat, lng }}`. The
  queue's first numbered record is the first the server sent. Compare reads the list's
  selection. Calendar, Gantt and timeline still draw the page in hand — a range question is
  not there yet. The map loads Leaflet only when that face is drawn.
- **A named slice is data.** `defineList(entity, { id, title, scope })` is a list with a fixed
  scope that the person's filters can only narrow; `listView` opens it in the workspace.

```mermaid
sequenceDiagram
  actor person as Person
  participant list as EntityList / useListing
  participant server as sincpro_framework
  person->>list: types «glob» in the search
  list->>list: waits for a pause; cancels the older question
  list->>server: search(criteria: selection + order + limit)
  server-->>list: one page · cursor · count (capped)
  person->>list: «Group by» account
  list->>server: the same criteria with grouping
  server-->>list: buckets counted and summed over the whole set
```

## Executable example

A named list of paid invoices, read outside React as a route's loader would, and rendered on the
server by the hook with no request of its own:

```tsx runnable
import assert from "node:assert/strict";

import {
  defineMeta,
  entity,
  field,
  memoryTransport,
  operation,
  restOperations,
} from "@sincpro/client-framework";
import {
  defineList,
  FrameworkProvider,
  readListing,
  useListing,
} from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

const invoiceMeta = defineMeta({
  aggregate: "Invoice",
  identity: "number",
  display: "number",
  fields: {
    number: field.text({ label: "Number", readonly: true }),
    customer: field.text({ label: "Customer" }),
    state: field.choice(["draft", "paid"], { label: "State" }),
  },
});
const invoices = entity("sales:invoice", {
  model: "Invoice",
  search: operation({
    identity: "sales.list_invoices",
    role: "search",
    query: true,
    entities: ["Invoice"],
    targets: {},
    rest: { method: "GET", path: "/invoices" },
  }),
});

const asked: string[] = [];
const operations = restOperations(
  memoryTransport(
    {
      "/invoices": {
        meta: invoiceMeta,
        rows: [
          { number: "F-1", customer: "Globex", state: "paid" },
          { number: "F-2", customer: "Initech", state: "draft" },
          { number: "F-3", customer: "Umbrella", state: "paid" },
        ],
      },
    },
    { observe: (route) => void asked.push(route) },
  ),
);

const paid = defineList(invoices, {
  id: "paid",
  title: "Paid",
  scope: { selection: { field: "state", operator: "=", value: "paid" } },
});

const page = await readListing(operations, paid, {}, { meta: invoiceMeta });
assert.deepEqual(
  page.rows.map((row) => row.number),
  ["F-1", "F-3"],
);

function PaidInvoices() {
  const listing = useListing(paid, { page });
  return (
    <ul>
      {listing.rows.map((row) => (
        <li key={String(row.number)}>{String(row.customer)}</li>
      ))}
    </ul>
  );
}

const html = renderToString(
  <FrameworkProvider operations={operations} locale="en">
    <PaidInvoices />
  </FrameworkProvider>,
);
assert.ok(html.includes("Globex") && html.includes("Umbrella") && !html.includes("Initech"));
assert.equal(asked.length, 1, "only the loader's read: rendering asked nothing");
```

## Reference

### A list screen

A list is the entity and the names of its fields — the server searches,
filters, orders, groups and pages; a row opens the record's page. `ListScreen` is the list that
IS the view: it reads its workspace from the view, as `RecordScreen` does (a list INSIDE
something — a record's lines — is `EntityList`):

```tsx
function InvoiceList() {
  return (
    <ListScreen
      listing={useListing(invoices)}
      columns={["number", "customer", "state", "amount_total"]}
    />
  );
}
```

### Built for large sets

Nothing is filtered, ordered, counted or grouped on the page: every gesture is a question the
server answers. A list holds ONE page by default and walks the server's keyset cursor (page
4 000 costs what page 1 costs); «load more» stops at a ceiling and asks to narrow the search; the
count is the server's, capped; typing waits for a pause; a newer question cancels the older one;
the model definition is asked once per entity; repeated reads come from a cache that a write
clears. Story «15 · Un conjunto grande sin congelar» runs it over 200 000 rows.

## What it does not do

- It does not filter, sort, count or group rows on the page: a source that cannot answer a
  question says so.
- It does not keep every page in memory: «load more» stops at a ceiling.
- Calendar, Gantt and timeline draw the page the list holds. They do not ask the server for a
  date range yet.
- The queue draws the page in lanes; it does not enqueue or call the next record.
