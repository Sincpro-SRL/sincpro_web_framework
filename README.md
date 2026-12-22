# @sincpro/web-framework

**The web side of how Sincpro builds business software.** It takes what
[`sincpro_framework`](https://github.com/Sincpro-SRL/sincpro_framework) already resolves on the
server — entities, criteria, commands, drafts, events — and puts it on screen with
[`@sincpro/web-ui`](https://github.com/Sincpro-SRL/sincpro_web_ui), opened where
[`@sincpro/web-composer`](https://github.com/Sincpro-SRL/sincpro_web_composer) says. What every
client shares — the transport, the entities, the generated client, the application's use cases
traced and reported — is
[`@sincpro/client-framework`](https://github.com/Sincpro-SRL/sincpro_client_framework)'s; this
package is the screens. An application declares its entities and names its fields; the rest
follows. Every Sincpro framework speaks one
[ubiquitous language](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/UBIQUITOUS_LANGUAGE.md):
a bounded context, a Feature, the process, the context mean the same here, on the phone and on
the server.

```bash
yarn add @sincpro/web-framework @sincpro/client-framework @sincpro/web-ui @sincpro/web-composer \
  @sincpro/criteria @sincpro/criteria-react react react-dom
```

Requires React 19 or newer.

## What we believe

> The founding statement is [`MANIFESTO.md`](MANIFESTO.md): what this repository is, what it is
> not, how it is composed and where it is going. What follows is how those beliefs show in the
> pieces that exist today.

**An ERP is modular, so its framework must be open.** Somebody will always have the case nobody
foresaw — a reconciliation screen, a strange relation, a wizard over three entities. They must
be able to build it here, without asking us and without fighting us. So:

1. **Defaults, never cages.** Every piece comes in three levels, and any of them can be skipped:

   | Level        | What you write                           | Example                                                            |
   | ------------ | ---------------------------------------- | ------------------------------------------------------------------ |
   | Declarative  | names of fields and entities             | `<EntityList listing={l} columns={["number", "state"]} />`         |
   | Parts        | one region of the screen is yours        | `<EntityList listing={l}><EntityList.Bar /><MyMap /></EntityList>` |
   | Hooks        | your own screen over our state           | `useListing` + web-ui's `List`                                     |
   | Loose pieces | straight to criteria, the client, web-ui | `readPage(operations, invoices, criteria)`                         |

   Adding a piece obliges nothing else; removing it breaks nothing else.

2. **We ship good practice, not business rules.** A rule lives in the backend. Here the
   framework reads what the backend publishes — the model definition, the form hints, the
   preview, the refusal — and never re-implements it. If a rule matters, the server keeps it.

3. **Integration should be solved once, here.** Every Sincpro application used to write its
   own client, its own date formatting, its own error box, its own "load more". That is the
   same code everywhere, and it belongs in one place, written well.

4. **The server describes, the screen decides.** The backend says what a field _is_ — its
   word, its type, what it accepts, what it points at. Where it goes, how prominent it is and
   what colour a state is stay in the screen's code. That keeps us out of server-side view
   XML, which is where frameworks like Odoo stop being extensible.

5. **Many entities, one screen.** Business work happens _between_ records: a list with its
   detail beside it, an invoice with its lines, a statement reconciled against invoices. The
   framework is built for that, not for one form at a time.

6. **Use the whole Sincpro stack, not a copy of it.** Composer already knows where things open,
   what is selected and which keys do what; web-ui already knows how a record looks. This
   package uses them — it does not wrap them in a second, weaker version.

## The stack

| Project                     | Brings                                                                                                                                                                                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sincpro_framework`         | Entities, criteria, reads (`Get`, `LiteralSearch`, `Search`, `Preview`), commands and dry runs, drafts, events, permissions, protocols (REST, JSON-RPC, gRPC, MCP)                         |
| `@sincpro/criteria`         | The contract with the server: `Criteria`, `Meta`, `Page`, `Problem`                                                                                                                        |
| `@sincpro/client-framework` | What every client shares — web, mobile, a server-side render, a script: the transport, `entity()`, the generated client, `Feature` and `ApplicationService` traced and reported by default |
| `@sincpro/web-ui`           | What a screen looks like: `List`, `Record`, `SearchBar`, `Picker`, `Activity`                                                                                                              |
| `@sincpro/web-composer`     | Where it opens and the context: page, peek, window, panels, shared selection, ⌘K, shortcuts                                                                                                |
| **this package**            | The screens: state, lists, records, pickers and commands drawn with web-ui, opened with composer; optional browser telemetry and error reporting                                           |
| Your application            | What an invoice is                                                                                                                                                                         |

## How it fits together

Four packages, one direction. **client-framework talks to the server** and runs the
application's logic — the same on every platform. **web-ui draws and tells** («they pressed this
name, and asked for a modal»); it never imports composer and never knows where anything opens.
**Composer decides where** — page, modal, preview, side panel, window, the breadcrumb, the phone —
and never draws a record. **This package connects them on the web**, from what the server
publishes about each model.

```mermaid
flowchart LR
  subgraph server["sincpro_framework · the backend"]
    api["entities · criteria · commands · drafts<br/>events · client contract · its traces"]
  end
  criteria["@sincpro/criteria<br/>Criteria · Meta · Page · Problem"]
  subgraph cf["@sincpro/client-framework · every platform"]
    direction TB
    wire["Transport · restTransport · entity()<br/>client contract · model definitions"]
    services["BoundedContext · Feature · ApplicationService · EventHandler<br/>configureProcess · processContext · ContextStore<br/>a span, a report, a context per run"]
    generator["sincpro-client generate<br/>domain · client · entities"]
  end
  subgraph fw["@sincpro/web-framework · the web"]
    direction TB
    core["core/<br/>textOf · summaryOf · forms · lines · explain"]
    react["react/<br/>useListing · useRecord · useCommand<br/>useLookup · useServiceQuery · useServiceCommand · useContextValues"]
    web["web/<br/>EntityList · EntityRecord · RecordField<br/>EntityPicker · entityView · SincproApp"]
    optional["./telemetry · ./errors<br/>optional: OpenTelemetry · GlitchTip"]
    core --> react --> web
  end
  ui["@sincpro/web-ui · draws and tells<br/>List · Record · Picker · SearchBar"]
  composer["@sincpro/web-composer · decides where<br/>page · modal · preview · side · window"]
  app["your application<br/>entrypoints · bounded contexts<br/>(generated · services · components)"]

  api <-->|"criteria and traceparent<br/>over the wire"| wire
  criteria --> cf
  cf --> fw
  web -->|"props read from the model"| ui
  ui -->|"gestures"| web
  web -->|"api.open · api.pick"| composer
  composer -->|"mounts the view"| web
  generator -.->|"writes"| app
  app -->|"its services and entities"| cf
  app -->|"its screens"| fw
```

## Documentation

Every component has its page in [`docs/`](docs/README.md): the problem it solves, the
engineering concept behind it, how the industry solves it, how this package does it and why, a
runnable example and the reference. [Every abstraction](docs/README.md#every-abstraction) is
listed there by the question it answers, in its three levels.

| If you are…                                        | Start here                                           |
| -------------------------------------------------- | ---------------------------------------------------- |
| Setting up an application                          | [Getting started](docs/getting-started.md)           |
| Showing N records: search, filter, group, page     | [Lists](docs/lists.md)                               |
| Showing and editing one record                     | [Records](docs/records.md)                           |
| Writing how a value or a record reads              | [Values and records](docs/values-and-records.md)     |
| Acting: a Command or a use case                    | [Commands](docs/commands.md)                         |
| Keeping every screen current after a write         | [Queries and changes](docs/queries-and-changes.md)   |
| Opening a related record, mounting the application | [The workspace](docs/workspace.md)                   |
| Rendering pages on a server                        | [Server rendering](docs/server-rendering.md)         |
| Testing the application in a browser               | [Browser tests](docs/browser-testing.md)             |
| Tracing and reporting errors                       | [Telemetry and errors](docs/telemetry-and-errors.md) |
| Adopting the generated client                      | [ADOPTION](docs/ADOPTION.md)                         |

## The use cases are the tests

Every use case is a Storybook story run against an in-memory server that answers with the same
criteria engine as sincpro_framework, and each one carries a `play`. The story IS the test:
`make test` runs every story in a real Chrome with vitest (`@storybook/addon-vitest`), awaits its
play and checks its a11y — and the same tests run from Storybook's sidebar («Run tests»). The
plain logic is tested in Node by the same runner. A case the framework cannot do yet shows up
there first.

## Development

```bash
nvm use       # Node 26, from .nvmrc
make init     # pre-commit + yarn install
make test     # vitest: the logic in Node + every use case (story + play) in Chrome
make dev      # Storybook on :6008 — the use cases, «Run tests» in the sidebar
make build
```

Every operation — local or CI — goes through the `Makefile`; run `make` to list the targets.
Working on this repository, human or agent: read [`AGENTS.md`](AGENTS.md) first.

## CI/CD

The workflows in `.github/workflows/` only delegate to the shared `Sincpro-SRL/.github`
pipeline, which calls `make init`, `make verify-format`, `make test`,
`make update-version VERSION=x` and `make publish`.

## License

MIT © Sincpro S.R.L.
