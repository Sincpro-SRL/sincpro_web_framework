# Getting started: integrating it in an application

An application brings five things: web-ui's styles, the operations that reach its backend, its
entities (generated from the contract), a view per entity, and the application that mounts them.
Each step below is the whole of what that step needs; every component it names has its own page
in [the documentation](README.md).

## 1. Styles

web-ui's tokens, and Tailwind told to look inside the packages (Tailwind v4 skips
`node_modules`, so their classes would never be generated). Composer brings its own sheet.

```css
@import "@sincpro/web-ui/tokens.css";
@source "../node_modules/@sincpro/web-ui/dist";
@source "../node_modules/@sincpro/web-framework/dist";
@source "./";
```

## 2. The operations

the one door to the backend, from @sincpro/client-framework: the
contract's operations over a wire. The session is the application's: it puts its headers on the
transport under them. The screens never name a route; REST is only its adapter's.

```ts
import { restOperations, restTransport } from "@sincpro/client-framework";

export const transport = restTransport({
  base: "/v1",
  headers: () => ({ Authorization: `Bearer ${session.token}` }),
});
export const operations = restOperations(transport); // JSON-RPC: jsonRpcOperations(…)
```

The definition of every model — its fields, operators, hints, widgets, formulas — is the
contract's, and each generated entity carries its own (`meta`): a face that imports an entity has
its model, with nothing to declare and no contract to download. An answer says only its
`model_version`, and nothing reads a model at runtime. `metas` (on `UserWorkspace`,
`GlobalContext` or `ModelDefinitions`) only replaces one. A form computes a published formula itself and asks the server
for a preview only when a change reaches something it cannot answer: a field with no formula, or one
that adds up lines the record did not bring.

## 3. The entities

written by `sincpro-client generate` from the contract ([from the contract](#from-the-contract)): each an index over the client's operations — which one is its `search`, its
`get`, its `edit`, its history, its export, its Commands —, and its key in the workspace
(`domain:kind`). Nobody writes a route; the application only adds what the contract cannot say:
`summary` when its fields are not the conventional ones, and how a record looks (`presented`).

```ts
// sales/adapters/generated/entities.ts — generated, never edited:
export const invoices = entity("sales:invoice", {
  model: "Invoice",
  search: operations.listInvoices,
  get: operations.getInvoice,
  edit: operations.editInvoice,
  events: operations.invoiceEvents, // its DomainEvents: a record's facts
  commands: { post: operations.postInvoice, create: operations.createInvoice },
});
```

An entity without an `edit` — a payment, an order that only its Commands move — has its records
drawn read only, whole: nothing on screen invites typing what nobody can store.

How a record looks and which of its fields play each part are said once with the entity: see
[values and records](values-and-records.md).

## 4. The views

each entity becomes a composer view: its list without an id, its record with
one, its search in ⌘K. Declared and nothing more, it already has both screens, drawn from its
model: `EntityList` (literal search on Enter, pages, «New») and `EntityRecord` (its name, type and
state on top; its fields in the model's order, a many2one as a picker of its entity; each
one2many in a tab; «save / discard», the conflict, the restored draft, who made it, its history;
«3 / 64» and the arrows to its neighbours when it was opened from a list).

```ts
const views = [
  entityView(invoices, { operations, name: "Invoices" }), // both screens, from the model
];
```

A screen of your own replaces either: see [records](records.md) and [the workspace](workspace.md).

## 5. The application

operations, models, language (web-ui's, composer's and the framework's
words), cache, toasts and the workspace, in one place. `transport` is only where a file goes
(`uploadTo`), when the app takes files:

```tsx
<UserWorkspace
  operations={operations}
  transport={transport}
  views={views}
  entities={[invoices, customers]} // a relation of a model resolves to one of these, alone
  start={invoices.ref()}
  language="es"
/>
```

An application with its own shell mounts the same pieces itself: `GlobalContext`, composer's
`Composer` with `webUiSkin`, and the three copy tables.

## 6. The screens, the logic, the server

- A list is the entity and the names of its fields: [lists](lists.md).
- A record, its fields and its lines: [records](records.md).
- An action, an entity's Command or an application's use case: [commands](commands.md).
- What a write changes on every screen: [queries and changes](queries-and-changes.md).
- Pages rendered on a server: [server rendering](server-rendering.md).
- Traces and errors: [telemetry and errors](telemetry-and-errors.md).

## From the contract

A service built on sincpro_framework exports what it publishes — its models and every operation,
what each one is for its entity and how each wire reaches it — as one client contract per
bounded context. `sincpro-client generate` (@sincpro/client-framework) writes, from it, what the screens would otherwise declare
by hand:

```bash
python -m sincpro_framework.entrypoints export-client-contract app.http:gateways contracts/
npx sincpro-client generate contracts/project.contract.json --out src/generated/project --base /v1
```

| File            | What it holds                                                                                       |
| --------------- | --------------------------------------------------------------------------------------------------- |
| `domain.ts`     | the DTOs — every model, every operation's input and answer — with the server's own docs. Types only |
| `client.ts`     | every operation as typed data (`operations`), and `api`, implemented by `apiOf(api, operations)`    |
| `entities.ts`   | an `entity()` per model a screen lists: an index over its operations, by role, and its Commands     |
| `contract.json` | the snapshot they came from: `metasOf(contract, "project")` preloads the definitions                |

What is generated is never edited; a screen extends it (`presented(issues, { row })`, a type
with `&`). Keep the folder out of prettier and eslint, and let CI regenerate and compare it.
The definitions are the contract's: regenerate when the backend changes. How an
application adopts it — where each file goes, what is written by hand, how a hand-written screen
moves to the generated one — is [ADOPTION.md](ADOPTION.md).

## Inside

Three levels, one direction, and optional entries — `make doctor` keeps the arrows:

| Folder                | Knows                                                                            | Why apart                                                                |
| --------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `core`                | what a value and a record read as, forms, lines, the trail, `explain`, the cache | plain logic, tested in Node in milliseconds                              |
| `react`               | `useListing`, `useRecord`, `useRelated`, `useSummaryOf`…, the provider           | state that draws nothing: usable without `EntityList`                    |
| `web/list`            | a collection: `EntityList`, `EntitySearchBar`, `columnsOf`                       | N records, any size                                                      |
| `web/record`          | one record: `RecordField`, `factsOf`, `RelatedList`, `EntityPicker`, `cardOf`    | works outside a workspace (no composer)                                  |
| `web/workspace`       | the composer: `entityView`, `openIn`, `RelatedRecord`, `<UserWorkspace>`         | where it opens, the application context                                  |
| `telemetry`, `errors` | `browserTracer`, `glitchtipReporter`: built from the application's settings      | optional peers, loaded after the first render; nothing else imports them |
| `telemetry/server`    | `registerServerTracing`, `configureServerProcess`: a server's use cases traced   | optional peers too; Node only — a browser never loads it                 |
| `errors/server`       | `registerServerErrors`, `serverReporter`, `reportRequestError`: to GlitchTip     | optional peer `@sentry/core`; a browser never loads it                   |

Screens import from `@sincpro/web-framework`. What every platform shares — the transport,
`entity()`, model definitions, `Feature` and `ApplicationService`, the generated client — is
[@sincpro/client-framework](https://github.com/Sincpro-SRL/sincpro_client_framework)'s, imported
from there and never re-exported here. What a screen holds — `useRecord`, `useListing`, the text of a
value — is the client's too, and is offered here as well. A server or a script that loads no screen imports
it from `@sincpro/client-framework/records`.
