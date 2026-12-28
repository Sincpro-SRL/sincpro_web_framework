# AGENTS.md — working on @sincpro/web-framework

Rules for any agent (or person) changing this package. Read [`MANIFESTO.md`](MANIFESTO.md) for
what this repository is, is not and is going to be, [`docs/PURPOSE.md`](docs/PURPOSE.md) for what
each piece is for, [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for how an application is
built, and [`docs/PATTERNS.md`](docs/PATTERNS.md) for how a piece is shaped — a root and its
parts, when something is a hook, a screen, where a component goes; this file is how to keep it.

## Before you change anything

- **Read `MANIFESTO.md`, then `docs/PURPOSE.md`.** They are the yardstick: a piece that serves
  nothing there does not go in. If you think it should, change the manifesto first and say why.
- **Use the shared words.** Every Sincpro framework speaks one vocabulary, kept in
  @sincpro/client-framework's `docs/UBIQUITOUS_LANGUAGE.md` (`~/dev/sincpro_client_framework`):
  a bounded context — never «domain», «framework» or «module» for one —, Feature,
  ApplicationService, the process, the context, an execution. A new word goes there first.
- **Find the use case.** Every change starts from one, and every use case is a story in
  `stories/` with a `play`. If yours is not there, write the story first; it will fail, and
  that is the point.
- **Look at the real thing.** The model definitions in `stories/support/forge.ts` and
  `forge-openapi.json` are copied from a running forge. When in doubt about what the server
  sends, ask a running service, not memory.
- Run `make dev` and read the existing stories: the piece you are about to write probably
  exists, or its sibling does.

## The premise — keep it

- **Defaults, never cages.** Each piece works at three levels: declarative (`EntityList`),
  hooks (`useListing`), loose pieces (criteria, the client's operations, web-ui). A screen must be able to
  drop any level and keep the one below. Never make a hook depend on a component, or a
  component the only way to reach some state.
- **The backend keeps the rules.** Read what it publishes — `Meta`, form hints, `Preview`,
  `Problem` — and draw it. Never re-implement a rule here, and never invent a contract the
  server does not have (comments, permissions, actions: ask for them in the backend first).
- **Use the stack, do not copy it.** web-ui draws, composer opens and holds the context,
  criteria is the contract. If one of them lacks something, fix it there and say so in
  `docs/ROADMAP.md`; do not grow a second, weaker version here.
- **Web only.** Mobile has its own core in `sincpro_mobile`. Do not generalise for it.
- **Not on the list:** sessions and login, routing, a string-named widget registry, technical
  logs on a record's screen, a general state manager.

## Where things go

| Folder                 | What                                                                                                                                                                    | May import                                                                                 |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `src/core/`            | the screens' plain logic: text of a value, form defaults, lines, trail, `explain`, the cache                                                                            | `@sincpro/criteria`, `@sincpro/client-framework`                                           |
| `src/react/`           | hooks and the provider — state, no drawing                                                                                                                              | `core/`, React, `@sincpro/criteria-react`                                                  |
| `src/web/entity/`      | what a list and a record both need of an entity: its presentation, its actions, its controls and pickers, its records to choose                                         | everything above, web-ui — NOT composer                                                    |
| `src/web/list/`        | a collection: `EntityList`, `EntitySearchBar`, columns, search model; `entityList/`: its parts and a hook per concern, a file each                                      | everything above, web-ui, composer                                                         |
| `src/web/record/`      | one record: fields, facts, relations, picker, commands                                                                                                                  | everything above, web-ui — NOT composer                                                    |
| `src/web/interaction/` | a process of the server, shared: `InteractionScreen` and its parts                                                                                                      | everything above, web-ui — NOT composer                                                    |
| `src/web/board/`       | a dashboard: `Dashboard` — one period over every tile — and its parts                                                                                                   | everything above, web-ui — NOT composer                                                    |
| `src/web/workspace/`   | the composer: views, skin, `useRecordInWorkspace`, `<SincproApp>`; `recordScreen/`: `RecordScreen`'s parts, a file each by what they do                                 | everything above, web-ui, composer                                                         |
| `src/testing/`         | `./testing`: an application's browser tests — people, records by the words on screen                                                                                    | `core/copy`, `@playwright/test`; types of `@sincpro/client-framework` — nothing that draws |
| `stories/`             | the use cases, one scenario per story, with `play`                                                                                                                      | the package's public entry only                                                            |
| `stories/support/`     | fake domains: `ventas` (by hand), `forge` (copied from a real service)                                                                                                  | —                                                                                          |
| `tests/`               | vitest (`model` project, Node) over `core/` and `react/`                                                                                                                | —                                                                                          |
| `tests/browser/`       | Playwright's own runner over `src/testing/`, on a small whole application (`application/`)                                                                              | the package's public entries                                                               |
| `docs/`                | one page per component (`README.md` is the index, `documentation.md` the template), `PURPOSE.md`, `ROADMAP.md`, `ADOPTION.md`, `ARCHITECTURE.md`, `PATTERNS.md`, `prd/` | —                                                                                          |

## Hard rules (the build enforces them)

- **Levels do not climb** (`make doctor`): `core/` imports no React, no DOM, no UI and touches
  no `window`/`document`; `react/` imports no `react-dom` and no `@sincpro/web-ui`; `web/record/`, `web/board/` and `web/interaction/` import no composer (a form, a board and a process work outside a workspace). Nothing in `src/` imports `node:`,
  and @sincpro/client-framework is imported by its public entry only, never a path inside it.
- **Nor do the folders of `web/`, and nothing goes round in a circle** (`tests/architecture.test.ts`,
  types included): `entity`, `list`, `record`, `board`, `interaction`, `workspace`, each importing only
  the ones before it. What two of them need goes DOWN, to `web/entity/`. A piece that opens one from
  further on — a picker's chooser is a whole list — loads it when it opens (web-ui's `lazyComponent`).
- **An assertion never silences the compiler** (eslint, in `src/`): no `as unknown as` — type what is
  built, or say in an `eslint-disable` why it cannot be. A type is imported and re-exported as one
  (`import type {…}`): with `verbatimModuleSyntax`, `import { type X }` still loads the module.
- **A name has one door, its folder's `index.ts`, and no value goes untyped** (eslint, in `src/`): no
  other module re-exports one; an `any` — what `JSON.parse`, `Array.isArray` or a loose `Map` answers —
  is given its type where it comes in; a promise nobody waits for says so (`void`).
- **Built for millions.** Never filter, order, count or group on the page; never grow a page
  without a ceiling (`pages` is the default paging); never fetch a whole table to search it.
  A new collection piece proves it on story 15's 200 000 rows.
- **Self-imports, no extensions.** Inside `src/`, import `@sincpro/web-framework/<path>` —
  never a relative path, never `.ts`/`.tsx` (`make doctor`).
- **No copy in components.** Every word the framework writes comes from the copy table
  (`frameworkCopy()`); a new one goes into `ENGLISH_FRAMEWORK_COPY` and
  `SPANISH_FRAMEWORK_COPY` together. Words about the domain come from the model (`labelOf`,
  `choiceLabelOf`), never from a dictionary written here.
- **Tokens only** for the little styling that exists: web-ui's classes (`text-meta`,
  `text-muted`), no arbitrary values, no hex. A screen that needs styling needs a web-ui piece.
- **Client boundary.** A module with hooks or context starts with `"use client";`. Pure logic
  stays without it.
- **Public means exported from its folder's `index.ts`**, and the root entry re-exports the
  three folders.

## Conventions

- **Everything in English** — code, identifiers, comments, `docs/`, file names: this package is
  open source. Spanish only in the stories' prose (titles, on-screen text, descriptions) and in
  `SPANISH_FRAMEWORK_COPY`. Comments explain _why_; the `Context:` blocks at the top of files are
  the design record — keep them true.
- A change ships with a test that fails without it: a test in `tests/` for logic, a story with a
  `play` for a use case.
- Measure before claiming speed: say the number and how it was taken (see `ROADMAP.md`).
- Write what you found in `docs/ROADMAP.md` — a gap in criteria, web-ui, composer or the backend
  is as valuable as the code that works around it.
- **An `undefined` prop is an absent prop.** Write `detail={item.detail}`, never
  `{...(item.detail === undefined ? {} : { detail: item.detail })}`: no repository here turns
  on `exactOptionalPropertyTypes`, destructuring defaults apply on `undefined`, and React Aria's
  `mergeProps` keeps the other value when one is `undefined`. A spread also hides a prop the
  component does not take — two were found that way (a `title` on React Aria's `Tag`, and a
  `loadModel` the criteria builder dropped). A conditional spread is right only after a
  `{...rest}` that can carry the same key, and in a DATA object read by its keys. Lint keeps it
  (`sincpro/undefined-is-absent`, in `eslint.config.js`) and `--fix` writes it.
- **A piece explains itself where an editor shows it**: on the function or the component, not on the
  first type of its file, and each prop says what it is. The props of a generic component have a
  name exported beside it (`EntityPickerProps`), and those of a generic part too
  (`RecordRelatedProps`), as `ComponentProps<typeof EntityPicker>` loses the record's type:
  `tests/apiStandards.test.ts` keeps it.
- **A root that mounts another hands on whole what it does not read itself**: `SincproAppProps` is the
  provider's and its own. Listed one by one, two of the provider's never reached an application
  (`savedViews`, `notices`).

## Known traps

- **web-ui's `Record.*` and `List.*` are slot trees.** A slot wrapped in a component of ours is
  not found. That is why `factsOf`/`columnsOf` return PROPS, and why a part of `RecordScreen`
  that becomes a slot — and of `EntityList` — is a MARK the root resolves (`web/parts.tsx`), never
  a component that draws it; do not «simplify» either into wrapper components.
- **An `<Action>` is NOT a part: it registers.** It is a real component — wrapped, with hooks,
  under a condition — rendered in a hidden host under its scope's context, where it registers its
  latest props; the root reads them as data in document order (its hidden mark, as Radix orders a
  collection) and draws them with web-ui. Its functions are read when they run: an inline `run`
  redraws nothing; a changed label, look or `when`/`disabled` over the subjects on screen does.
  Registration is a layout effect: nothing registers on a server render. Do not turn it into a
  part (it would lose wrapping and hooks), nor read it from `children` (same).
- **What another bounded context adds is drawn by the root, each piece alone** (`recordPoint`,
  `web/workspace/recordScreen/added.tsx`): blocks where `RecordScreen.Added` is — an ordinary
  component, not a mark —, `<Action>`s in a scope of their own (`RecordScreen.Added`), so an id a
  context repeats is not the screen's error. A `key` of the entity is the place: never ask the owner
  to export one.
- **A block is about the record around it, never about the screen.** A part drawn inside a record's
  screen, a screen about several (`AggregatesScreen`) or a page with only an `AggregatesProvider` reads
  `useBlocksState` / `screenPart`; one that needs a single record is a `recordPart`, and says so where
  there is none. Never read the workspace in a block, nor assume a dock (`offerInDock` may be `null`).
- **`useAggregates` saves each aggregate by itself, in order.** Do not make it look like a transaction:
  all or nothing is one Command of the backend (`store`). Whatever it awaits, it asks after it whether
  the opening is still the same one (`opening`): what a save left is of the sale it stored, never of the
  one opened meanwhile. Change it with `AGGREGATES_SEEDS=60` in `tests/aggregatesAtRandom.test.tsx`.
- **Never await inside `act` a save that creates**: it waits for the created record to be on screen, and
  React draws nothing until the `act` ends.
- **A contribution adds, a region replaces.** A root whose top-level children are all
  contributions (`kind: "contribution"`, or `Actions` with children) draws its default tree with
  them; a region written means the whole tree is the one written.
- **A Storybook decorator renders `<Story />`, never `Story()`** — calling it runs the story's
  hooks outside the decorator's provider.
- **The story IS the test.** `make test` runs every story through vitest in Chrome
  (`@storybook/addon-vitest`) and awaits its `play`; do not add a second runner or a test that
  repeats a story. Write a test in `tests/` only for logic that has no screen. Prove a new play
  can fail before trusting it passes. (A hand-written puppeteer smoke used to stop listening
  350 ms after the page went quiet and let three failing plays pass — that is why it is gone.)
- **Typed criteria refuse unknown fields at compile time**, which is right for code and wrong
  for a reading that came from a URL or a saved filter: those are read untyped.
- **The model definition is the contract's, never a read's.** An answer carries only
  `model_version`; a generated entity carries its model (`meta`), the provider starts its store
  with its entities' (`modelsOf`), and a screen reads `knownModelOf(metas, entity)` — the store's,
  else the entity's —, never `metas.get(entity.key)` alone. `metas` only replaces one. No reading
  asks the server for one — a page read to learn a model learned nothing. ⌘K reads the view's
  `meta`, else the workspace's store (`WorkspaceModels`), else its entity's. A story's models are its
  tables' (`metasOfTables`, `stories/support/entidad.ts`), as an app's are its contract's.
- **`EntityList` keeps `cells` and `editable` stable by itself** (by their fields): a screen
  writes them inline, closing over state. A new prop with functions does the same — never «memoise
  it» in its doc.
- **Nothing that asks in a popover or a window opens the workspace's chooser**: wrap it in
  `OwnChooser` (`AskFields`, a cell's editor, a line). «Buscar más…» opened a composer modal
  behind an inert layer, and the answer landed nowhere; every story passed, none had an opening.
- **A person's saved views are written over what is kept now** (`useSavedViews`' `write` reads
  first): the set goes whole, and another tab may have saved one.
- **web-ui's search bar is a `combobox` «Buscar» and its suggestions are `option`s** (1.4). The
  loose box (`search="box"`, `SearchField`) is still a `searchbox`. Never find either as «the
  first textbox»: the first textbox moves when a piece changes role.
- **A chip of the bar is read by its `title`** (web-ui 2.14): it is drawn in parts —
  `campo · comparación · valor` —, so «Cliente: Globex Bolivia» is no element's text. And
  Backspace on the empty bar MARKS the last chip; a second one removes it.
- **The ways OUT of a record's state are said once, with its entity** (`presented(entity, { exits })`),
  and never its stages: the list's figures, the bar, `NextStage` and `NextStageTag` read it through
  `wayOf`, and a stage the backend adds appears by itself. A screen does not list the stages, nor
  counts them one by one: `useStages` is ONE grouped question. What the next stage
  asks for is read over what is typed; which stage it is and what comes later, over the STORED
  record — else a field leaves «Further on» under the hand that types it.
- **How a record LOOKS is declared with `presented(entity, { option, row, card })`**
  (`web/entity/presentation.ts`), not in `entity()`: `core/` cannot name a React node. Each size
  answers web-ui's PROPS for it, merged over the default (`over`) — a place that draws a record
  of an entity reads `presentationOf(entity)` and applies it, or it is not «everywhere».
- **A part's look is its record's** (`presented(issues, { parts: { runs: { tones, columns } } })`):
  a part has no entity, and declaring one only for its colours turns the relation into a
  `RelatedList` that asks for a route the part does not have. A place that draws a record's parts
  reads `usePartLook` — `RecordLines`, the lines editor and `RecordField`'s read-only page do.
- **An `ask` field written as an object is the entity's field with what it says over it**, key by
  key (`hint`, `initial`, `label`…), never a field that ignores the entity. The record's value
  wins over `initial`; the dialog's title is the label without its «…».
- **web-ui's table draws only the rows in view from 200 on** (1.2, `rowWindow`). Counting `<tr>`
  in a play counts what is drawn, not what the list holds: read the table's `aria-rowcount`
  (story 15's `bodyRows`). Under 200 there is no `aria-rowcount`: every row is drawn, count them.

- **Before saying «the composer lacks X», read its README** (`~/dev/sincpro_web_composer`). What
  an opening carries is already there: `params` (in the reference: survives reload and links —
  a company, a filter, a default), `api.over` (a modal's host record), `pick(…, { question })` and
  `api.choosing` (a chooser knows it is one; on composer main after 1.4.0), `api.context`
  (focused and selection). The global part is `FrameworkProvider`, and what the backend must see
  on every request goes in the process's context (`processContext.set`, sent as
  `sincpro-context`) — never also in the transport's `headers`: a request's own `sincpro-context`
  replaces the transport's. The token and the session's headers stay in `headers`. No second
  store here. An analysis once
  asked composer for all of this because it read only `api.context`.
- **The shape of a command's answer is the application's** (its DTO), not a framework contract:
  a create that answers `{project_id}` under a meta whose identity is `id` is that service's bug
  (sincpro_framework#228, closed). The front reads the identity by `get_id`/`identity`.

- **A server's word points with a JSON pointer, `#/values/lines/1/qty`** (sincpro_framework):
  read it with `pathOf` / `errorsByField` — whole path kept — and place it with `errorAt` /
  `adviceAt`. A warning is `{message, field, path}` (not `text`); a preview answers `states` and
  `warnings` (sincpro_framework 3.28.2 — `fields`/`advice` before). The fake server in
  `stories/support/servidor.ts` must speak the REAL contract: when it spoke its own (`text`,
  `expected`), the stories passed while the real backend drew empty warnings and refused drafts.
- **A relation to one and its key are ONE field with two names** (`fieldAliasesOf`): the model asks
  for `customer_id`, a screen writes `customer`, the server refuses either. Never compare names with
  `===` or `includes`: `isPlaceOf(meta, name, place)` answers it, for a part of an embedded value and
  a line's cell too; hand every name to `errorAt` / `adviceAt`. A wizard that compared them held
  «Next» for a customer already chosen. A field's word is `fieldLabelOf`, never criteria's `labelOf`
  (it knows no paths, and a key with no label is its own name).
- **An edit outside a record's frame says what happened to it with `EditNotices`** (a kept draft, a
  conflict), and what no field on it says with `UnsaidNotices drawn={…}`: a refusal of the whole
  record or of a field nobody draws there. A cell, a wizard or a block that says only its fields'
  refusals looks saved when it is not.
- **Lines travel whole and in order; a new line has NO id** (`core/lines`). Its key lives apart
  (`lineKey`, carried with `sameLine`, matched by position with `linesAnswered`). Never invent a
  per-line command: add, remove, undo and reorder are the screen's. A page of lines is never
  editable — written back whole it deletes what it did not bring (`editableLines`).
- **A `LineItems` callback can run seconds after its render** («Deshacer» in a toast): start from
  the list on screen NOW (a ref), never the render's.

- **The in-memory server answers COPIES.** A row it returns is never the row it keeps — over a
  wire nobody holds the server's object. Returning the same object hid a conflict once: the
  screen's record changed version under it.
- **While a record is dirty, web-ui shows «Guardar / Descartar» IN PLACE of its actions.** A
  play that needs an action must use it before typing.
- **A record opens anywhere the workspace can put it** (`EntityList openTargets`, default
  `targetsFor(api)`): a press is the page, 👁 the peek — `onPeek` WITH `rowClick="open"` (web-ui
  1.5+; without `rowClick` a row click becomes a peek) — and «Abrir en…» (`OpenInMenu`, web-ui's
  own words) the rest, beside the name in the table and on each row. Never only hover icons;
  never a modal from inside a modal. A one2many gets the same through `RecordOpening`.
- **The cuts panel opens in the overlay layer** (web-ui 2.2: filters, grouping, favourites, and
  since 2.7 the builder's door, a button named «Búsqueda avanzada…»): a play finds its controls
  in the page (`within(document.body)`), never in the story's canvas.
- **Nothing of the workspace opens from inside a web-ui `Dialog`.** React Aria makes everything
  outside a modal dialog inert (`ariaHideOutside`, a focus scope), so a composer modal opened from
  it — a chooser, «Buscar más…» — cannot be used. That is why `EntitySearchBar` hands the
  workspace's browser to the bar and not to the builder (story 66).
- **A to-one relation's key column is handed to web-ui's bar without «like»** (`modelOf`).
  sincpro_framework's `identified_by` is the foreign key, a text that takes `like`; web-ui 2.7
  reads a relation whose column takes `like` as one that NAMES the record and compares the typed
  text against it — «globex» on «Cliente» became `customer_id like globex` instead of unfolding
  the customers (story 63). The column stays in the bar's model: a chosen record is compared by
  it.
- **web-ui's search bar reads `facets` only without a `model`**: handed one, it offers a typed
  word in EVERY text field of it. So the bar gets the model with only the facets' text fields
  (`modelOf(meta, locale, texts)`) and the criteria builder the whole one — which fields a person
  types into is the screen's (`facets`), else the search template's, never every text field.
- **An embedded list writes a bar slot only when it says something**: web-ui draws an embedded
  list's bar for any slot written, an empty `List.Pagination` too — and offers «Ordenar» for any
  `sortable`. Inside a record or a panel a list is its rows, and the pager while there is more.
- **An action that needs input names its fields (`ask`)**, read as the entity's fields of that
  name (`askFormOf`); one the entity lacks is described by the action, with `as` for the
  application's control — `widget` takes only the framework's own names.
- **Lists of records search with the BAR** (filters, builder, grouping) — the one2many and the
  «Buscar más…» chooser too. `search="box"` is a screen's explicit choice. With Enter the bar
  takes its FIRST suggestion, which may be a field filter (web-ui): a play picks the literal
  option by name.
- **Each level of a grouping is its own question** (`levelQuestion`, sincpro_framework#391): a
  page of groups of ONE level, `groups_count` beside it, no record (`pagination: { limit: 0 }`).
  The level below is asked when its group opens, with the group's criteria — never all levels in
  one request (the backend pages only the first, the rest came whole). An open group is kept by
  the values of its path, never its criteria: the criteria carries the search.
- **A pivot is folded by the SERVER** (`usePivot`: grouped by both axes, and by the columns
  alone), handed to web-ui as `folded`. Never web-ui's `spec`: it folds the rows IN HAND.
- **Order is a list** (`listing.order: Sort[]`, `orderBy(one | many | null)`), and so is web-ui's
  (1.7: `sort: SortState[]`): the builder, ⇧-click on a header and the sort menu all write the
  same list, whole. A play holds ⇧ with ONE `userEvent.setup()` session — separate calls do not
  share the keyboard.
- **A form's fields go in web-ui's `FormSection`**, never a hand-made column: two columns on a
  page and in a modal, one in a panel or a peek (`api.surface`) — the grid does not narrow by
  itself. A list inside a record not on a page starts as rows (`RecordOpening.narrow`).
- **A picker opens in the workspace by itself.** `EntityPicker` / `EntityTags` read the view's
  `RecordOpening` (given by `entityView`): inside a workspace «Buscar más…» is `api.pick` and the
  chosen opens there — never web-ui's `Dialog` — unless the screen passes `onOpen` /
  `onBrowseAll`. Their chooser CARRIES the cut (`chooserRef(query, scope, archived)` →
  `ListScopeProvider` → `useListing`): a chooser that offers what the picker excludes is a bug.
  The cut is the two parts of a criteria a scope says — its `selection` and its `archived`
  (`chooserScopeOf`) —, so a picker over a trash or an «every record» list offers what it lists. Inside a line the
  lines editor gives an opening without `choose`; `ownChooser` asks for the built-in one.
- **A view written by hand is a `screenView`**, never a bare `ViewSpec`: without it `EntityTags` offers
  no «Buscar más…», `EntityPicker` opens its own window and a related record is a value. A picker inside
  a web-ui `Dialog` of the screen's own goes in `OwnChooser`.
- **A chooser answers a KEY; the picker reads its record before saying it** (`useLookup().recordsOf`),
  and drops the answer when the person chose again meanwhile. Say it late, never without its record.
- **A new record of an entity with `edit`, keyed by `id`, gets its id HERE** (`newEntityId`, a
  UUID v7 as 32 hex, sincpro_framework's format): its draft and its save go through the `Edit`
  route under it. Without `edit` no id is sent — a `create` DTO is the application's.
- **A stored record's `Edit` carries what changed, never the record whole** (`editedOf`): a
  relation read as a page and written back is refused (it would remove what the page did not
  bring), and up to sincpro_framework 3.36 so was any field the framework writes (3.37 leaves
  that echo out). The server puts the edit over what it stored and the caller's draft. The fake
  server reads `values` as the real `Edit` does (`applied` in `stories/support/servidor.ts`):
  when it filtered them by `changed`, stories passed while a stored record could not be edited
  against the real backend. Its `Preview` starts from the stored record too: when it decided over
  the sent values alone, typing a note hid the card's reference of an invoice paid by card.
- **An archived record is out of every reading but the trash** (sincpro_framework 3.37,
  `ArchivableMixin`): the trash is the entity's own list asking `archived: "only"` (`trashOf`,
  sincpro_framework 3.52), never a route of its own; a read by identity finds an archived record.
  A fake server must apply the same rule — `archived`, else a selection naming `archived_at`
  (story 53's transport) — or a story passes while the real list still shows them.
- **web-ui's `Picker` offers «see all…» only while it holds rows it does not draw** — never when
  given `onLoadMore`. `EntityPicker` does not pass it, so the chooser (the server search) is
  always reachable.
- **Inside a web-ui `Dialog` a `SearchField` is not exposed as `searchbox`**: a play finds it by
  its label.
- **The composer has no look of its own to rely on** (1.0): it ships a minimal one. What reads as
  web-ui comes from `webUiSkin`; a new composer part to dress goes there, never as CSS overrides
  of `sc-*` classes.
- **web-ui's `List` swaps its body for a skeleton while `state.loading`.** `EntityList` says
  `loading` only on the FIRST reading: refining keeps the rows on screen until the server
  answers. Passing every reading's status made the rows vanish under the pointer, and a play
  that clicked one failed on a slower CI only.
- **A window, a dialog or a popover animates in: never ask once whether something in it is
  visible.** It is in the document before it is shown, and on a loaded runner a single
  `expect(…).toBeVisible()` lands on its first frame (opacity 0) and fails at once — stories 09,
  29 and 30 did, in full runs only. Wait for it: `await waitFor(() => expect(…).toBeVisible())`.
- **A play leaves the field (`userEvent.tab()`) before what it typed in goes away.** user-event
  dispatches a `change` when a field it typed in loses the focus; removed by React with the focus in
  it, that lands inside the commit («Should not already be working») and React stops for good: every
  later play of the file fails on an empty screen. No browser does it: a save by the keyboard from
  inside the field is right (story 125).
- **A long play runs out of time before it fails an assertion.** A story is one scenario; a play
  that walks ten (search, open, edit, save, a modal, its rows…) passes alone and times out under
  load. Split it.
- **`./testing` runs in Node, in Playwright's runner.** It imports nothing that draws: web-ui and the
  composer load stylesheets there and fail. That is why web-ui's «Save» and «Close», and the
  composer's address of a page, are written in it — `tests/browser/` runs them against the real ones.
  A change to how a field, an action's window or the lifecycle is drawn is proved there too
  (`make test-browser`): applications' tests stand on those names.
- **Telemetry and error reporting are optional entries** (`./telemetry`, `./telemetry/server`,
  `./errors`): nothing else imports them (`make doctor`), their SDKs are optional peers loaded
  with `import()`, and without them — or if they fail to load — use cases run untraced and
  nothing breaks. They build what the application asks for from its own settings; an
  application may hand its own tracer or reporter to `configureProcess` instead.
- **A server that renders is one process with several realms** (Next: instrumentation, Server
  Components, the server render of Client Components — each its own copy of this package and of
  client-framework). What is per process goes on `globalThis`, as OpenTelemetry's provider does
  (`registerServerTracing`); `configureProcess` is per realm, once (`configureServerProcess`,
  never in a browser). A server piece never imports React or the root entry: `prefetchQueries` is
  `core/`'s, the server's telemetry `./telemetry/server` — the root loads only through a bundler.
- **What a screen reads and writes is a use case of `screens`, and a change of context reads
  again — never starts over.** `FrameworkProvider` reads and writes through `screensOperations`
  (each call traced, with the context, reported when it failed); the operations stay the same
  ones. When the process's context changes, a reading re-reads its own question
  (`useFramework().context` in its effect, `reading.reload()` for a list) and a record being
  edited keeps what was typed. Giving the screens new operations instead started every reading
  over: a list lost its filter and page, a record its edits. In a play with a `memoryTracer`,
  the `screens/…` spans are there too — filter by name, never take `spans[0]` blindly.
- **A play waits up to 5 s** (`configure({ asyncUtilTimeout })` in `.storybook/preview.ts`).
  On the CI runner every story file shares one Chrome, and a 250 ms fake-server timer can take
  over a second: with Testing Library's default (1 s) plays failed there and never locally.
  Do not lower it; a play that needs a deadline measures it itself.
- **`reload()` may be answered from the cache; the change feed never is.** Inside `SincproApp` an
  answer is kept 30 s, so asking the same question again reads memory. What must reach the server
  says on `useFramework().changes` that the entities may have changed, as `useAutoReload` does.
  A new reading hook calls `useWrites(entity)`: that is also how it joins the `ReadingsBoundary`
  around it and is read again with its screen (story 114).
- **An answer never erases what was typed while it was on its way** (`useRecord`, `core/typed.ts`).
  ANY Command that names the record reads it again — asking for an upload id is one —, and a person,
  or the upload itself, writes meanwhile. After the caller's OWN save it is never a conflict: what
  was typed since goes over the answer, and a new line takes the id the server gave it (sent again
  without one it is stored twice). No preview is asked while a save travels; `saving` lasts until
  the record is read back. A story that types before the reading or after it does not see any of it:
  hold the answers back with `compuerta()` (`stories/support/compuerta.ts`), as stories 31, 108 and
  118 do.
- **What `useRecord` holds belongs to an `Opening`** — one record opened in the hook: its entity, its
  id, what a new one started with. Every answer checks `isOpen()` before it touches the state, and
  another record starts from nothing while rendering. A new `await` in that hook without the check
  is a save of one record landing on the next one. Read what is on the form from the refs
  (`typedNow`, `computedNow`, `opening.shown`) after an `await`, never from the render.
- **A change to `useRecord` goes through `tests/recordAtRandom.test.tsx`**: hundreds of sequences of
  gestures and late answers, the same ones every time, against four rules (nothing typed is lost,
  nobody is written over unseen, at rest nothing hangs, a person alone has no conflict). Before
  handing one back run many more — `RECORD_SEQUENCES=2000 npx vitest run --project model
tests/recordAtRandom.test.tsx` — and one that fails alone, with `RECORD_SEED=<its number>
RECORD_SEQUENCES=1`.
- **A list is `ListingSession` and its groups `GroupsSession`** (`core/`); `useListing` and `useGroups`
  only draw them. The entity, its input and the scope are the session's: when one changes it is another
  session, made from the one before (`after`) — from the scope alone, the bar said a filter the rows
  did not have. Other `operations` are `given` to the same one, which reads again: never a new source.
- **A `page` read on a server is of the scope it was read for.** The screen hands the same one for as
  long as it lives: a session takes it only when it is not the one the session before was handed.
- **`listing.text` is what is typed; `narrowing.text` is what was asked.** Whatever derives a
  question — groups, stages, a pivot — reads the second, or it asks once per letter.
- **A cursor belongs to one question.** What `useGroups` holds of a group remembers the bucket it was
  read `of`: with another bucket there is nothing to add to it, it is read whole. And a reading asked
  «again» takes the place of the one on its way (`awaited`): skipped because «one is already being
  read», the group stayed with the search of before. A closed group forgets what was on its way too.
- **A change to `useListing`, `useGroups` or `useSelection` goes through
  `tests/listingAtRandom.test.tsx` and `tests/groupsAtRandom.test.tsx`**, as `useRecord` does through
  its own: `LISTING_SEQUENCES=2000`, and `LISTING_SEED=<its number> LISTING_SEQUENCES=1` for one that
  fails. What must hold is worked out from the rows and the gestures, never from the hook.
- **A failure does not say whether it was a reading; who asked does.** The provider marks what a
  Query fails with (`withRepeatableReadings`, `core/repeatable.ts`), so with the network down a
  reading offers «Retry» and a write does not (`explain`). A piece that reads outside the provider's
  `operations` marks its own (`markRepeatable`), or it leaves the person with nothing to press.
- **user-event fires `change` when a focused field leaves the document**, in the middle of React's
  commit, and React stops there («Should not already be working»). A play that makes a form go away
  — a failed reading — leaves the field first (`{Tab}`).
- **Not every 409 is «somebody was first».** sincpro_framework answers it for a receipt used twice, a
  step not allowed and a turn that is taken too: `InteractionScreen` says it only when the state moved.
- **Reading the same record again keeps it on screen** (`useRecord`): after a save or a
  `reload()` the record stays until the answer; only another id starts as «loading». A record
  that blinked through a skeleton lost its focus and the click that landed then.
- **A file half way is unsaved work, of one edit.** A control says it with `edit.hold(work, name)`
  (on its way) and `edit.notSent(name, is)` (did not get there); leaving, paging and «save and new»
  read `edit.unsaved`, never `edit.dirty` alone; and what a control keeps beside its value is keyed
  by `edit.key`, never by the record's id — a person may be typing it. After the screen did
  something, `reading.refresh()`; `reload()` in a conflict drops what was typed (story 127).
- **A timer asks with what is known when it ends, never with the render that armed it**
  (`ListingSession`'s typing pause). The pause armed before the model arrived used to ask with a refine
  that had no model — unfiltered — after the right question had gone out: on a slow network the list
  ignored what was typed. Story `09 · EscribirAntesDeQueLlegueElModelo` pins the timing.
- **A one2many is a block: `FormSection title`, never a web-ui `Field`.** Every control inside a
  `Field` reads its id and label (`useFieldIds`): the cells of the lines and the related list's
  search bar all took the same id and the relation's name.
- **`aria-label` only where nothing names the control** (`FieldControl.standalone`, a cell): inside
  a `Field` React Aria reads both and the name doubles («Precio Precio»).
- **Where a line is written is ONE decision, `addingOf`**: the table when every column a person
  writes fits a cell and nothing required has none, the dialog otherwise — never force «inline». A
  many2one fits only when its entity is declared, and it resolves by the entity's `aggregate` or its
  meta already read: declare `aggregate` in `entity()` or preload the meta, or the line falls to the
  dialog.
- **A field of a form is drawn by ONE function, `fieldByKind`** (`web/record/recordField`), over what
  holds it (`FieldsHolder`): a record's form and a line's dialog. What only a record has — its
  lines, a related list, a file sent apart — is `RecordField`'s. The dialog had a chain of its own
  and drew a photo as «[object Object]» in a text box, where a letter replaced it.
- **What a value is edited with is read by `valueModelOf`**, whole — type, widget, choices, currency
  — and handed to `ValueControl`: a form, a cell, what an action asks. Read apart they disagreed.
- **What a handler reads of the last draw goes through `useLatest`**, never a ref written in the middle
  of a draw; **what writes a list it does not hold uses `useLatestWriter`**: a callback runs seconds
  after its draw («Undo»), and two writes of one gesture start from the same draw without it.
- **A root reads its tree in ONE pure function** (`readRecordScreen`, `readEntityList`, a file `written.tsx`
  beside its parts), and a tree that writes nothing once its conditions are read is the default. Reading
  `children === undefined` for «nothing written» left a blank record where the only part was
  `{sendsMail && …}`.
- **web-ui's `LineItems` draws `value` unless the column has `cell`** — `text` is only what its
  search reads. Give `cell` the model's text.
- **The contract's `widget` is read only for the framework's own names** (`textarea` today, in
  `controlFor`). A widget an application registers is drawn with `as`: never a registry of
  strings here. A hand-written model says it with the field's own options:
  `field.text({ widget: "textarea" })` (story 49).
- **Every level has its way in** (`RecordField as` / `lines` / `list`, `EntityList cells` /
  `faces`, `RecordLinesEditor look`): a new default piece ships with the prop that replaces it.
  A screen's face goes in as web-ui's `List.Present` written straight into `List` — a slot.
- **A `datetime` is an instant; a `date` is a day.** The instant is read and typed on the wall
  clock of the zone the app installs — never the browser's when one was given; a day is never
  converted. The conversions (`installTimeZone`, `wallTimeOf`, `instantOf`, `dayOf`) are
  @sincpro/client-framework's — every platform needs them — imported from there and never
  re-exported here; `FrameworkProvider timeZone` installs the zone THERE. A test that installs a
  zone puts it back (`afterEach(() => installTimeZone(undefined))`).
- **A custom record view passes `resource` to `useRecord`, not `resource.id`**: a new record
  opened with `newRef(values)` («Agregar» on a one2many) starts with those values only that way.
- **A record's editing is `RecordSession`** (`core/recordSession.ts`), and `useRecord` only draws it:
  what a reading, a save, a draft or a discard does to the record is written THERE, and tested without
  React. Another record is another session. A save that waits — for a file, for a preview — or travels
  is the ONE save there is: asking again answers it, never a second one from the same version.
- **`useHistory`, not `useActivity`**: web-ui already exports `useActivity` (the panel's open
  state). Do not shadow a name of the stack.
- **No screen names a route.** A screen calls an entity's operation (`entity.operations.edit`,
  `commands.send`); the record's key goes in the field its operation's `targets` name
  (`targeted`, `callFor`), and what else the operation needs comes from the record on screen
  (`withTargetsOf`). Where it travels — a path, a query, JSON-RPC params — is the wire adapter's
  (`restOperations`), never a hand-built path.
- **A generated entity's Commands are checked only when no type argument is written.** Its
  operations carry their input and answer (`Operation<I, O>`); `useCommand(issues, "send")` infers
  the operations and the name. `useCommand<Issue, Answer>(…)` falls back to the loose default
  (TypeScript never infers part of a list), so a screen that wants the check writes none.
- **A Command executed on a gesture is `useServiceCommand`; a Command that reads is
  `useServiceQuery`.** Both take the bounded context and the Command, never a function around it:
  `useServiceCommand(boundedContext, CommandX)` then `execute(new CommandX(…))` — the class types
  the Response —, and `useServiceQuery(boundedContext, new CommandX(…))`. A command never runs on
  mount and follows nothing; a query is keyed by its bounded context, its Command's identity and
  its values (`queryKeyOf`), cached and shared by the provider (`QueryCache`), fetched again when
  invalidated — another context, a followed write, `refetch()` —, and never shows another key's
  Response. Who is signed in is the application's, not the process's context: it clears the
  cache when another person signs in or out (`useQueryCache().clear()`), so a query that names
  nobody («my orders») never shows the last person's Response. The names are the known ones
  (query, command, cache, prefetch, hydrate): no word of our own where the industry has one.
- **A bounded context, its services, the process and the context are @sincpro/client-framework's**
  (`BoundedContext`, `servicesWith`, `configureProcess`, `processContext`): a screen runs a use
  case with `useServiceCommand(projectBoundedContext, CommandCloseIssue)` and
  reads the context with `useContextValues(level)` — never
  a second store of the context here, never a wrapper that calls a service outside its bounded
  context (it would skip the trace). The process is global: a story that needs its own tracer
  calls `configureProcess` at the start of its `play`.
- **The transport, the entity and the generator are @sincpro/client-framework's.** Import them
  from there, never re-export them here (`tests/index.test.ts` pins it): one door, or two versions
  meet in one screen. `stories/support/imports-contract/` is a service of sincpro_framework we wrote,
  its contract and its client: story 117 runs on it (`!test`: it needs the service up; run it after
  touching uploads, edits or stages). `stories/support/forge-contract/` holds forge's contracts and what that
  generator writes from them (by layer: `<context>/domain/generated`, `<context>/adapters/generated`),
  out of prettier and eslint; story 40 runs on them. After upgrading @sincpro/client-framework,
  run `make codegen-fixtures` and read the diff — skipping it once left 1.9's flat files under 1.11.
- **A `DELETE`'s fields travel in its query string** (client-framework 1.12): sincpro_framework
  reads a `DELETE` from its URL and refuses a field in its body. `memoryTransport` hands them to
  `handle` as the body, so a fake answers a `Delete` from `body` — and returns `null` for «done»:
  `undefined` reads as a failure in `ActionButton` / `useServiceCommand`.
- **The cache forwards a call's own options** (`OperationOptions`): `cachedOperations` hands
  them down and keeps answers by the question alone — operation and input —; the headers are a
  use case's trace.
- **A Command's record goes where its operation names it** (`targets`, `targeted`):
  `run(id, body)` writes the id in that field, whether the wire puts it in a path
  (`/issues/{issue_id}/messages`) or a body (`project_id`).
- **In a record every field comes but a related one** (the generator's `optional`): a
  model's contract lists as required only what has no default — in forge, nothing —, while the
  server writes the whole record. A relation comes only when the read expands it.
- **A key alone is a relation with `held: false`** (`relationFieldOf`): `EntityID[Tenant]` has no
  relation field beside it, so `relation` IS the key. Never write the chosen record beside it —
  the lines editor did (`{ [key]: id, [relation]: chosen }`) and the record went INTO the key.
  Its name is asked once by key (`useNameOf`) — in a table too: a column that holds a key reads
  its record's name (`columns.tsx`), the page's keys in one request per entity.
- **A list under a record takes the record's key beside its criteria** (a listing's `params`,
  `readPage(…, { input })`): its search names another model in its `targets`, so it is never
  searched alone — no name book, no ⌘K, no chooser of several without the key.
- **The cache keeps only what a write can make old**: a Query of an entity. A Query of none
  (`/me`, the context's own) and an answer of bytes (an export) pass through.
- **`presented` keeps an entity's typed operations** (`Presented<T, O>`). A helper that takes an
  entity and returns `Entity<T>` silently turns a generated entity loose.
- **A record of an entity with no `edit` is read only, whole** (`Editing.writable`): a story that
  types into a record must declare an `edit` on its entity, even if it never saves. Every save,
  draft, discard goes through that one operation as sincpro_framework's `Edit`
  (`{ id, values, changed, version, origin_version, action }`): a story's fake server reads
  `values`, never a flat body. «Agregar» on a relation follows the relation's hint, never the
  parent's writability.
- **web-ui's `totals` goes on `List.Table`**, as `rowActions` does: on the root `List` it is
  dropped in silence and no foot is drawn.
- **A grouped `Search` answers `groups` beside its records, on the same route**
  (sincpro_framework 3.37.1; criteria reads them by name): the REST wire in
  `stories/support/rest.ts` writes them first, as the backend does. When it wrote the groups in
  the records' place, «group by» passed every story and read nothing from the real backend.
- **The provider puts its `locale` in the process's context as `lang`**: a play that checks the
  exact `sincpro-context` starts from `configureProcess()`, or it reads the language too.
- **A refusal is headed by its `kind` in the copy's words** (`explain`): what happened travels in
  the problem's `detail`. A fake that puts it in `title` draws a heading nobody sees.
- **A screen rendered on a server and hydrated is proved with StrictMode at the ROOT** (story 70):
  React mounts twice only what StrictMode wraps from the root, so one inside the page never shows
  a second read on mount. An attribute that differs is only a console error (React 19,
  development), not `onRecoverableError`: listen to both. And the provider gets `timeZone` and
  `locale` — without them an instant is written on the host's clock, and a server and a browser
  in different zones draw different HTML. `useRecord` skips the server's read by the question it
  asked, never by «the first effect».
- **The meta store tells nobody when it is filled.** `ListingSession` fills it when an answer lands, just
  before its list is drawn again, so what the same component reads from it is of that answer; a
  component that draws no listing keeps what it read until something else renders it.

- **A file reaches the backend through the APPLICATION's Command** (`FrameworkProvider uploads`):
  sincpro_framework takes no file inside a Command and publishes no route that says which one
  takes a field's file (#364). The framework sends the bytes (`sendFile` → `uploadTo`) and says a
  refusal by its `reason`; asking for the upload id, and what the field holds after, are the
  application's. Without `uploads` a file field is read only.
- **A file goes through the provider's `transport`, never the operations** (`FrameworkProvider
transport`, `uploadTo`): the operations — and their cache — carry no bytes. Without `transport`
  (or `uploads`) a file field is read only. The old route cache rebuilt the transport and dropped
  `upload` — behind `SincproApp` no file could be sent; keep the two apart.
- **`widget: "html"` is read as sincpro_framework's own name** (`Widget.HTML`, #371, not shipped
  yet), never as an application's registered widget: until the backend names it, an application
  writes it with `presentation(widgets=…)`, or the screen asks with `as={richTextControl}`.
- **Sentry's client hands `beforeSend` no `originalException`** when `captureException` is
  called on the client itself (`sentryReporter`): what depends on the error (its `digest`) is
  added where the error is in hand — a wrapper of the client's `captureException`.

- **`listing.question` is what the rows on screen answer; `listing.searched` is the set.** Of a tree
  the first is one level of it, and a figure, a stage or an export of it speaks of every level:
  they read `searched`. A new piece that counts or adds up over a listing does the same.
- **A branch is read by its own question and its answer may come late**: another order, another
  scope, a write. `useTree` drops an answer nobody waits for and closes what is no longer on screen;
  a branch left open with nothing in hand is «reading» for ever. `tests/treeAtRandom.test.tsx` is
  where that shows, not a story.
- **A record's collection may be `{ items, … }` in `edit.values`** until somebody edits it: read it
  with `relatedOf`, never as an array.
- **A window drawn by a cell bubbles to its row through React**, though the page holds it elsewhere:
  a press inside it opened the record. Whoever opens one from a cell stops the event (`FileShown`).
- **A field is found on the page by `data-field-name`** (web-ui's `Field name`), which `RecordField`
  writes: a control drawn without it is one «take me to it» cannot reach (`RecordScreen.Problems`).
- **A play never changes the page inside `waitFor`**: Testing Library runs it again on every change
  of the page, so one that marks an element never ends, and the whole run hangs with it.

## Before you hand it back

```bash
make verify-format   # eslint --fix + prettier + typecheck + doctor
make test            # with Chrome installed: the logic in Node + every story and its play
make build
```

Never bump `version` in `package.json` — the release pipeline does. Never commit; a person
does.
