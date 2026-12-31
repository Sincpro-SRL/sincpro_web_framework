# Adopting what is generated from the contract

How an application builds its screens on a sincpro_framework service without writing by hand what
the server already knows. It is the refactor's guide: what is generated and left alone, what is
written and where, and how a hand-written screen moves to what is generated. The why is in
[`PURPOSE.md`](PURPOSE.md) and the design in
[`prd/PRD_01_generated-domain-and-client.md`](prd/PRD_01_generated-domain-and-client.md).

## What each piece provides

| Piece                                                 | Provides                                                                                                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| sincpro_framework (≥ 3.32)                            | The **client contract** of each bounded context: models, operations (what each one is for its entity, what it receives, what it answers, in which field its record goes) and how each port is reached                    |
| `sincpro-client generate` (@sincpro/client-framework) | From that contract: `domain.ts` (the DTOs), `client.ts` (each operation as typed data, and `api`), `entities.ts` (one `entity()` per model that is listed: an index over its operations), `contract.json` (the snapshot) |
| `sincpro-client scaffold` (@sincpro/client-framework) | Once, the bounded context's skeleton: its dependencies (the generated client), its `Feature` and `ApplicationService`, its services' index and `export const <alias>` — never overwritten                                |
| @sincpro/web-framework                                | The state and the drawing: `useListing`, `useRecord`, `useCommand`, `EntityList`, `RecordField`…, over the client's operations, each model the contract's                                                                |
| @sincpro/criteria (≥ 1.1)                             | The read grammar and the reading of definitions (a value a record holds, pointed at by `$ref`, needs 1.1)                                                                                                                |
| The application                                       | How each record looks (`presented`), its views, what the contract does not say yet (the history)                                                                                                                         |

## The flow, end to end

```text
backend   make contract   →  contracts/<alias>.contract.json   (export-client-contract)
web       make client     →  src/generated/<alias>/             (sincpro-client generate)
CI        make verify-client: regenerates and fails if anything changed without regenerating
```

Following Sincpro's convention, all the logic goes in the `Makefile` and the workflow only calls
`make`:

```make
# backend (Python)
contract:
	poetry run python -m sincpro_framework.entrypoints export-client-contract \
		app.entrypoints.http:gateways web/contracts

# web (Node)
CONTEXTS := project auth
client:
	@for one in $(CONTEXTS); do \
		npx sincpro-client generate contracts/$$one.contract.json \
			--out src/generated/$$one --base /v1; \
	done

verify-client: client
	@git diff --exit-code -- src/generated || \
		(echo >&2 "✘ the contract changed: run make client and commit src/generated"; exit 1)
```

**Once per bounded context**, its skeleton — the files that are the application's from then on
(`infrastructure/dependencies.ts` with the generated client as a dependency,
`infrastructure/bounded_context.ts`, `services/index.ts`, `index.ts` with `export const project`):

```bash
npx sincpro-client scaffold contracts/project.contract.json --out src/domains/project \
  --transport ../common/infrastructure/transport
```

It writes only what is not there and says which files it kept: run it again and nothing of yours
changes. (`generate` is the opposite: it rewrites `generated/` whole, every time.)

The layers are checked as part of the app's `make doctor`:

```make
doctor:
	@npx sincpro-client check --root src
```

`verify-client` goes into the app's `verify-format`. `--base` strips the version the export puts on
every route (`/v1`) and that the transport already prepends (`restTransport({ base: "/v1" })`).
The entities' short key comes from the contract's `alias` (`project` → `project:issue`); `--domain`
changes it.

## Where each thing goes in the application

```text
src/generated/<alias>/     what is generated — NEVER edited; outside prettier and eslint
  domain.ts                the DTOs: models, values, each operation's input and answer
  client.ts                operations (data), api, and clientOf(operations)
  entities.ts              issues, projects, … and `entities` (all of them)
  contract.json            the snapshot: metasOf, versionsOf
src/domains/<alias>/       yours
  entities.ts              presented(generated.issues, { row, card, option }), what you add
  views/                   the screens
```

```text
# .prettierignore and eslint's ignores
src/generated/
```

## What is generated and what is written

| Generated (left alone)                                                                           | Written (in `src/domains/`)                                                                    |
| ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| The wire types: each model, value, DTO and answer                                                | A type with what the contract does not say yet: `type Issue = dto.Issue & { … }`               |
| Each entity's routes (list, record, edit, preview) and its commands                              | How it looks: `presented(issues, { row, card, option })`                                       |
| In which field each command's record goes (`target`)                                             | A screen's views, tones, empty words                                                           |
| The typed bodies and answers of each command, and what a caller sends of a model (`<Name>Input`) | —                                                                                              |
| Each entity's `history`: the record's events (`DomainEvents`)                                    | —                                                                                              |
| The client without a screen (`clientOf`)                                                         | No routes: a generated route that does not work is a contract bug — it is fixed in the backend |

A generated entity is a plain object: what the contract does not say (`summary`, `aggregate`) is
added with a spread, and the type is kept.

## How to use what is generated

**Preload and entities**, once, at the application's root:

```tsx
import project from "@app/generated/project/contract.json";
import * as projectEntities from "@app/generated/project/entities";

const transport = restTransport({
  base: "/v1",
  snapshot: versionsOf(project),
  onVersionDrift: ({ model, snapshot, live }) => report(model, snapshot, live),
});
const operations = restOperations(transport);

<SincproApp
  operations={operations}
  transport={transport} // only where a file goes (`uploadTo`)
  entities={[...projectEntities.entities]}
>
```

`onVersionDrift` warns once per model when the server answers a different version than the
snapshot: someone changed the backend and nobody regenerated. It is never an error; the screen
carries on with the contract's definition — regenerate.

**Commands**, without type arguments — the name, the body and the answer are checked by the
compiler:

```tsx
const send = useCommand(issues, "sendIssue");
const answer = await send.run(issue.id, { message }); // answer: ResponseSendIssue | undefined

<CommandButton
  entity={issues}
  id={issue.id}
  command="sendIssue"
  body={{ message }}
  label="Enviar"
/>;
```

The record's id goes in `run(id, …)`; the command knows which field of the body it goes in
(`issue_id`). The key is never written twice. Writing `useCommand<Issue, Answer>(…)` turns the
check off: TypeScript does not infer part of a list.

**Per-row actions**, with the commands of the list's entity:

```tsx
const listing = useListing(issues);
<EntityList
  listing={listing}
  commands={[{ command: "stopIssue", label: "Detener", icon: Square }]}
/>;
```

**Lists under a record** (`/tenants/{tenant_id}/members`): the key goes in the params.

```tsx
const members = useListing(memberships, { params: { tenant_id: tenant.id } });
```

**A key that says whose it is** (`tenant_id: EntityID[Tenant]` in the backend) is a many2one
without writing anything: `<RecordField record={issue} name="tenant_id" />` draws the tenant
picker when writing and the tenant's name when reading. The entity has to be among the
application's `entities`.

**Without a screen** (a script, a test, a hook of your own):

```ts
const project = clientOf(restOperations(transport));
await project.issue.send({ issue_id: "i1", message: "y el reporte" });
const caller = await auth.getCaller(); // a Query of the context's own
```

## Before writing a piece, look for it

quipu, the first application built end to end on the stack (Sincpro-SRL/sincpro_web_framework#34),
rewrote pieces that were already here. Each of these is one import:

| What the screen needs                                                              | The piece                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A record's whole screen: fields, pages, history, audit                             | `EntityRecord` (`entityView` without `record`), `useRecordScreen` to own it                                                                                                                                                                                                                                                                                                                                                                                                                                |
| The same screen creating, then becoming the created record                         | `EntityRecord` / `useRecordInWorkspace`: the reference is replaced by itself                                                                                                                                                                                                                                                                                                                                                                                                                               |
| «Save and new»: a pile of expenses, of products, one after another                 | `EntityRecord saveAndNew`; a function carries values from one to the next                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| «Are you sure?» before a destructive command                                       | `CommandButton destructive` / `ServiceButton`: the server's dry run is shown                                                                                                                                                                                                                                                                                                                                                                                                                               |
| «Delete» on a record, with the server's dry run                                    | nothing: the entity's `delete` route (role `delete`); `RecordLifecycle`, `useRecordLifecycle`                                                                                                                                                                                                                                                                                                                                                                                                              |
| A trash: put away, see it, bring back                                              | nothing on the record (`archive` / `restore` routes); `listView(trashOf(entity))` for the trash                                                                                                                                                                                                                                                                                                                                                                                                            |
| A record this one points at, as a link that opens it                               | `RecordField` (read-only), `RelatedRecord`, `factsOf` — a key alone is named                                                                                                                                                                                                                                                                                                                                                                                                                               |
| «This member's payments (2)»                                                       | `useCount(payments, { selection })` + `api.open(payments.listRef(cut, name))`                                                                                                                                                                                                                                                                                                                                                                                                                              |
| The one record a record belongs to, as a link in its head                          | `RelatedRecord` — never a `Record.Smart` without a count: it reads «—», «not known yet»                                                                                                                                                                                                                                                                                                                                                                                                                    |
| A state as a coloured tag, everywhere                                              | `presented(entity, { tones: { estado: { … } } })` — the word stays the Meta's                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A history in the app's words, colour per fact                                      | nothing: edits read «Field: before → after»; `presented(entity, { facts })` for colours                                                                                                                                                                                                                                                                                                                                                                                                                    |
| A fact's own fields in the model's words                                           | `SincproApp events={eventMetasOf(contract)}` (client-framework) — built once, by wire name                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A server text in the user's language (a dry run)                                   | nothing: the provider sends its `locale` as `lang` in the context                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| A history of one's own                                                             | `useRecordScreen(entity, props, { history: false })` — the framework's is not read                                                                                                                                                                                                                                                                                                                                                                                                                         |
| A record of an entity nothing can save, read only                                  | nothing: without `edit`/`save` every field is read only                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| A value the record embeds (a receipt), field by field                              | nothing in `EntityRecord`; `RecordField name="recibo"` / `"recibo.numero"`, `factsOf`                                                                                                                                                                                                                                                                                                                                                                                                                      |
| A refusal in the app's words                                                       | nothing: `Refused` / `explain` head it by its `kind` from the copy table                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Money with no currency of its own (`widget: money`)                                | `SincproApp currency="BOB"` (or `FrameworkProvider currency`)                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Dates day first (DD/MM/YYYY)                                                       | nothing: the default; `dateStyle="literal"` for the month in words (a phone gets it)                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Totals at a list's foot                                                            | nothing: the model's `total` (`Presentation.totals`) — over the rows in hand, said so                                                                                                                                                                                                                                                                                                                                                                                                                      |
| A state, a type or a description not named in English                              | `entity(…, { summary: { state: "estado", description: "descripcion" } })`                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| A related list inside the record                                                   | `RecordField name="payments"` (`RelatedList`), `useRelated`                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| A long text written in several lines                                               | nothing: the contract's `widget: "textarea"` (`presentation(widgets=…)`)                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Money and dates in a screen of its own                                             | `useTextOf()` — the provider's locale, the installed zone                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| A reading through a use case that follows its values                               | `useServiceQuery(boundedContext, new CommandX(…), { follows })` — `useServiceCommand` is for actions                                                                                                                                                                                                                                                                                                                                                                                                       |
| «Group by» without technical fields                                                | `EntityList groupable={[…]}` / `defineList({ groupable })`                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| A record's conversation: messages, notes, files, retry, edit, undo                 | `RecordScreen conversation={{ source }}` — `useEntityConversation(entity, { viewer, notes })` when the backend holds it (sincpro_framework `EntityConversation`), live with the provider's `notices` ([LIVE.md](LIVE.md)), else the application's read/post (`ConversationSource`); `EntityConversation` alone (a portal); `useConversation` to own it                                                                                                                                                     |
| A process several calls and clients build (a wizard, a cart shared by two devices) | `<InteractionScreen interaction={client.xInteraction} id>` ([interactions](interactions.md)); drawn whole by hand, `useInteraction(client.xInteraction, { client, activity })` — start or join by name, each member a gesture (`asistente.responder(input)`) with the id and version sent by itself, a 409 read again, another client's write read again at once with the provider's `notices`, who else is here and what each is doing (`present`); `interactionSession` (client-framework) without React |
| A filter one press away, under the bar                                             | `NamedFilter quick: true` (`defineList({ filters })`)                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `SincproApp` inside web-ui's `AppFrame`                                            | `AppFrame scroll="view"` (web-ui 2.3): the workspace scrolls itself — never `--sticky-top: 0px` by hand                                                                                                                                                                                                                                                                                                                                                                                                    |

## Which way to call the backend

One way: through the bounded context of the operation, where the server answers it until the
application writes its own service in the same place (client-framework's
[service layer](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/core/service-layer.md)).
The provider is given the bounded contexts' operations, so a list and a form the framework draws
go through it too:

```tsx
<FrameworkProvider operations={boundedContextOperations(shopBoundedContext, accountsBoundedContext)}>
```

What this package adds is how a SCREEN runs each — and a reading and an action are not run alike:

| The call…                                                   | What it is                                         | From a screen                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| lists, opens, edits or runs a declared Command of an entity | the entity's operations                            | `useListing`, `useRecord`, `useCommand`, `CommandButton`, `EntityList`                                    |
| reads one operation — a panel, `GET /me`                    | a method of the client                             | `useServiceQuery(shopClient.product.read, { id })`: runs on mount, again on other values                  |
| writes one operation                                        | a method of the client                             | `useServiceCommand(shopClient.product.publish)` / `ServiceButton`: when the person presses                |
| decides, composes several calls, publishes an event         | a Command and its `Feature` / `ApplicationService` | `useServiceQuery(shopBoundedContext, new CommandX(…))`, `useServiceCommand(shopBoundedContext, CommandX)` |

`shopClient` is `clientOf(boundedContextOperations(shopBoundedContext))`: every method a use case.
A use case that answers nothing answers `null` (a 204 does):
`useServiceCommand`'s `execute` resolves `undefined` only when it failed. A screen never writes
`transport.send` by hand.

## Testing a screen

The stack ships what a screen's test needs; nothing here needs a second runner.

- **The server**: `memoryTransport(tables, { latency, handle, read, draft, refuse })`
  (@sincpro/client-framework) answers lists and records over in-memory rows with the real
  criteria — searches, filters, order, keyset pages —, read through `restOperations` as a real
  server is, which announces each write.
  `handle` answers Commands; make it refuse what sincpro_framework refuses (a field the framework
  writes, a page of a relation written back): a fake that takes whatever comes hides bugs
  (`stories/support/servidor.ts`, `applied`).
- **The screen**: inside `FrameworkProvider operations={restOperations(memoryTransport(…))}
metas={…}` (or `<SincproApp>` for a workspace), the same provider the application mounts.
- **The runner**: a Storybook story with a `play`, run by `@storybook/addon-vitest` in a real
  Chrome (`npx vitest run --project storybook`), as this package does — the story is the test,
  and the same story is the screen's documentation. Without Storybook, vitest's browser mode with
  Testing Library runs the same `play` body.
- **The habits** (AGENTS.md, «Known traps»): wait for what animates in
  (`await waitFor(() => expect(…).toBeVisible())`), find controls by role and name, one scenario
  per story, and prove a new play fails before trusting it passes.

What is not shipped yet: a memory server that speaks sincpro_framework's `Edit` by itself
(ROADMAP, «What quipu found»).

## A public site with an application inside

What works today: readings without the composer (`FrameworkProvider` + `useListing` /
`useRecord`; `react/` and `web/record/` never import it, `make doctor`), operations without a
token for anonymous reads, and modules that touch no `window` or `document` when imported, so an
SSR framework can render them.

Data read on the server and hydrated: a list's first page with `readListing` (handed to
`useListing(list, { page })`), a use case's Response with `prefetchQueries` (hydrated by
`<HydrationBoundary state>` for `useServiceQuery(boundedContext, new CommandX(…))`), and a
record with `readRecordOnServer(operations, entity, id, { meta })` (handed to
`useRecord(entity, id, { initial })`, `useRecordScreen(…, { initial })` or `EntityRecord initial`,
typed by `RecordRead<T>`) — all from `@sincpro/web-framework/core`, which loads no screen. The
page arrives with its data in its HTML and the browser asks nothing on mount; a read that fails
on the server is one line on the process's log and leaves its part to the browser, never the
page refused. A record's `initial` is taken only by the screen that opens that same record, when
it mounts; editing, previews, drafts and saving are the browser's as in a single-page
application. Give the `FrameworkProvider` the business's `timeZone` and `locale` on a page that
renders on a server: without them an instant is written on the server's clock and a number in
its language, then the browser's, and hydration differs.

Each face brings its own model definitions, with nothing to declare: a generated entity carries its
model (`meta`), so a page has the models of the entities it imports and never downloads a
contract. A history's facts are named by the contract's events: the backoffice — or a bounded
context loaded lazily — wraps its screens in `<ModelDefinitions events={eventMetasOf(contract)}>`,
so those travel with the code that draws them. The backoffice is a
`SincproApp` without `transport`: it joins that one provider instead of mounting a second one
with its own cache, and takes `entities`, `metas` and `events` to bring them the same way.

Around it, the server's own pieces, wired from the application's framework (README, «Rendered on
a server»): `./telemetry/server` traces the server's use cases on the process's OpenTelemetry
provider — `registerServerTracing` once per process (Next's `instrumentation.ts`; with
`oneTreePerRequest`, the request, its page's reads and the API are one trace),
`configureServerProcess` once per realm where the server reads — and `RouteError` is the screen a
route's error boundary draws (Next's `error.tsx`): plain words, the server's `digest`, retry and
home, reported once. `./errors/server` sends what fails on the server to GlitchTip with its real
stack — `registerServerErrors` once per process, `reportRequestError` from the SSR framework's
request-error hook (the visitor's `digest`, the route, the trace) and `serverReporter()` for the
use cases the server runs. In the browser, `reportUncaught()` adds what nobody caught (a click
handler, a promise nobody waited for); and stacks are readable — on the server with Node's own
source maps (`serverSourceMaps`, `--enable-source-maps`), in the browser with debug IDs uploaded to
GlitchTip by `glitchtip-cli` ([telemetry and errors](telemetry-and-errors.md#what-fails-on-the-server-and-readable-stacks)).

What is still not there: the framework's words per request — `installFrameworkCopy` is a process
global, so a server rendering several languages at once needs a provider first (ROADMAP).

## Moving a hand-written screen to what is generated

1. The backend exports (`make contract`) and the web generates (`make client`).
2. The hand-written wire types are deleted: they are imported from
   `src/domains/<alias>/generated/domain`. A related record's field is typed
   `EntityCollection<X>` — a page of it, `{items, count, cursor}`, as a read answers it —: read it
   with `relatedOf` (or @sincpro/client-framework's `collectionOf`), never as a whole list.
3. Each hand-written `entity()` is replaced by the generated one, wrapped in `presented()` if it
   had a look of its own. What the generated one lacks (`history`) is added with a spread.
4. Commands change name: they come from the DTO (`CommandSendIssue` → `sendIssue`). They are
   renamed in every `useCommand`, `CommandButton` and per-row action.
5. Bodies lose the record's key (`{ issue_id, message }` → `{ message }`): `run(id, …)` puts it.
6. What was written with a hand-made `transport.send` (a route with two keys, `revokeShare`)
   becomes a command of the entity.
7. `make verify-client` goes into CI.

What the generator does not do for you, and tells you in the file itself (`Not declared` / `Without an
entity here`): an entity with two reads of the same role, if the backend does not mark which one
is its own, and a model without a list.

## Default decisions

The generator made them; the team can change them before the refactor:

- **Methods and commands are named from the DTO** (`sendIssue`, `setProjectTenant`): long,
  stable and easy to search for.
- **Keys are `string`** in TypeScript, with a note of what they point to. A branded type
  (`IssueId`) would avoid mixing ids, at the cost of `"i1" as IssueId` in tests.
- **What is generated lives in `src/domains/<alias>/generated/`** — a layer of its bounded
  context, as `sincpro-client check` reads it —, outside the formatters and the linter.

## What changes on screen without touching the application (5.20)

Nothing has to be written, and people will notice:

- **The name of a file opens it over the page**, in lists and records; it used to download it. The
  download is beside the name in a record, and in the window everywhere.
- **Ctrl+P prints the view with the focus**, whole; it used to print the frame of the workspace.
- **A refused save lists what has to be corrected** above the fields, when there is more than one or
  the one there is cannot be seen.
- **Where a person's views are kept, they arrange the columns** too. `arrangeable={false}` takes it
  off.
- **A field that takes a picture offers the camera** where there is one.
- **A tab of a record stays as it was left**: the default pages are mounted once opened and hidden,
  not drawn again. A list in one is no longer read again only because its tab was opened twice — it is
  after a write, as any other.
- **A field of several files is drawn as files**, and appears in the screens that name no fields, as a
  page of its own. An application that drew it with `as` keeps its own.
- **A key pressed in a view is that view's**, and under a modal nothing answers. A view that is not an
  `entityView` goes in web-ui's `<ShortcutScope>` to have its own; a key of the whole application says
  `everywhere: true`.
- **Leaving asks by `edit.unsaved`, not `edit.dirty`**: a file on its way, or one that did not arrive,
  counts. A screen of its own that guards its exit reads it too. A control of its own that sends
  files says them with `edit.hold(work, name)` and `edit.notSent(name, is)`.
- **A screen that reads its record again after doing something calls `reading.refresh()`**, which
  keeps what was typed and does nothing in a conflict; `reload()` is the person's, and drops it.
- **«?» opens the list of keys that work on the screen**, and Ctrl+/ (⌘/) while typing. An application
  that already answers «?» passes `shortcuts={false}` to `SincproApp`.

## From 5 to 6

It asks for web-ui 3; what changes in web-ui is in
[its own guide](https://github.com/Sincpro-SRL/sincpro_web_ui/blob/main/docs/API.md). The compiler
finds the first three; the last one goes on working as it is written:

| Before                                                                             | Now                                                           | Why                                                                           |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `presented(entity, { stages: ["ordered", "packed", "shipped"] })`                  | `presented(entity, { exits: ["cancelled"] })`                 | a stage the backend added was missing from every screen, with nothing failing |
| `<EntityPicker onChange={set} onClear={() => set(null)} />`, also `RelationPicker` | `<EntityPicker onChange={set} clearable />`                   | a form that listened to `onChange` kept the record the person had taken off   |
| `useUpload().progress`, `useUploads().files[].progress`: 0 to 1                    | `percent`: 0 to 100                                           | every place that draws it takes 0 to 100, and each screen multiplied          |
| `savedLook.columns`, all the ones on screen                                        | `savedLook.layout.hidden` and `.shown`, only what was changed | a view saved in June hid the column the list gained in July                   |

What it does by itself:

- **The views people saved keep opening as they left them.** One kept with every column is read as it
  was, and written the new way the next time it is saved. A view saved with 6 and opened with 5 shows
  the list's own columns: it matters only where both versions run at once.

What the compiler does not say:

- **A relation or a number that a control of the application's own draws (`as`)** hears `null` where it
  heard `""`. `value !== ""` goes on compiling when the value is `unknown`, and is always true.
- A list of stages had an ORDER of its own; without it the order is the model's. If they differed,
  the backend's enum is the one to correct, or the place says `only`.

## Traps

- What is generated is neither formatted nor edited: a formatter that touches it makes
  `verify-client` fail.
- `--base` has to be what the transport prepends; a route outside that base is rejected on
  generating.
- `@sincpro/criteria` 1.1 or later: with 1.0 a value pointed at by `$ref` loses its definition.
- The generator runs on Node 26 (`nvm use`), like the rest of the package.
- A new record of an entity listed under another record starts from the model its entity carries:
  there is no list to ask without the key.
