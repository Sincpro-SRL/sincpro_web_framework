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

The generator writes the [entities](entities.md) an application would write by hand: what an invoice is, who
answers for many of them and who for one.

```ts
// sales/domain/generated/metas.ts — what an invoice is; generated, never edited:
export const invoiceMeta = defineMeta<Models.Invoice>({ identity: "id", fields: { … } });

// sales/adapters/generated/entities.ts — who answers for many, and for one:
export const invoiceEntity = defineEntity({
  name: "Invoice",
  boundedContext: "sales",
  meta: invoiceMeta,
  collection: { search: operations.listInvoices, export: operations.exportInvoices },
  record: {
    get: operations.getInvoice,
    save: operations.editInvoice,
    history: operations.invoiceEvents, // its DomainEvents: a record's facts
    commands: { post: operations.postInvoice },
  },
});
```

One nobody stores (no `save`) — a payment, an order that only its Commands move — is drawn read only, whole:
nothing on screen invites typing what nobody can store.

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
  entityView(invoiceEntity, { operations, name: "Invoices" }), // both screens, from the model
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
  entities={[invoiceEntity, customerEntity]} // a relation of a model resolves to one of these, alone
  start={invoiceEntity.ref()}
  language="es"
/>
```

An application with its own shell mounts the same pieces itself: `GlobalContext`, composer's
`Composer` with `webUiSkin`, and the three copy tables.

## 6. The screens, the logic, the server

- Many data, and the names of their fields: [collections](collections.md).
- One, its fields and its lines: [records](records.md).
- An action, a record's command or an application's use case: [commands](commands.md).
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
| `entities.ts`   | a `defineEntity` per model a screen lists or opens: who answers each thing of it, and its commands  |
| `contract.json` | the snapshot they came from: `metasOf(contract, "project")` preloads the definitions                |

What is generated is never edited; a screen extends it (`presented(issueEntity, { row })`, a type
with `&`). Keep the folder out of prettier and eslint, and let CI regenerate and compare it.
The definitions are the contract's: regenerate when the backend changes. How an
application adopts it — where each file goes, what is written by hand, how a hand-written screen
moves to the generated one — is [ADOPTION.md](ADOPTION.md).

## Inside

One door per level, each with the ones below it, and the main one with them all:

| Import from                        | Level            | What it gives                                                                               | It does not load                |
| ---------------------------------- | ---------------- | ------------------------------------------------------------------------------------------- | ------------------------------- |
| `@sincpro/client-framework/react`  | 2 and 3, undrawn | `useCollection`, `useRecord`, `useServiceCommand`: the state, for a drawing of one's own    | web-ui nor any design           |
| `@sincpro/web-framework/records`   | 4 · Data         | `CollectionList`, `RecordForm`, `RecordField`, `RecordPicker`, `CommandButton`, `Dashboard` | an entity's screen, a workspace |
| `@sincpro/web-framework/views`     | 5 · Entities     | `EntityList`, `EntityPicker`, `RecordScreen`, `ListScreen`, `AggregatesScreen`              | a workspace                     |
| `@sincpro/web-framework/workspace` | 6 · Modules      | `UserWorkspace`, `entityView`, `listView`, `screenView`, `ApplicationModule`                | —                               |
| `@sincpro/web-framework`           | all              | The same, and the client's `./records` and `./react`                                        | —                               |
| `…/telemetry`, `…/errors`          | optional         | `browserTracer`, `glitchtipReporter`; `/server`, a server's, never loaded by a browser      | until they are asked            |
| `…/testing`                        | optional         | Browser tests, as what a person does ([browser tests](browser-testing.md))                  | anything that draws             |

The folders are the same domains (`src/domains/`), each with its layers and its door;
`tests/architecture.test.ts` keeps who knows whom ([AGENTS.md](../AGENTS.md)).

Screens import from `@sincpro/web-framework`. What every platform shares — the transport,
`defineEntity`, model definitions, `Feature` and `ApplicationService`, the generated client — is
[@sincpro/client-framework](https://github.com/Sincpro-SRL/sincpro_client_framework)'s, imported
from there and never re-exported here. What a screen holds — `useRecord`, `useCollection`, the text of a
value — is the client's too, and is offered here as well. A server or a script that loads no screen imports
it from `@sincpro/client-framework/records`.
