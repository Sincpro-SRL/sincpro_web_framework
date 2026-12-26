# How a Sincpro web application is built

How **any** Sincpro web application is built — the ERP's backoffice, a POS, a customer portal,
an ecommerce — with one architecture (DDD + clean), the same vocabulary as sincpro_framework in
Python and as `@sincpro/mobile`, and with telemetry, errors and cache by default. This package
gives the base; the application adds, modifies or extends on top of the code, in marked places.

- **Status**: §6 (the services) and §7 (the context) are implemented — @sincpro/client-framework
  0.3 and `useServiceCommand` / `useServiceQuery` / `useContextValues` here; the rest is the proposal of 2026-11-05. The plan is in
  [`prd/PRD_02_how-an-application-is-built.md`](prd/PRD_02_how-an-application-is-built.md) and the research that backs it,
  with its sources, in [`prd/PRD_02_research.md`](prd/PRD_02_research.md).
- The concrete API of each piece — bounded context, application, context levels, events, errors,
  components — is in [`prd/PRD_03_design.md`](prd/PRD_03_design.md).
- What the package IS and why it exists is still in [`PURPOSE.md`](PURPOSE.md); how what is
  generated from the contract is adopted, in [`ADOPTION.md`](ADOPTION.md).

## 0. Ubiquitous language

The words are the same in sincpro_framework, @sincpro/client-framework, this package and
@sincpro/mobile. The canonical table — what each word is, what it is called in each framework,
which words are not used and where they still differ — is client-framework's
[`UBIQUITOUS_LANGUAGE.md`](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/UBIQUITOUS_LANGUAGE.md).
Prose, in any doc, uses those words as they are: **the bounded context**, **a Feature**, **an
ApplicationService**, **the process**, **the context** (only the values a use case runs with,
never a bounded context's name), **the execution**. Nobody says «framework», «runtime», «bus» or
«domain» for a bounded context: `domain/` is a layer inside it. Spanish appears only in
Storybook prose and the Spanish copy table.

What each package gives and what the application writes:

```mermaid
flowchart LR
  subgraph cf["@sincpro/client-framework · every platform"]
    direction TB
    cf1["BoundedContext · addDependency · feature / appService / handler"]
    cf2["Feature · ApplicationService · EventHandler<br/>one span and one report per use case"]
    cf3["configureProcess · processContext<br/>ContextStore · Tracer · ErrorReporter"]
    cf4["Transport · entity() · sincpro-client generate"]
  end
  subgraph wf["@sincpro/web-framework · the web"]
    direction TB
    wf1["useServiceQuery · useServiceCommand · useContextValues"]
    wf2["EntityList · EntityRecord · RecordField · EntityPicker"]
    wf3["entityView · SincproApp · ./telemetry · ./errors"]
  end
  subgraph app["the application"]
    direction TB
    a1["domains/project/infrastructure/<br/>dependencies.ts · framework.ts"]
    a2["domains/project/services/<br/>Issues · CloseAndNotify"]
    a3["domains/project/index.ts<br/>export const projectBoundedContext"]
    a4["domains/project/entrypoints/&lt;face&gt;/<br/>the screens"]
    a5["entrypoints/&lt;face&gt;/app.tsx<br/>configureProcess"]
  end
  cf1 --> a1
  cf2 --> a2
  cf4 --> a1
  a1 --> a3
  a2 --> a3
  a3 --> a4
  wf1 --> a4
  wf2 --> a4
  cf3 --> a5
  wf3 --> a5
```

## 1. One architecture

The backend has already laid it out (forge: `sincpro_forge/entrypoints/` +
`domains/{common,auth,…}`). The web copies that shape layer by layer; the only new thing is
`components/`, because the backend does not draw.

| sincpro_framework (forge)                                                         | Web                                                              | What it is                                     |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------- |
| `entrypoints/http.py` (composes the gateways)                                     | `entrypoints/<face>/` (composes the bounded contexts in a shell) | Where the outside comes in. Composes, no logic |
| `entrypoints/subscriber.py`                                                       | `domains/<ctx>/entrypoints/<face>/live.ts`                       | What comes from outside, with no screen        |
| `domains/common/` (`infrastructure/`, `settings.py`)                              | `domains/common/`                                                | What is shared                                 |
| `domains/<ctx>/domain/`                                                           | `domains/<ctx>/domain/generated/` + `domain/`                    | The language                                   |
| `domains/<ctx>/adapters/`                                                         | `domains/<ctx>/adapters/generated/` + `adapters/`                | The external things                            |
| `domains/<ctx>/services/` — one file per use case                                 | `domains/<ctx>/services/`                                        | `Feature` and `ApplicationService`             |
| `domains/<ctx>/infrastructure/` (`framework.py`, `context.py`, `dependencies.py`) | `domains/<ctx>/infrastructure/`                                  | The bounded context's wiring                   |
| `domains/<ctx>/entrypoints/`                                                      | `domains/<ctx>/entrypoints/`                                     | Its views, its events, its widgets             |
| —                                                                                 | `domains/<ctx>/components/`                                      | The pieces of each entity                      |

In mobile the same shape exists (`DomainModule`, `Feature`, `ApplicationService` with
interceptors); what mobile has because it is offline — SQLite, a persistent queue, migrations,
sync crons — does not come to the web: here the truth is on the server. The one exception is
the POS's queue of sales (§11), which lives in infrastructure behind its transport.

## 2. The tree

An application — this is the one tree; `PATTERNS.md` says how each piece is shaped:

```text
app/                          Next.js routes, when there are: they import only entrypoints/<face>/
src/
├── entrypoints/<face>/       where the outside comes in, one folder per face (site, portal, admin, pos):
│   │                         its app, its providers and ports (session, `can`, uploads, people),
│   │                         its frame (layout, menu), and its hosts/ — where it places what each
│   │                         bounded context contributes (§9). Composes; no logic
│   └── hosts/<host>.tsx
└── domains/
    ├── common/                       what bounded contexts share (§4)
    │   ├── domain/                   the shared language and its ports — no React
    │   ├── components/<subject>/     how that language is drawn; generic kits over `Entity<T>`;
    │   │                             hosts/ — each host's contract and context; ports/ — the
    │   │                             face ports' types and contexts (the face provides them)
    │   └── infrastructure/           the cross-cutting and the non-functional (§5)
    └── ventas/                       a bounded context
        ├── domain/generated/         from the contract — NEVER edited (and adapters/generated/)
        ├── domain/  adapters/  services/      what it is and what it does — no React
        ├── infrastructure/           dependencies, its bounded context, and an adapter only where
        │                             another context's model must be translated (§3)
        ├── components/
        │   ├── entities.tsx          its entities, presented
        │   └── molecules/  organisms/  templates/  hooks/  constants/   atomic design, the level first;
        │                             past 15 files, <level>/<aggregate>/ inside each (PATTERNS §4) — no lib/
        └── entrypoints/              the ONLY way in — the context's root holds no file
            ├── index.ts              the bounded context — its entities, Commands, types. Exports only, no React
            ├── react.ts              what it publishes for others to embed — components, hooks, its
            │                         presented entities. Exports only, no screen
            └── <face>/               what that face draws of it: its screens (the main components), menu.ts,
                                      panel.ts — entered by that face only
e2e/                          the browser tests, over the built web and the real backend (browser-testing.md):
├── <bounded context>/*.spec.ts   what must never break, one folder per bounded context
├── support/                  the application's `test` and its people: how they sign in
└── clients/                  the client of the backend's test environment — generated, never edited
```

A product with several applications (backoffice, POS, portal, shop) is a monorepo (pnpm
workspaces): each application is an entrypoint and each bounded context a package the
applications share.

```text
sincpro_<product>_web/
├── entrypoints/
│   ├── admin/                 SPA + composer (SincproApp)
│   ├── pos/                   SPA + offline PWA
│   ├── portal/                SPA, or SSR if needed
│   └── site/                  SSR (SEO)
└── domains/
    ├── common/
    ├── ventas/                package: exports "./entrypoints", "./entrypoints/react", "./entrypoints/admin"…
    └── inventario/
```

Only the folders that hold something exist: an entity with no pieces of its own has no folder
and is drawn from its meta (grow with evidence, as Sincpro's architecture guide says).

## 3. The layers and what each one imports

| Layer                       | May import                                                                                                                                                                                                                      | Never                                                                   |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `generated/`, `domain/`     | criteria, the framework's `core`, `common/domain`                                                                                                                                                                               | React, DOM, an adapter                                                  |
| `adapters/`                 | `domain/`, the framework's `core`                                                                                                                                                                                               | React                                                                   |
| `services/`                 | `domain/`, `adapters/` (through dependencies), its `infrastructure/framework.ts`, `common`                                                                                                                                      | React, web-ui, composer, `window`, another bounded context              |
| `infrastructure/`           | everything above, `common/infrastructure`                                                                                                                                                                                       | components                                                              |
| `components/`               | `domain/`, `services/` (executing Commands through its `infrastructure/framework.ts`), another bounded context's `entrypoints/index.ts` and `entrypoints/react.ts`, `common/domain`, `common/components`, web-ui, the framework | `entrypoints/`, composer, a router, another bounded context's own files |
| `<ctx>/entrypoints/<face>/` | everything in the bounded context, another's `entrypoints/index.ts` and `entrypoints/react.ts`, `common`, composer                                                                                                              | another face's screens, another bounded context's own files             |
| `common/`                   | only itself and the framework                                                                                                                                                                                                   | any bounded context                                                     |
| `src/entrypoints/<face>/`   | `common`, each bounded context's `entrypoints/index.ts`, `entrypoints/react.ts` and its own `entrypoints/<face>/`                                                                                                               | another face's entrypoints, a bounded context's insides, business rules |

- **A bounded context is entered by its `entrypoints/` only, as sincpro_framework's are** — its
  root holds no file, and **an index never holds logic** (only `export … from`; `services/index.ts`
  exports each Command, and using it registers it). A context uses another where it needs it: a
  component, a screen or an adapter imports the upstream's `entrypoints/index.ts` (its bounded
  context, entities, Commands) or `entrypoints/react.ts` (the components and hooks it publishes — a payment step `tienda` embeds is
  `pagos`'s) right there. `domain/`, `adapters/` and `services/` never name it: they get it
  injected (`infrastructure/dependencies.ts`). Never a file that only re-exports another context:
  an `infrastructure/<upstream>.ts` exists only when it TRANSLATES the upstream's model into this
  one — that is the anti-corruption layer. No cycles: if two contexts need each other, one of
  them talks by reference.
- **A relation to another context's entity goes by reference** (`domain:type/id`): a relation
  `relation: "auth.Tenant"` is drawn with the kit `auth` publishes, resolved by the shell's
  registry of bounded contexts (`entityFor`, story 41) — never by importing its entity. What two
  bounded contexts truly share goes to `common`.
- **The doors never leak a face.** `entrypoints/index.ts` and `react.ts` never re-export a face, and
  one face's screens never import another's. So nothing of one face is reachable from another: a
  hook defined in a portal screen and re-exported by the context's index put the portal in the
  public site's bundle.
- **An application with several faces says which files do something by being imported**
  (`sideEffects` in its `package.json`): its styles, the services that register themselves, what a
  face starts. A door exports pieces of several faces in one file, and a bundler keeps the whole
  file unless it is told that it may drop what nobody names. In an application in production the
  public home went from 877 to 462 kB of JavaScript (compressed) with that list, and its sign-in
  from 862 to 439: they had carried the back office's tables and records. An application of one face,
  loaded at once, gains nothing.

  ```json
  "sideEffects": ["**/*.css", "./src/entrypoints/**", "./src/domains/*/services/**",
                  "./src/domains/*/infrastructure/**", "./src/domains/*/adapters/**"]
  ```

- **Inside a bounded context, files import each other by path**; the doors are for the outside.
  The doors' rules hold over everything a door reaches, not one import.
- **Which entity each door holds**: `entrypoints/index.ts` exports the generated one (no React);
  `entrypoints/react.ts` the presented one (`components/entities.tsx`), and that is the one registered for `entityFor`.
- **Enforced, not recommended**: `sincpro-client check --root src` (client-framework) resolves every
  import with the application's own TypeScript and `tsconfig` — its aliases included — and fails
  on each break of the table above; each application's `make doctor` runs it, as the framework's
  own doctor runs its rules.

## 4. `common`, what bounded contexts share

The language that two or more bounded contexts speak, and the cross-cutting.

- **In**: a type or value that 2+ bounded contexts use (`domain/`), the component that draws it
  (`components/`, with the hosts' contracts in `hosts/` and the faces' ports in `ports/`), the
  cross-cutting infrastructure (`infrastructure/`, the offline queue among it), the business's
  settings.
- **Out**: services and entrypoints — `common` does not orchestrate and nothing comes in through
  it, as in forge (`domains/common/` has `infrastructure/` and `settings.py`); nothing of a
  single bounded context «just in case»; what one bounded context offers another (the tenant
  picker is `auth`'s).
- Everyone imports from `common`; `common` imports no bounded context.

> Sincpro's guide (`sincpro_architecture_guidelines` §3.1 and §6) says `shared/` and forbids
> `common/`, but forge's backend uses `common/`. `common` was chosen; the guide is corrected so
> that the web, the backend and the guide say the same.

## 5. `infrastructure`, in two places

The rule to decide: if swapping it for an equivalent one changes the business's behaviour, it is
an adapter; if it is wiring, a client with no business in it, or something non-functional, it is
infrastructure.

| Where                       | What                                                                                                                                                                                                                                                                                                                                                    | In forge                                                    |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `common/infrastructure/`    | The **raw client** (the transport with its base, headers and auth), the session and who is calling (`/me`), where the context lives (the platform's `ContextStore`), telemetry and error reporting (their adapters and configuration), the cache over the raw client (`cachedTransport`)                                                                | `access.py`, `context_store.py`, `database.py`, `events.py` |
| `<context>/infrastructure/` | `dependencies.ts`: the type of what each service may use (`ProjectDependencies`: the generated client, the session, another bounded context) and `registerDependencies` with `addDependency`. `framework.ts`: `servicesWith<ProjectDependencies>()` — its `Feature`, `ApplicationService` and `EventHandler` — and the instance `projectBoundedContext` | `dependencies.py`, `framework.py`                           |

## 6. The services: `Feature` and `ApplicationService`

**All of the application's logic lives in services**, of two kinds — those of sincpro_framework
and of mobile — and each bounded context is assembled as in the backend:

- **`Feature`**: one use case, for the Command (or the N DTOs) it is registered for.
- **`ApplicationService`**: composes Features of **its own** bounded context
  (`this.featureBus.execute(new CommandX(…))`). Never another ApplicationService.
- **`EventHandler`**: the entrypoint an event reaches (`@projectBoundedContext.handler([...])`);
  it translates the event into Commands and decides nothing.

Their dependencies are typed properties (`this.client`, `this.session`) that no service declares:
the bounded context hands them in on each run, typed by `servicesWith<ProjectDependencies>()`.

```ts
// domains/project/infrastructure/dependencies.ts — what each service may use
export interface ProjectDependencies {
  client: ProjectClient;
  session: Session;
}
export function registerDependencies(boundedContext: BoundedContext<ProjectDependencies>) {
  boundedContext.addDependency("client", clientOf(operations));
  boundedContext.addDependency("session", session);
  return boundedContext;
}

// domains/project/infrastructure/framework.ts
export const { Feature, ApplicationService, EventHandler } =
  servicesWith<ProjectDependencies>();
export const projectBoundedContext = registerDependencies(
  new BoundedContext<ProjectDependencies>("project"),
);

// domains/project/services/issue/close_issue.feature.ts
@projectBoundedContext.feature(CommandCloseIssue)
export class CloseIssue extends Feature<CommandCloseIssue, ResponseCloseIssue> {
  execute(command: CommandCloseIssue) {
    this.session.require(); // the client's validation lives in the service
    return this.client.closeIssue(command);
  }
}

// domains/project/services/issue/close_and_notify.service.ts
@projectBoundedContext.appService(CommandCloseAndNotify)
export class CloseAndNotify extends ApplicationService<CommandCloseAndNotify, void> {
  async execute(command: CommandCloseAndNotify) {
    await this.featureBus.execute(new CommandCloseIssue(command.issue_id)); // child span
    await this.featureBus.execute(new CommandTellWatchers(command.issue_id)); // child span
  }
}

// domains/project/services/index.ts imports every service: each registers itself
```

From anywhere — a screen, another bounded context, a test — a use case runs through its bounded
context: `await projectBoundedContext.execute(new CommandCloseIssue("acme-3"))`; in a screen,
`useServiceCommand(projectBoundedContext, CommandCloseIssue)` and `execute(new CommandCloseIssue(issue_id))`.
`projectBoundedContext.scoped({ company_id })` gives a bus with that context, sharing everything
else.

Every run goes through the bounded context's pipeline, and that gives **by default**, without the
author writing anything:

1. **the trace**: one span per use case, `<bounded context>/<Service>` (`project/CloseIssue`),
   with `sincpro.*` attributes like the backend's; the generated client, bound to the run, writes
   `traceparent` and the backend continues the SAME trace (§8);
2. **the error**: the unexpected is reported with its `trace_id`; what the server already
   explained (a validation, a conflict) is not (§8);
3. **the context**: a snapshot of its levels per run (§7).

Each run carries its own execution — never a global stack —: an ApplicationService's run is the
parent of the Features it composes, even with several views asking at once.

The rules are those of `sincpro_framework_use_cases`, without exception:

- Reusing a use case is **executing its Command through its bounded context**
  (`this.featureBus.execute(…)`, `projectBoundedContext.execute(…)`); never a function exported
  from another service («helper», `existing_*`, `*_command(…)`), because it skips the trace and
  the error.
- `domain/` receives no adapters: a lookup that two Features share is an adapter in the
  dependencies.
- A service does not import React: it is tested in Node with `memoryTransport`, without drawing
  anything.
- What the backend publishes (meta, preview, `Problem`) a service reads and uses; the business
  rule that the backend validates is not copied.

**The framework ships its own Features** for what every entity does — list, read a record, edit
with preview and draft, save with a conflict, run a command with a dry-run, literal search, the
history, group, pivot — which today live inside the hooks. Once they are Features, a generated
screen has traces and errors without writing anything, and an application's ApplicationService
can compose them with its own.

## 7. The context levels and where state lives

| Level               | How long it lives                | What it carries                                                                                                                                                             | Who opens it                                                    |
| ------------------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| **Process**         | The session                      | Who is calling, tenant/company, language, time zone, transport and its cache, telemetry, the registry of bounded contexts                                                   | `src/entrypoints/<face>/`: `configureProcess`, `processContext` |
| **Bounded context** | While it is loaded               | Its client over ITS backend (each bounded context brings its base in `bindings`), its entities and metas, its services, its context level (`projectBoundedContext.context`) | `<ctx>/index.ts`                                                |
| **Window**          | As long as an opening lasts      | What was opened (`ResourceRef` with `params`), over what (`over`), whether it is choosing (`choosing`), where (`surface`)                                                   | composer; the framework exposes it to the components            |
| **Record**          | As long as a record is on screen | The editing, the draft, the lines, the preview, the errors                                                                                                                  | the framework (`useRecord`, held by `RecordScreen`)             |
| **Execution**       | One call to a service            | A snapshot of the levels above plus the parent span                                                                                                                         | the interceptors                                                |

- Each level reads the one above, never the one below or beside it.
- A service never reads React: it receives the execution's snapshot (`this.context`): the
  process's values, over them its bounded context's, over those a scope's
  (`projectBoundedContext.scoped({...})`), read once where the gesture starts.
- What the backend has to see travels in headers: `sincpro-context` and `traceparent`.
- **What a screen reads and writes is a use case too**: `FrameworkProvider` sends every request
  the screens make through `screensOperations` (client-framework) — traced, with the process's
  context, reported when it failed — and a change of the context reads every screen again and
  forgets the cache.
- **Where the context lives is the platform's** (`ContextStore`, like sincpro_framework's):
  memory by default, `sessionStorage` or the screens' store in the browser, MMKV on the phone.
  The API is the same on the web and on mobile: `processContext.set({ tenant_id })`,
  `projectBoundedContext.context.get("warehouse_id")`, and a screen reads it with
  `useContextValues(processContext)`.

**Where each kind of state lives**:

| State                                                                                                                                            | With what                                                                                                                                                                                                                   | Why                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What the server says (lists, records, metas)                                                                                                     | **The framework's cache, under the hooks** (`cachedOperations`, one per product, the operations `FrameworkProvider` is given)                                                                                               | A repeated read is answered from memory while fresh, and joined while in flight: two windows that read the same thing make one request. Every write — a save, a Command, a use case's generated client — is announced on the process's change feed (`processChanges`), forgets what it touched, and every mounted reading of that entity reads again (`useWrites`): saving in a modal refreshes the page's list |
| Dependencies and levels (transport, client, window)                                                                                              | **React Context**, only to inject                                                                                                                                                                                           | Context redraws all its consumers on every change: it is injection, not a store                                                                                                                                                                                                                                                                                                                                 |
| What changes with every keystroke, bounded to one instance (a record being edited, the POS cart, a wizard — over an entity, `useRecord`'s draft) | **The root that owns it**: `useRecord` behind `RecordScreen` (the edit, the draft, the lines, the preview); a wizard over an entity, `Wizard` over `useRecord`; a cart, its own root's state, given to its parts by context | Born from the props and tested in isolation; the parts read it from their root (`useScreenRecord`). No store library: none has been needed — measure a redraw before adding one                                                                                                                                                                                                                                 |
| What the person chose (columns, filters, saved views)                                                                                            | Data — on the server, never in `localStorage` as the truth                                                                                                                                                                  | It travels with the person; the framework validates it                                                                                                                                                                                                                                                                                                                                                          |

What is public is the cache's `invalidate(entities)` and `changed(change)`, and the process's
change feed — never a key. Which entities a write touches is the contract's: each operation names
its entities, and a write forgets every reading of an operation that shares one of them
(`touchesOperation`, `core/changes`) — its list, its records, its history.

**Decided: the framework's own cache, not TanStack Query** (#102, 2026-12-04). This section once
said TanStack Query would replace the framework's cache (then `cachedTransport`), and a store per instance (Zustand) would hold
the record. What TanStack Query was for is done here: answers from memory, one request for two
windows, a write that refreshes everything mounted, a re-read when the context changes that never
starts over. Under the hooks it would be a second store beside `useRecord` and the change feed, and
its one gain — persistence — is only the POS's. The POS persists what it needs offline behind its
own transport (IndexedDB, with its queue of sales: §11), decided when the POS is built.

## 8. Telemetry and errors, by default

As in sincpro_framework: the author of a Feature opens no spans and catches no errors; the
framework does.

- **Traces**: a `Tracer` seam in the `core` (with no OpenTelemetry dependency) and an
  OpenTelemetry adapter (`@opentelemetry/sdk-trace` 3.x, OTLP/HTTP, W3C propagator) in a separate
  entry that loads without blocking the first draw: whoever does not use it pays 0 bytes. **One
  span per use case**, not per click or per fetch: no auto-instrumentation and no Zone.js. The
  transport writes `traceparent`/`tracestate` only toward its own origins (never to a payment
  gateway). It exports to the same Collector as the backend and mobile; sampling and redaction
  happen in the Collector.
- **Errors**: an `onError(error, { traceId, problem })` hook that the interceptors fire, an error
  boundary per window and the root's (`createRoot(…, { onUncaughtError })`). The adapter to the
  Sentry SDK pointed at **GlitchTip** — the same place as the backend — goes in another entry,
  with data collection restricted by default (in an ERP the bodies are invoices and customers)
  and without Sentry's tracing (no two traces per request). The unexpected is reported; a
  `Problem` that the server explained is not.
- **Support code**: the `trace_id` of the `Problem` is shown in `Refused` («support code»), with
  its text in the copy table.
- **The application's**: the DSN, the Collector's endpoint, the rates, the release, the upload of
  source maps and the CORS that accepts `traceparent`, `tracestate` and `sincpro-context`.

## 9. Components per entity, and extension

An entity moves up a level only when it needs to:

| Level             | What there is                                                                                                                                                                                                                     | Where                               |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| **N0**            | It is in the contract: regenerate and it already has a list, a record, a picker, ⌘K and commands, drawn from its meta                                                                                                             | Nothing, not even a folder          |
| **N1 — present**  | How it looks: its row, card, option; the control of a field, typed by entity and field                                                                                                                                            | `components/<aggregate>/` (its kit) |
| **N2 — insert**   | A block, actions and links another bounded context adds to its record (`recordPoint(entity).add`), or a piece for a place an application opens (`extensionPoint`), `{ before \| after: id }` ([extension](extension.md))          | `entrypoints/<face>/` of who adds   |
| **N3 — new view** | A view built with the framework's parts (`RecordScreen.*`, `EntityList.*`, `useScreenRecord`) or its blocks (`useRecordScreen`, `RecordField`, the lines editor, `useRecord`), which keep the draft, the preview and the commands | `entrypoints/<face>/<screen>/`      |
| **N4 — replace**  | A screen written whole over services and hooks                                                                                                                                                                                    | `entrypoints/<face>/<screen>/`      |

To draw a piece of an entity, the search goes, in order: the entity, its bounded context's
`components/`, `common/components`, the framework's default by the meta.

**Precedence**, lowest to highest: the framework's default < the owning bounded context < the
application < the tenant's design (data) < the person's choice (data). The code layers are
resolved at start-up; the data layers only choose, order and configure what already exists,
validated against its schema.

**What keeps order** (what SAP Fiori, Power Apps PCF, Salesforce and Backstage do, and what Odoo
does not):

- each extension has a unique id, its bounded context's name first (`billing.dues`); two with the
  same id in the same place are an error at start-up;
- an override creates something new; nothing mutates globally — **never `patch()`**: if a slot is
  missing, it is added to the framework and noted in the ROADMAP;
- an anchor names a piece, never a position. One whose bounded context is not installed is not a
  mistake — a context comes and goes, and the piece goes in the order it was given —; one whose
  context IS installed is a misspelling, and the console says it;
- each piece is drawn alone (`Isolated`): one that breaks takes only its place;
- only lists (sections, columns, actions, tiles) are merged, by anchor; in everything else the
  upper layer wins;
- components are assigned by typed reference, **never a widget named by a string**;
- visibility and rules are sent by the backend; variants go by surface (page, peek, modal, POS,
  portal) and by application, never by role — permissions are business.

**A bounded context is given whole** (`BoundedContextScreens`, `SincproApp boundedContexts`): its
views, its entities and their models, its events and what it adds to the others, in one value its
face's door exports. The application's root is the list of them, and it may change while it runs.

**Which way the arrow goes.** Two contexts that show each other's data choose one direction: the one
whose data makes no sense without the other's (a payment without its member) imports the other's
entity and adds to its record. The other never imports it back — a block of it that the first one's
own record needs is embedded there, by the door (`react.ts`).

**Widgets** (tiles on the home page and the POS, portal blocks, the side of a record): a host is an
`extensionPoint` the application declares in `common/components/hosts/`, drawn with `useAdded`. A
catalog a face orders by hand, or that a tenant configures, says more than a place: a host's
contract is a type (`common/components/hosts/<host>.ts`: `{ id, View, can? }` and what the host
hands every piece; a dashboard's period is the `Dashboard` root's — its pieces read over it with
`useBoardListing` —, in the window's `params` when it must survive a reload, never in a context a
face declares); each bounded context exports its contributions by its face's door
(`entrypoints/<face>/hosts/<host>/`); the face places and orders them (`entrypoints/<face>/hosts/
<host>.tsx`) — it is the composition root, so a new context's piece is one line there. A record's
host is `recordPoint(entity)`, and the application declares nothing; one inside it (`RecordLines`,
columns on its lines) has its contract and its context in `common/components/hosts/`; the face
provides the catalog at its root, and the screen renders the host, which reads it — so another
context adds to a screen it never imports. A host column of lines reads once per page, by the
lines' keys — never one reading per line. An upstream's `react.ts` is for what a screen embeds by
its own choice; a host, for what another context adds.
The owning bounded context declares them — a stable id (`ventas:widget/por-cobrar`), the host where it may go
(`Home`, `PortalPage`, `RecordLines`, each with its type), its configuration schema and
its data, always from the server (counts and sums the server aggregates). The application builds
each host's catalog with imports; the tenant's design is data,
`{ host, items: [{ id, config, order }] }`, validated against that catalog. The only string is the
persisted id, resolved against a closed, typed catalog.

## 10. Real time and media

- **Real time is an entrypoint**, nothing more (`<ctx>/entrypoints/<face>/live.ts`, by its face's door): a source (`LiveSource`,
  SSE first, resuming by `Last-Event-ID`) brings `{ entity, type, ids, model_version }` and what it
  does is invalidate — the data is read again by its normal path. A record with unsaved changes is
  not overwritten: it is marked «changed on the server». Between tabs, a `BroadcastChannel` of our
  own carries the same event, never data. The source on the server side is sincpro_framework#201
  (events over SSE).
- **Media**: uploading with progress is an adapter (XHR, with a function that signs the URL;
  multipart for large files); recording audio or video (`getUserMedia` + `MediaRecorder`) is a
  browser adapter; the player and the recorder are web-ui's; a call (WebRTC: SFU, TURN,
  signalling) is the application's, with its signalling as a live source.

## 11. The shells: one architecture, several applications

Bounded contexts do not know which application they run in: no router, no `window` at module
level; configuration and the session come in through the context levels or the transport's
headers, and their services are pure async functions (an SSR loader calls the same Feature).

| Application      | Shell                                                                      | Its own                                                                                                                                                                                                                                                                 |
| ---------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Backoffice / ERP | SPA (Vite) + composer (`SincproApp`)                                       | Many windows at once, ⌘K, the default UI from the meta                                                                                                                                                                                                                  |
| POS              | SPA + PWA                                                                  | Offline: what it needs offline persisted in IndexedDB behind its transport, sales queued in order per till, the idempotency key is the client's UUID v7 (`newEntityId`); the queue empties on `online`/`visibilitychange` (Background Sync is not in Safari or Firefox) |
| Customer portal  | SPA; SSR only if needed                                                    | Pages, not windows                                                                                                                                                                                                                                                      |
| Ecommerce        | SSR (React Router in framework mode, to be weighed against TanStack Start) | SEO; never third-party trackers                                                                                                                                                                                                                                         |

There are no micro-frontends between our own bounded contexts: a monorepo and lazy loading per
view. Module Federation only if third-party extensions are someday installed at run time.

## 12. What the framework gives and what the application writes

| The framework                                                                                                             | The application                                     |
| ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `Transport` and its implementations; `entity()`; meta and discovery                                                       | Its `common/infrastructure`: base, headers, session |
| `Feature` and `ApplicationService` with interceptors; its entity Features                                                 | Its Features and ApplicationServices                |
| The context levels; the cache under the hooks and the change feed; each root's state                                      | Which bounded contexts each application loads       |
| Telemetry and errors: the seam, the adapters, the support code                                                            | DSN, Collector, sampling, source maps               |
| The default UI from the meta (N0) and the slots (N1–N2)                                                                   | Its kits, views and widgets                         |
| The backoffice shell (`SincproApp`)                                                                                       | The POS, portal and shop shells, their login        |
| The generator (`sincpro-client generate`, from @sincpro/client-framework) and the scaffolding (`new domain/feature/view`) | `make client`, `make verify-client`                 |
| The import rule preset for `make doctor`                                                                                  | Running it in its CI                                |

## 13. What already exists and where it lands

| Today (1.1.0)                                                                                | In this architecture                                                                                    |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Transport`, `restTransport`, `memoryTransport`                                              | Adapters — they stay                                                                                    |
| `cachedOperations` (was `cachedTransport`)                                                   | It stays: the cache under the hooks, one per product (#102), keyed by operation                         |
| `entity()` over the contract's operations, `targeted`                                        | It stays; the generated entity is each bounded context's adapter                                        |
| Meta from the contract (`metasOf`), `relationFieldOf`, `entityFor`, texts                    | They stay; no definition is read at runtime                                                             |
| `useListing`, `useRecord`, `useCommand`, `useLookup`, `useHistory`, `useGroups`, `usePivot`… | Their logic moves to the framework's Features; the hooks stay as the UI's entrypoint, with the same API |
| `EntityList`, `EntityRecord`, `RecordField`, pickers, lines, `CommandButton`, `presented`    | Components: N0 and N1; `presented` grows into the kit                                                   |
| `SincproApp`, `entityView`, `listView`, `screenView`, skin                                   | The backoffice shell; it receives bounded contexts                                                      |
| `FrameworkProvider`                                                                          | App level                                                                                               |
| `ListScopeProvider`, `RecordOpeningProvider`                                                 | Window level                                                                                            |
| `sincpro-client generate`                                                                    | `generated/` per bounded context, plus the scaffolding                                                  |
| Drafts, preview, conflict, `newEntityId` (UUID v7), copy table                               | They stay                                                                                               |
| Time zone: `installTimeZone`, `wallTimeOf`, `instantOf`, `dayOf`                             | @sincpro/client-framework's (every platform needs them); `FrameworkProvider timeZone` installs it there |
| `make doctor`                                                                                | Plus the preset for applications                                                                        |

**The framework inside** keeps its published entries (`.`, `./core`, `./codegen`) and adds: the
services and the interceptors (no React), and two entries that nothing else imports — telemetry
and error reporting — as the generator is today.

## 14. What is not done

- A UI event bus in the style of mobile: refreshing across windows is the cache's invalidation,
  and real time is an entrypoint.
- A CRUD `dataProvider` with a «custom» for everything else (refine, react-admin): a bounded
  context's commands are first-class, typed from the contract.
- Generating code by guessing from sample data: it is generated from the contract.
- Access control on the client, auditing on the client.
- `patch()`, XPath over structure, registries by string, `force`.
- A global Context with 34 members (the lesson from distribution): each thing at its level.
- Context as a store for state that changes often.
- A router, `window` or storage inside a bounded context.
