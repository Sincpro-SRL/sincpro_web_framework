# Rendered on a server

When an application renders pages on a server (Next.js, TanStack Start, Remix), a page arrives
with its data in its HTML. `prefetchQueries` runs the page's use-case queries on the server and
returns their answers as plain JSON by query key; `<HydrationBoundary state>` hands them to the
screens below, which find them by running the same query. `readListing` and
`readRecordOnServer` do the same for a list and a record, and `useListing(…, { page })` /
`useRecord(…, { initial })` start from them. A single-page application ships none of it.

## The problem: a skeleton, then a flash, then the same request again

A member portal renders on the server for speed and search engines. Without hydration the HTML
holds a skeleton, the browser fetches the balance again on mount, and the page flashes. With a
hand-made handoff, class instances and `Date`s cross the boundary and break, a failed prefetch
turns the whole page into an error, and the server writes instants in its own timezone while the
browser writes them in the visitor's — the HTML does not match and React throws it away.

## The engineering concept

- **Server-side rendering and hydration** ([React `hydrateRoot`](https://react.dev/reference/react-dom/client/hydrateRoot)):
  the server's HTML is adopted by the client, which must render the same output.
- **Dehydrated state**: the data the server read is serialized beside the HTML and seeded into the
  client's cache by key, as TanStack Query's
  [`HydrationBoundary`](https://tanstack.com/query/latest/docs/framework/react/guides/ssr) does.
- **Graceful degradation**: a read that fails on the server is left for the browser.

## How the industry solves it, and the alternatives

| Approach                                        | How                                                      | Trade-off                                                      |
| ----------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------- |
| Client-only fetching                            | Render a skeleton, fetch on mount                        | Simple; slower first paint, no data for crawlers               |
| Framework loaders (Remix, Next `fetch`)         | Data passed as props to the page                         | Integrated; each screen receives props it did not ask for      |
| TanStack Query dehydrate / hydrate              | A cache dehydrated on the server, hydrated on the client | Mature; the keys are the app's to keep identical               |
| Sincpro `prefetchQueries` + `HydrationBoundary` | The screen's own query, keyed by its use case            | No `initial` props for queries; plain JSON; a failure degrades |

## How Sincpro does it, and why

- **The same query, found by its key.** A screen runs `useServiceQuery(context, new CommandX(…))`
  in both places; its key is the bounded context, the Command's identity and its values, so the
  server's answer is found without a prop.
- **Plain JSON across the boundary.** `prefetchQueries` returns data, never instances: a Client
  Component receives what JSON can carry.
- **A failure degrades.** A query that fails on the server is left out with one line on the
  process's log: the page is drawn anyway and the browser fetches it on mount.
- **One clock.** The provider's `timeZone` and `locale` make the server and the browser write an
  instant the same way, so the HTML matches.
- **Nothing imports an SSR framework.** The application wires its framework's hooks; the server's
  traces and errors are in [telemetry and errors](telemetry-and-errors.md).

```mermaid
sequenceDiagram
  participant loader as Server Component / loader
  participant usecase as Use case (Feature)
  participant html as HTML
  participant browser as Browser
  loader->>usecase: prefetchQueries([[members, new CommandReadBalance(id)]])
  usecase-->>loader: plain JSON by query key
  loader->>html: <HydrationBoundary state> + the screen, rendered ready
  html->>browser: hydrated: useServiceQuery finds its key — no request
```

## Executable example

A use case prefetched on the server, rendered ready under the boundary; a query that was not
prefetched renders as loading:

```tsx runnable
import assert from "node:assert/strict";

import {
  BoundedContext,
  Command,
  memoryTransport,
  restOperations,
  servicesWith,
} from "@sincpro/client-framework";
import {
  FrameworkProvider,
  HydrationBoundary,
  useServiceQuery,
} from "@sincpro/web-framework";
import { prefetchQueries } from "@sincpro/web-framework/core";
import { renderToString } from "react-dom/server";

class CommandReadBalance extends Command<{ member: string; balance: string }> {
  constructor(readonly member: string) {
    super();
  }
}

const { Feature } = servicesWith<Record<never, never>>();
const members = new BoundedContext("members");
const read: string[] = [];
members.feature(CommandReadBalance)(
  class ReadBalance extends Feature<CommandReadBalance, { member: string; balance: string }> {
    async execute(command: CommandReadBalance) {
      read.push(command.member);
      return { member: command.member, balance: "120.00" };
    }
  },
);

function Balance({ member }: { member: string }) {
  const balance = useServiceQuery(members, new CommandReadBalance(member));
  return <p>{`${balance.status}:${balance.response?.balance ?? "-"}`}</p>;
}

const state = await prefetchQueries([[members, new CommandReadBalance("M-1")]]);

const html = renderToString(
  <FrameworkProvider operations={restOperations(memoryTransport({}))} locale="en">
    <HydrationBoundary state={state}>
      <Balance member="M-1" />
      <Balance member="M-2" />
    </HydrationBoundary>
  </FrameworkProvider>,
);

assert.equal(html, "<p>ready:120.00</p><p>loading:-</p>");
assert.deepEqual(read, ["M-1"], "only the server's prefetch: rendering ran nothing");
```

## Reference

### Queries and a record read on the server

Only when the application renders pages on one (Next.js, TanStack
Start, Remix); a single-page application skips it and ships nothing of it. Three pieces, and none
imports an SSR framework: the application wires its own framework's hooks.

A page prefetches on the server the queries its screens run in the browser, and arrives with its
data in its HTML. `prefetchQueries` returns the Responses as plain JSON by query key — a Client
Component receives data, never instances —, leaving out, with one line on the process's log, a
query that failed: the page is drawn anyway and the browser fetches it on mount.
`<HydrationBoundary state>` hands them to the screens below, which find them by running the same
query — no `initial` prop:

```tsx
// a route's loader or a Server Component — plain logic, no screen loaded
import { prefetchQueries } from "@sincpro/web-framework/core";
const state = await prefetchQueries([
  [membersBoundedContext, new CommandReadBalance(memberId)],
]);
return (
  <HydrationBoundary state={state}>
    <Balance member={memberId} />
  </HydrationBoundary>
);

// the screen, rendered there and hydrated in the browser: it fetches nothing on mount
const balance = useServiceQuery(membersBoundedContext, new CommandReadBalance(member));
```

A record screen starts the same way. `readRecordOnServer` reads the record with the operations the
provider is given, its model the contract's — plain JSON (`RecordRead`), `undefined` and one line on the log
when it fails — and `useRecord` starts `ready` from it (so do `useRecordScreen` and
`EntityRecord`, by `initial`): the HTML carries the record, not a skeleton, and the browser asks
nothing for it on mount. Only for the record it was read for; editing, previews, drafts and
saving stay the browser's, as always. Give the provider the business's `timeZone` and `locale`:
without them an instant is written on the server's clock and then on the browser's, and the HTML
does not match:

```tsx
// the Server Component
import { readRecordOnServer } from "@sincpro/web-framework/core";
const invoice = await readRecordOnServer(operations, invoices, params.id, { meta });
return <InvoicePage id={params.id} initial={invoice} />;

// the page ("use client"), under <FrameworkProvider timeZone="America/La_Paz" locale="es">
function InvoicePage({ id, initial }: { id: string; initial?: RecordRead<Invoice> }) {
  const invoice = useRecord(invoices, id, { initial }); // ready on the server already
  …
}
```

## What it does not do

- It does not import or configure an SSR framework: the application calls these from its own
  loaders and Server Components.
- It renders only what was read for that page: editing, previews, drafts and saving stay the
  browser's.
