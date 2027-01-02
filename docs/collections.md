# Many data, drawn: searched, grouped and paged

A list is a **collection** and the names of its fields. `useCollection(…)` holds the question — the search, the
filters, the order, the page, the groups —, and `CollectionList` draws it with web-ui's `List`: a search bar with
a criteria builder, a table, rows, a board, tiles, a sheet, a pivot, and the catalog faces (queue, compare,
review, calendar, Gantt, timeline, map, plan), sums per group, the export and the selection. It asks for no
entity: rows written by hand, a file, a use case of the application and a server draw the same list. What has a
name is drawn by [`EntityList`](entities.md), which is this one told what the entity knows of itself.

## The problem: a list that freezes, and a list that needs a server

A ledger has 200,000 movements. A list that downloads them to sort and filter freezes the tab; a list that pages
by offset repeats and skips rows while someone posts; the search fires on every keystroke and an older answer
overwrites a newer one; grouping by account sums in the browser what the database could sum in one statement.

And the same application shows the three lines of an entry it already has. The list that solves the ledger asks
for an endpoint and a model, so those three are drawn by hand: another search, another empty state, another
total.

## The engineering concept

- **[Presentation Model](https://martinfowler.com/eaaDev/PresentationModel.html)**: the state of a list and its
  gestures, apart from what draws it and from who answers.
- **[Specification](https://martinfowler.com/apsupp/spec.pdf)**: filtering, ordering, grouping and paging are
  one question — a criteria — that whoever has the rows answers.
- **Keyset pagination** ([Use The Index, Luke](https://use-the-index-luke.com/no-offset)): page 4,000 costs what
  page 1 costs, and rows do not shift while data changes.
- **Debounce and cancellation**: typing waits for a pause, and a newer question cancels the older one
  ([`AbortController`](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)).

## How the industry solves it, and the alternatives

| Approach                                  | How                                                      | Trade-off                                                              |
| ----------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------- |
| Client-side tables (load all, sort in JS) | One request, everything in memory                        | Instant gestures; dies at scale                                        |
| Headless table libraries (TanStack Table) | Server mode with manual pagination and sorting           | Flexible; the app wires every request, filter and count                |
| Admin frameworks (React Admin, Refine)    | A list component over a data provider and a resource     | Fast to start; filters and groups in each provider's dialect           |
| Sincpro: a collection                     | A criteria per gesture, answered by whoever has the rows | One read grammar, in memory and in a server; a list needs nothing else |

## How Sincpro does it, and why

- **It is handed a collection.** `<CollectionList collection={…} />` draws what it is given and never looks for
  who has it. A component of the application that draws the lines of an entry takes a `Collection<Line>`, and is
  the same for three in hand and for two thousand that are paged.
- **Every gesture is a [criteria](https://github.com/Sincpro-SRL/sincpro_criteria).** Search, filter, order,
  group, count, sums and the pivot are asked of whoever has the rows, and never computed over the page: a page
  sorted on screen lies about page two. Rows in hand are answered by the same engine, in memory.
- **A date and time is written on the clock in use.** What a person types in the filter builder travels as the
  instant it is, and a filter that holds one opens in the builder on that clock.
- **One page on screen.** A list holds one page and walks the cursor of whoever has the rows; «load more» stops
  at a ceiling and asks to narrow the search; the count is theirs, capped.
- **Three ways in.** `CollectionList` draws everything; its parts (`CollectionList.Bar`, `.Search`, `.Table`,
  `.Board`, `.Pager`, `.Queue`, `.Compare`…) leave one region yours; `useCollection` gives the state to draw your
  own. `readFirstPage` reads a page with no React at all.
- **A block of yours goes where you write it.** Before the first face it is over the rows, and after it under them;
  it reads the list it is in with `useScreenCollection(dues)`: those ones — alone, cut or in an entity's list —,
  or an error that says which are around. Rows in hand that nobody defined are asked by their type,
  `useScreenCollection<Due>()`. How the set is looked at — its order, its columns, its faces — is offered at the
  end of the bar whatever is written in it.
- **The ways of looking at it are one list, in order.** `faces={["table", "board", byMonth]}`: a built-in one by its
  name, or one of yours whole — its word, its icon and what it draws of the same set —, and the first is the one
  shown. Nobody saying which, a screen offers the ones the columns make and the ones it configured (`calendar`,
  `pivot`…), and a list inside a record its table.
- **It says what happened, and opens nothing.** A press is `onOpen`, «New» is `onCreate`, a choice is `onChoose`:
  where a record opens is the screen's, or the entity's.
- **What is done with ONE row is the record's.** `record={due}` gives the list who stores one and its commands:
  with it a cell is changed in place, rows are put in order and a row offers «Confirm». Without it a list is read.
- **Catalog faces name fields.** web-ui takes functions over the record (`categoryOf`, `startOf`, `at`). The
  framework maps those from the structure: `queue={{ category: "state" }}`, `compare`, `review`,
  `calendar={{ start: "invoice_date" }}`, `map={{ lat, lng }}`. The queue keeps the order it is given. Compare
  requires the entire chosen subset in hand. Calendar and timeline can ask for a period with `range: true`. The
  map loads Leaflet only when that face is drawn. A queue by a choice has its lanes in the structure's order; one
  by a relation — a queue or a timeline by who does it — names each lane by its record, and the records of nobody
  have a lane of their own (`categoriesOf`). Written as a part, a face adds to what the root asked of it:
  `<CollectionList.Timeline options={…} />` under `timeline={{ start, end, row }}` is one timeline.

```mermaid
sequenceDiagram
  actor person as Person
  participant list as CollectionList
  participant collection as useCollection
  participant rows as whoever has the rows
  person->>list: types «glob» in the search
  list->>collection: search("glob")
  collection->>collection: waits for a pause; cancels the older question
  collection->>rows: criteria: selection + order + limit
  rows-->>collection: one page · cursor · count (capped)
  person->>list: «Group by» account
  collection->>rows: the same criteria, with grouping
  rows-->>list: buckets counted and summed over the whole set
```

## Executable example

One component of the application, over rows it has in hand and over rows a use case answers by pages — read on a
server as a route's loader would, and drawn with no request of its own:

```tsx runnable
import assert from "node:assert/strict";

import {
  defineCollection,
  defineMeta,
  field,
  type RecordOf,
} from "@sincpro/client-framework";
import type { Criteria } from "@sincpro/criteria";
import { answer } from "@sincpro/criteria/engine";
import { readFirstPage } from "@sincpro/client-framework/collections";
import { type Collection, CollectionList, useCollection } from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

const lineMeta = defineMeta({
  identity: "id",
  display: "account",
  search: ["account"],
  fields: {
    id: field.text({ readonly: true }),
    account: field.text({ label: "Account" }),
    debit: field.number({ label: "Debit", exact: true, total: "sum" }),
    credit: field.number({ label: "Credit", exact: true, total: "sum" }),
  },
});
type Line = RecordOf<typeof lineMeta>;

/** The lines of a journal entry, whoever has them. */
function EntryLines({ lines }: { lines: Collection<Line> }) {
  return (
    <CollectionList collection={lines} columns={["account", "debit", "credit"]} embedded />
  );
}

// Three it has in hand
const OF_A_SALE: readonly Line[] = [
  { id: "1", account: "111 Cash", debit: "113.00", credit: "0.00" },
  { id: "2", account: "411 Sales", debit: "0.00", credit: "100.00" },
  { id: "3", account: "213 Tax", debit: "0.00", credit: "13.00" },
];
const SaleEntry = () => <EntryLines lines={useCollection(OF_A_SALE, { meta: lineMeta })} />;
assert.match(renderToString(<SaleEntry />), /111 Cash.*411 Sales.*213 Tax/s);

// Two thousand that somebody answers a page at a time
const stored = Array.from({ length: 2_000 }, (_, place): Line => {
  const id = String(place + 1).padStart(4, "0");
  return { id, account: `5${id} Expenses`, debit: "1.00", credit: "0.00" };
});
const asked: (number | undefined)[] = [];
const closingLines = defineCollection({
  meta: lineMeta,
  search: async (criteria: Criteria<Line>) => {
    asked.push(criteria.pagination?.limit);
    return answer(stored, criteria, lineMeta);
  },
});
const page = await readFirstPage(closingLines, { pageSize: 5 });
const ClosingEntry = () => (
  <EntryLines lines={useCollection(closingLines, { pageSize: 5, page })} />
);
const html = renderToString(<ClosingEntry />);
assert.match(html, /50001 Expenses.*50005 Expenses/s);
assert.ok(!html.includes("50006 Expenses"));
assert.deepEqual(asked, [5], "only the loader's read: drawing asked nothing");
```

Story 144 shows both in a browser, with the pages walked.

## Reference

### What a collection is opened from

```tsx
useCollection([{ concept: "Light", amount: 120 }]); // rows written by hand
useCollection(rows, { meta: expenseMeta }); // the same, with what each one is
useCollection(source); // anything that answers a criteria: a file, another thread
useCollection(dues, { order: "-amount", pageSize: 20 }); // defineCollection(…), or a defineList(…)
useCollection(dues, { criteria: ["state", "=", "open"] }); // only those, whatever is searched in them
useCollection(dueEntity.collection); // the one of an entity
```

How each is defined — `rows`, `source`, `search`, who exports them, what is done with many at once — and how which
ones, their order and their groups are written, is
client-framework's page,
[Many data](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/collections.md).

### Analysing a file, with no server

The list does not know that its rows are in a file, in another thread of the browser, or made of two other
collections: it searches, groups and crosses them as any other, and so does a board (`Dashboard.Chart from`).

```tsx
// sales.worker.ts: another thread has the rows, and answers
answerInWorker(
  self,
  cachedSource(fromParquet("/reports/sales-2026.parquet", { meta: saleMeta })),
);

// the page
const sales = defineCollection({ meta: saleMeta, source: fromWorker<Sale>(worker) });

<CollectionList
  collection={useCollection(sales)}
  faces={["table", "pivot"]}
  pivot={{ rows: "region", columns: [["sold_on", "month"]], measures: ["amount"] }}
/>;
```

Story 145 crosses three hundred thousand sales in a worker, and the page is never held longer than a frame. How much
each source takes, and how rows are made of others, is client-framework's page,
[Who has the rows](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/sources.md).

### Crossing the set: the pivot, and a board's chart

What sold most, where and at what margin is asked of whoever has the rows, over every one that matches. A side is a
field by its name, or a list of levels, the outermost first; with no `columns` each row has its figures. The list draws
it as a face, and a board as a chart:

```tsx
<CollectionList
  collection={sales}
  faces={["pivot", "table"]}
  pivot={{
    rows: ["region", "product"],
    columns: [["sold_on", "quarter"]],
    measures: {
      Sold: measure.sum("amount"),
      Cost: measure.sum("cost"),
      Margin: calculated(["Sold", "Cost"], (sold, cost) => (sold - cost) / sold, "percent"),
      Share: shareOf("Sold"),
    },
    order: "-Sold",
    limit: 10,
    subtotals: true,
  }}
/>

<Dashboard.Chart from={sales} over="sold_on" title="What sold most"
  rows="product" measures={{ Sold: measure.sum("amount") }} order="-Sold" limit={10} />
<Dashboard.Chart from={sales} over="sold_on" title="Growth by quarter"
  rows={[["sold_on", "quarter"]]} measures={{ Sold: measure.sum("amount"), Growth: growthOf("Sold") }}
  measure="Growth" />
```

With `subtotals` a group that holds others is a line too — each region before its products, each year after its
quarters —, and the foot and the corner say what everything shown came to. An average cannot be told from those of its
groups, so there it says nothing: written as made of others, it is told too.

A figure is a field, worked out as its structure says (`measures: ["amount"]`), or one of its own, called as it is
written: measured, or made of others once they are answered. The groups of a list and its stages take the same, but the
ones that compare a group with those beside it. Every option, and what each is for, is client-framework's page,
[A set, crossed](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/analysis.md).

What is misspelt does not compile — a field, a figure, the one the rows are put in order by —, and it is the same over a
type, an interface or a class. A condition put together apart says whose it is: `selection.any<Sale>(…)`. So does a face
written as a part: `<CollectionList.Queue<Sale> category="region" />`.

**A figure pressed is the records it counted.** `onOpenGroup` is handed that group: how many they are, the question that
reads them (`criteria`) and how it reads (`name`: «North · Bread»). Where they are shown is the screen's, and the same
collection asked that question is all it takes:

```tsx
function Counted({ criteria, name }: PressedGroup<Sale>) {
  return <CollectionList collection={useCollection(sales, { criteria })} title={name} />;
}

const [pressed, setPressed] = useState<PressedGroup<Sale> | null>(null);
<CollectionList collection={collection} faces={["pivot"]} pivot={crossed} onOpenGroup={setPressed} />
<Dialog open={pressed !== null} title="What it counted" onClose={() => setPressed(null)}>
  {pressed && <Counted {...pressed} />}
</Dialog>
```

Without it the figures are not buttons, and neither are those of a side split by a part of a date: «every Monday» is no
question. The list of an entity has it done, where the workspace has one of its own: that one opens, cut to those.

One's own drawing takes `useFoldedPivot`: web-ui's `Pivot` for a grid or a chart, and the way back from what is pressed —
`groupOf(row, column)` is that same group.

### What the list is told

| Property                                                                 | What it says                                                                             |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `collection`                                                             | what is drawn: its pages, its search, its order and its groups are this one's            |
| `record`                                                                 | who answers for one of its rows: what is edited in place, ordered and commanded          |
| `look`                                                                   | the columns, the faces, the colour of each state, the card: `presented(dues, { tones })` |
| `columns`, `cells`, `yesNo`, `editable`                                  | which fields, and how each one is drawn or changed                                       |
| `faces`, and what `pivot`, `queue`, `calendar`, `gantt`, `map`… show     | the ways of looking at it, in order: built-in ones by name, and one's own                |
| `onOpen`, `onPeek`, `onOpenIn`, `onCreate`, `onChoose`, `onChooseMany`   | what a gesture does: the list opens nothing by itself                                    |
| `onOpenGroup`                                                            | a figure of its pivot was pressed: the group it counted                                  |
| `commands`, `rowActions`, `selectionActions`, `actions`                  | what is done with a row, with the ones chosen, and from the list                         |
| `filters`, `facets`, `groupable`, `search`                               | what the bar offers                                                                      |
| `measures`                                                               | what each group works out: fields, or figures of one's own by their name                 |
| `savedViews`, `recent`, `arrangeable`, `autoReload`, `embedded`, `empty` | what is remembered, when it is read again, and that it is part of something else         |

### A list screen

`ListScreen` is the list that IS the view of an entity: it reads its workspace from the view, as `RecordScreen`
does. A list INSIDE something — a record's lines — is `CollectionList embedded`:

```tsx
function InvoiceList() {
  return (
    <ListScreen
      entity={invoiceEntity}
      columns={["number", "customer", "state", "amount_total"]}
    />
  );
}
```

### A person's saved views

A person builds the same list every morning: its filters, its grouping, its order, its face, its columns. They
save it under a name from the search bar's favourites, and may open the list on it. What is stored
is the question, never the records.

Where it is stored is the application's to say; without it, no list offers it — a search may name a
customer.

```tsx
// In this browser, each person's apart. They do not follow the person to another computer.
const savedViews = useMemo(() => browserSavedViews({ owner: person.id }), [person.id]);

<GlobalContext operations={operations} savedViews={savedViews}>  // or on UserWorkspace
```

A store of the application's own answers two operations, `read(list)` and `write(list, views)`:

```tsx
const savedViews: SavedViews = {
  read: async (list) => viewsFrom(await preferences.read(list)),
  write: (list, views) => preferences.write(list, views),
};
```

`list` is the name they are stored under: `<CollectionList savedViews="expenses" />`. An `EntityList` says its own, the
key of what it lists — `payments:due`, or `payments:due-open` of a named list (`defineList`) —; with a name they are
stored under that one, and `savedViews={false}` offers none. A list inside a record, or opened to choose, offers none by
itself. A screen with its own `List` hands `saved` to `CollectionSearchBar`. Story 110.

### The columns each person arranges

Where views are stored, the table lets each person put its columns in their order, leave some in
sight at the left while the rest scrolls, and widen one by the edge of its header. The arrangement
is stored with the view — `SavedView.layout` —, so «mine, by due date» comes back as it was left.
What the screen declares is where everyone starts, and one press returns to it. What is stored is
only what the person changed — which columns they took off, brought, moved —: a column added
later to the screen appears in its own place, in their views too.

```tsx
<CollectionList collection={collection} arrangeable />          // also where no view is stored: while on screen
<CollectionList collection={collection} arrangeable={false} />  // never
```

Story 110.

### Changing a field from the list

Ten due dates to correct are not ten records to open. `editable` names the columns changed in
place:

```tsx
<CollectionList collection={collection} record={invoice} editable={["due_date", "payment"]} />
// The application's own control for one of them; keep the object's identity between renders.
<CollectionList collection={collection} record={invoice} editable={EDITABLE} />
const EDITABLE = { due_date: true, stage: (control: FieldControl) => <StageLadder {...control} /> };
```

The cell opens the record's own field, read again at that moment and saved by who stores one
(`record.save`): the same hints, version and refusals as its screen. A row whose hints say the field is
read only is not offered; what the change makes required is asked beside it. The column that names
the row stays its link. Story 111.

### Built for large sets

Nothing is filtered, ordered, counted or grouped on the page: every gesture is a question that whoever
has the rows answers. A list holds ONE page by default and walks their cursor (page
4 000 costs what page 1 costs); «load more» stops at a ceiling and asks to narrow the search; the
count is theirs, capped; typing waits for a pause; a newer question cancels the older one;
a server's structure is asked once; repeated reads come from a cache that a write
clears. Story «15 · Un conjunto grande sin congelar» runs it over 200 000 rows.

### The person stays where they were

A list reads again often: somebody wrote, the customer it is about changed, the session was
renewed. None of it moves the person, and the screen asks for none of it:

- **What was searched, filtered and ordered stays** when the scope changes (another customer, the
  same search) and when the provider is given other operations. Another collection starts clean: it has
  other fields.
- **«Load more» keeps its rows**: read again, it asks for as many as were on screen.
- **A page that emptied steps back** by itself. It never says there is nothing over a set that
  holds something.
- **An open group stays open, on its page.** Asked something else, it goes to its first page.
- **What is typed is asked once**, when the typing pauses: the rows, the groups, the stages and the
  pivot together.

What is chosen is one thing: the number said, the boxes on screen and the records an action is done
to. «All that match» and a group chosen whole are questions, so they say how many match **now**.
Split the list another way and the groups chosen whole are let go, with no box left to show them.
A list drawn by hand wires both with one line:

```tsx
const collection = useCollection(invoices);
const groups = useGroups(collection);
const chosen = useSelection(collection);
useChosenGroups(chosen, groups); // `CollectionList` does it itself
groups.buckets.map((group) => groups.nameOf(group)); // «Paid», «November 2026»: as the list writes them
```

What the chosen rows offer is `selectionActions={(chosen, collection) => [ … ]}`: actions as data, and one that
asks for something first brings its own window (`useServiceAction`, `useCommandAction`), as in
`actions`. What is done with them **at once** is a command of the collection, drawn by the same button:

```tsx
<CollectionList
  collection={dues}
  selectionActions={(chosen, { commands }) => (
    <CommandButton
      command={commands.remind}
      chosen={chosen.selection}
      ask={["text"]}
      label="Remind…"
    />
  )}
/>
```

or written as an action, in the dock with the others: `<CollectionList.SelectionActions><Action id="remind"
label="Remind…" command={dues.definition.commands.remind} ask={["text"]} /></CollectionList.SelectionActions>`.

A group chosen whole that ends up past the pages of groups read keeps the last count known of it.
Story 119; the order in which answers land is proved in client-framework, by gestures in any order.

### Changing a field on many records

```tsx
<CollectionList
  collection={collection}
  record={invoice}
  changeMany={["due_date", "payment"]}
/>
```

The rows can be ticked, and «Change a field…» joins the selection's actions: one field, one value,
on how many. A field is said as an action asks for it (`AskField`): by name, or with a hint or the
application's control. Each record is read and saved as its own form saves it, with one outcome
per record: one its model makes read only, one that would lack a required field, one the person
keeps a draft of and one somebody saved first are named with their reason, and the others go on.
Nothing is emptied unless «Leave it empty» says so. At most 200 at once.

A part of a value the record embeds is changed by its name, and each record keeps the rest of its
own: `changeMany={["receipt.number"]}`.

A screen with its own gesture uses the hook: `useBatchEdit(invoices, invoice).run(selection, { due_date })`.
Story 112.

On a list drawn by hand it is the same gesture, its button and its window:

```tsx
const chosen = useSelection(collection);
const changing = useChangeMany(collection, invoice, chosen, ["due_date", "payment"]);
<List.Dock actions={changing.dock} />;
{
  changing.window;
}
```

### What a record holds, under its row

```tsx
<CollectionList
  collection={collection}
  detail={(invoice) => <InvoiceLines invoice={invoice} />}
/>
```

An arrow at the row's start opens the application's component under it, and several stay open to
be compared; a press on the row still opens the record. The component is mounted when its row
opens, so what it reads is asked for the rows a person opened and never for the page. Return
`null` for a record that holds nothing: it gets no arrow. The table only. Story 113.

### Records that hang from one another

A chart of accounts, the places of a warehouse, the categories of a catalogue. Say which field
names the record above, and the table opens each one in its place:

```tsx
const accounts = defineCollection({
  meta: accountMeta,
  search: (asked, call) => accounting.execute(new QueryAccounts(asked), call),
  // `holds`: a field whoever has them KEEPS, a count or a yes. Without it every row offers to open.
  tree: { parent: "parent_id", holds: "children_count" },
});

<CollectionList collection={useCollection(accounts)} columns={["code", "name", "balance"]} />;
```

The page is the first level — «those whose `parent_id` is empty», counted, ordered and paged as any
list — and each branch is one more question, asked when it opens and paged by itself: opening
«Customers» with four thousand accounts reads fifty. What is open is read again when anyone writes.

- **Searched, filtered or cut by a figure, it is read flat**: what was looked for may hang from
  anywhere. So is every other face — cards, groups, a calendar —, a list under a screen's cut
  (`ListScopeProvider`, a picker's chooser), a picker and a count (`useCount`); and the spreadsheet
  carries every level. Back in the table, what was open is open and what was chosen, chosen.
  `useCollection(accounts, { tree: false })` reads it flat always.
- **The collection's own `criteria` is asked of every level**: a record it takes hangs from one it
  leaves out only if nobody can reach it. Cut a tree by what a whole branch shares — the company,
  the fiscal year —, and by the rest with a filter.
- **A branch that could not be read says so** and closes; opening it asks again.
- **A record inside a branch is a row like the others**: it opens, is chosen and has its actions.
  «All that match» is not offered over a tree: what is on screen is not all that match.
- **The field must be askable for «is empty»** (`nullable`, with `is null` among its operators);
  a definition that does not say so gets the whole set and the list's warning.

A screen of its own reads the branches with `useTree(collection, { pageSize, maxRows })` —
`childrenOf(row)`, `toggle(row)`, `more(row)` while `hasMore(row)`, `reload()` — and draws them as
it likes. A branch grows to 500 records; past it the list says to search (`capped`). A record is moved to another place by its field, never
dragged. Story 123.

### A file in a cell

The name of a receipt, a photo or a recording opens it over the list (web-ui's
`FilePreviewDialog`), and closing it leaves the row where it was; the download is in that window.
The press does not open the record. Story 68.

### A list that could not be read

It says why and offers «Try again» when asking again can help (`Problem.retryable`): a refusal for
lack of access has no button. What is on screen is what is asked again: the rows, the groups
(`useGroups().reload`) or the pivot (`useFoldedPivot().reload`). A pivot still being counted, or
refused, is never drawn as an empty grid, which reads as «there is nothing». Story 35.

### The list as a spreadsheet

A collection that somebody exports (`defineCollection({ export })`) has «Export» among the list's actions: who has
the records answers the ones of the list's question — its filter, its order, every page — and the framework writes
the CSV a spreadsheet of the business's region opens, headed by the structure's words.

Each value is written as a spreadsheet reads it, by the type its model gives it: a number with the
region's decimal and no thousands — a decimal travels as text, and «1.250» as it came is one thousand
two hundred and fifty where the decimal is a comma —; a money in two columns, its amount to add up
and its currency; an instant on the business's clock, so a sale of the night is of its day; a choice
by its word. A text that a spreadsheet would run as a formula — a customer who signs up as `=…` — is
written as a text.

A page of its own names its columns: `csvOf(jsonLines, columns, region)`, where a column's `textOf`
says how its value is written. Story 87.

A list drawn by hand has it with `useListExport(collection)`: the action for its dock, or `null` when nobody
exports them. Story 142.

### Reading it again every so often

```tsx
<CollectionList collection={collection} autoReload={{ seconds: 30 }} />
```

A button beside the page reads again now, and its menu says how often to do it alone; `true` starts
off. The filter, the page and the open groups stay. A record and a board take the same prop: what
is read, when it waits and the hook for a screen of its own are in
[Live](LIVE.md#reading-again-every-so-often).

### Inspecting failed records in a batch

Stopping a batch lets in-flight commands finish. The action names the records
it will run next, including any that never started. Completed records stay
out of the retry. Only failures have a server reason and a link to inspect.

`BatchProgress` accepts `labelOf(key)` to name a record and `onOpen(key)` to open
it in the host. A failure keeps its server reason. When the host supplies no
opening, the name stays plain text. Opening a failure leaves the batch in place
and runs no command. A retry still targets only unsuccessful or skipped records.
The key can refer to a record outside the current page, so resolve it by identity.
Story 64 reads the failed invoice and returns to the same results.

## Composing catalog views

Compare and review use the record name as the heading and omit its duplicate row by
default when there are other fields. Set `fields` to choose the exact rows. A custom
cell or comparison widget for the display field keeps that field visible.
Review offers Undo skip after a skip (also Z).

Each presentation accepts typed `options` from web-ui. The framework supplies record identity
and model access. A queue accepts `actions`, `renderItem` and `positionOf`. On partial pages
set `numbered: true` only for page-relative positions. Review accepts `done`, `actions`,
`aside` and `render`. A plan can supply `statusOf`, a Gantt `links` and `progressOf`.

```tsx
<CollectionList
  collection={collection}
  compare={{
    fields: ["price", "delivery"],
    best: { price: "min" },
    delta: ["price"],
    options: { max: 6, defaultOnlyDiff: true },
    widgets: {
      price: {
        summary: (items) => {
          const stats = comparisonOf(items.map((item) => item.price));
          return stats && formatPrice(stats.median, stats.currency);
        },
      },
    },
  }}
  timeline={{ row: "room", start: "arrival", end: "departure", range: true }}
/>
```

`widgets` accepts field-specific `same`, `compare`, `ranked`, `render`, `difference` and
`summary`. Use `options.matrix` with string row keys for line comparisons. Summaries describe
only the complete, bounded choice. A selection across pages must be narrowed first.
`comparisonOf` skips nulls and returns null for incompatible units. It provides count,
distinct count, rank (ties share a place), sum, min, max, average, median and range.
`weightedAverageOf` takes explicit weights. `differenceOf` divides by the absolute reference
and omits the percentage at zero. Division defaults to two decimal places.

`range: true` asks for events starting in or overlapping the visible half-open period.
Calendar includes its leading and trailing days. A map says with `bounds` which records the
part on screen is of, as any condition:

```tsx
<CollectionList
  collection={branches}
  faces={["map", "table"]}
  map={{
    lat: "latitude",
    lng: "longitude",
    bounds: ({ south, north, west, east }) => ({
      all: [
        ["latitude", "between", [south, north]],
        ["longitude", "between", [west, east]],
      ],
    }),
  }}
/>
```

In both cases the cut is independent of the search and pin, stays paged and clears on changing
presentation. The default remains the list's page. The application owns the meaning of a
coordinate, the selection of a tile provider and the command that saves a move. Story 102.

### Gantt with a record preview

The name column comes from the display field and the span from the two date fields.
`detail` reads localized model text. Table cells can contain interactive controls
that would sit inside the task button. Use `options.detailOf` for custom text
or non-interactive markup and `options.preview` for actions.
With no detail field the chart shows
the dates. Use inline content without buttons in the name and bar. The preview can
hold a component with its own actions and hooks.

```tsx
<CollectionList
  collection={invoices}
  faces={["table", "gantt"]}
  gantt={{
    start: "invoice_date",
    end: "due_date",
    detail: "customer_name",
    options: {
      zoom: "week",
      renderBar: (invoice) => invoice.number,
      preview: (invoice) => <InvoicePreview invoice={invoice} />,
    },
  }}
/>
```

`options.detailOf` overrides the field. The Gantt describes the loaded page. A queue
over a partial page also labels its local counts as such. A server group keeps its
own count. Use `options.renderLaneHeader` when the heading needs a server measure.

### Discrete periods with records

A Gantt shows continuous tasks. For recurring charges or a single payment use a
`periodFace` in the list's existing switcher. Period IDs can identify a month, a week
or an application-defined interval.

```tsx
const plan = periodFace<Subscription>({
  label: "Plan",
  rowHeader: "Service",
  periods,
  titleOf: (item) => item.name,
  valueOf: (item, period) => item.payments[period.id] ?? null,
  totalHeader: "Year",
  totalOf: (item) => item.annual,
  footer: annualReport.totals,
  preview: ({ item, period }, set) => (
    <PaymentCard subscription={item} period={period} onOpen={() => set.press?.(item)} />
  ),
});

<CollectionList collection={collection} faces={[plan, "table"]} />;
```

A figure is `{ value, detail? }`. Null leaves the cell empty. Use `groupsOf(set)` for
server sections with their subtotals. Labelled groups fold down to their subtotal.
Set `collapsible: false` to keep them expanded. The default draws the records in hand. A press
uses the list's current opening or chooser. `onPress(cell, set)` can open a different
record, and `renderCell` can replace the inline figure. The preview mounts on demand
and can use the workspace context. Story 103 opens an invoice from its month.

## What it does not do

- It does not filter, sort, count or group rows on the page: whoever has them answers, and says so when a
  question cannot be answered.
- It does not know what an entity is, nor where a record opens: that is [`EntityList`](entities.md)'s.
- It does not keep every page in memory: «load more» stops at a ceiling.
- Gantt still draws one page. A calendar or timeline range is paged too.
- A tree is read one branch at a time: it does not open everything at once, nor search inside one
  branch, nor add up what hangs from a record — a balance that includes its accounts is the server's.
- The queue draws the page in lanes; it does not enqueue or call the next record.
