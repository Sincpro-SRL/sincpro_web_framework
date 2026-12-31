# @sincpro/web-framework roadmap

How this package is built: **every use case is a Storybook story with its `play`** (`make test`
runs them with vitest in a real Chrome), and every piece of `core/` has its test in `tests/`.
What a case cannot do yet shows up there first, and enters this list.

## One question, one answer (2026-12-28)

`@sincpro/criteria` answers in the browser what the server answers: the days of a filter on the
clock of whoever asks, decimals digit by digit, groups that open on the records they count. Asking
the screens the same questions as the server found nine places where one showed another thing. All
were in the released version, and each has a test that fails without its correction.

- **A total was computed out of what was not there.** A record that came without its lines, or with
  the first page of them, showed its discount alone as its total. A formula says now when the record
  in hand does not hold what it reads, and the server's preview answers that one.
- **A formula read the stored price, not the one on screen** that a preview had just proposed.
- **An answer on its way undid what was computed meanwhile**: it was asked of the form as it was
  before the last change. That change asks again, and the older answer is dropped.
- **Lines answered as a collection** (`{ items, count, cursor }`) were not put in the place of the
  typed ones: only a bare list was.
- **«Today» was the day in Greenwich** in a form's rules, an action's `when` and a row's Commands:
  at 20:00 in La Paz an invoice due that day was already late. It is the day on the clock in use.
- **A rule that asks who is asking broke the whole form.** The browser cannot tell it, so it does
  not hold there, and the server's preview says it.
- **A period of two days lost the last one** over a date and time. A board of «June» goes from the
  1st up to the 1st of July.
- **The filter builder wrote its times in no zone**, and the server reads those in UTC: «since 10:30»
  asked in La Paz brought what there was since 6:30. They travel as instants, and a filter that holds
  one opens in the builder on the clock in use.
- **Two groups that read the same showed the figures of the last** in a crossing: two customers of
  one name are two rows, the second with a number.
- **In client-framework** (sincpro_client_framework#115): `memoryTransport` reads the days of a
  filter on the caller's clock, and a grouped search brings the first records of each group.
- **A day compared with a date and time is the whole day**, from the release of `@sincpro/criteria`
  and of the server that take sincpro_framework#542: «Created = 12/03» finds what was created at any time of that day, and a
  value that says a time is that moment.
- **A server that breaks is told in plain words**: a failed list said the address of its question
  (`500 at /invoices?criteria=…`), and says now what happened and what to do.

## Work that takes several steps (from 2026-12-23)

A record had a screen (`RecordScreen`) and N records had one (`ListScreen`); what is being DONE, an
`Interaction` of the backend, had only its hook. **`InteractionScreen`** (story 115,
[interactions](interactions.md)) is the third, and with it the words are fixed: one, many, doing
([`prd/PRD_06_design.md`](prd/PRD_06_design.md)).

web-ui already drew what these screens need. What this package adds is where the answer comes from,
so that no screen writes a rule.

- **The way of N records** (done, story 116, [stages](stages.md)): `EntityList.Stages` counts how
  many stand in each stage in ONE grouped question, `NextStageTag` says what each lacks,
  `RecordScreen.Stages` draws the bar and what the next stage asks for with its controls. One
  application in production bent a pivot into a single column to count its states in one question;
  another declared the record's stages beside the model ([research](prd/PRD_06_research.md)).
- **The bar was not drawn in a screen written by parts** (2026-12-24, found writing it for an
  application in production): `RecordScreen.Stages` beside a `Rail` was handed to web-ui as it was,
  which looks for it only inside the rail, and nothing said so. The root takes it there now, as it
  does with `Actions`, whatever the rail is.
- **Not done, on purpose: `bulkFieldsOf` / `EntityBulkLoad`.** Two applications in production were
  read before writing it: none loads many records from a screen but one, once, when it starts, and
  that load does more than create rows. It enters when an application asks for it.
- **A file was four text boxes in the default form** (its key, its name, its type and its size):
  `formOf` read it as an embedded value. It is a field with its own control now.
- **The drop zone offered «Cancel» with nothing on its way.** It does while a file is being sent;
  sent and not saved, «Quitar» gives the field back what it held.
- **What was typed while a record was read again was lost** (2026-12-24): a Command on the record —
  asking for an upload is one — reads it again, and the answer erased what had been typed since; so
  did the reading after one's own save. It stays now (`core/typed.ts`, stories 31 and 108), a line
  just stored keeps its id, and «Save» waits until the record is read back. A field somebody else
  wrote meanwhile is left to the save. **Limits:** a list the server answers in another shape than it
  was sent (a line merged, another order) is the server's: what was typed in it that second is lost;
  a `set` kept from before a new record was stored («Undo» in a toast) writes the lines of then,
  without the ids they have now; and two `save()` called by code without waiting are two writes, the
  second one refused — the buttons wait.
- **An answer landed on whatever record was open** (2026-12-24): the hook goes from one record to
  another, and a save, a refusal, a draft or a preview of the first changed the second. What a
  record holds is one `Opening` now, and an answer of another one is dropped (story 118, eleven
  scenes over a service whose answers wait until the play lets them go).
- **The order nobody wrote a scene for** (`tests/recordAtRandom.test.tsx`): gestures and answers in
  any order, by number, so what fails is played again. It found what two reviews had not: a value of
  somebody else's written over when the record was read twice after a save; a conflict that kept a
  failed reading from being tried again; and a draft kept, dropped or read back in another order,
  which ended in a conflict of one person with themselves.
- **The same for the lists, and eleven errors with it** (2026-12-24, `tests/listingAtRandom.test.tsx`,
  `tests/groupsAtRandom.test.tsx`, story 119). All were in the released version. Another scope or a
  renewed session dropped the search, the filter, the order and the page while the bar still showed
  them; «load more» went back to its first page after any write, and after a reading that failed it added a page under rows that were gone; an emptied page said there was
  nothing; the groups and the stages were asked once per letter typed; a group opened while another
  search arrived kept the rows of the search before; «more» in a group asked with the cursor of
  another question; an open group went back to its first page after a write; «all that match» and a
  group chosen whole kept the count of when they were chosen, while the action ran over the ones of
  now; and a group let go around a subgroup already let go was subtracted with it, as a row ticked before its group was counted twice. **Limit:** a group chosen whole that falls
  past the pages of groups read keeps its last count.
- **With the network down a reading had no «Retry»**: a request nobody answered was read as a write
  that may have run, in every list and record. The provider says which calls only read.
- **Tried on a real service** (story 117, `stories/support/imports-contract/`): that is what found it.
  The stories in memory typed before the reading or after it, never during.
- **A refused upload says the application's reason** (story 76): anything but the three reasons of a
  file read as a connection that dropped, and offered the same file again for ever.
- **What a refusal asks to correct is named, together** (done, `RecordScreen.Problems`, story 121):
  one whose `errors` pointed at a field in another tab said «correct the fields named» and named none.
- **Asked of sincpro_framework:** a contract publishes a model's fields by their name, not as they
  were written, so what a stage asks for comes in alphabetical order («Invoice», «Invoice number»).
- **In client-framework** (done, 3.13.1): `field.embedded` took `requiredWhen`, `visibleWhen` and
  `readonlyWhen` and dropped them, so a hand-written model could not ask for a file from a stage on.
  Story 116 says it as any other field does.
- **Needs web-ui 2.34**: `Metrics ordered`, `DropZone value` and `onSendAgain`, and the status bar
  that folds on a phone. `clashes` on the timeline face goes through `EntityTimeline` as it is.
- **Waits for the backend**: whose turn an approval is, the documents a record came from and
  produced, and a batch the server runs in one request (sincpro_framework#185).

## Several aggregates in one view (2026-12-23)

A member and their account were two screens joined by a smart button, each with half of the
answer. `RecordScreen.Aggregate` draws both in one template, opened by either (stories 104 and
105; the rule in PATTERNS §7).

- **The first version put the other record's actions in its block**: a second workflow inside the
  form. They go to the dock now, one call to action for the whole screen; the block keeps
  `BlockActions`, what is beside the workflow.
- **`RecordScreen.Disclosure`** (story 106) is the simple and the advanced mode: folded, lazy,
  remembered, and open by itself when a field in it was refused.
- **Refreshing is the write's word.** A Command that changes two aggregates and names one leaves
  the other's block old. Next, in sincpro_framework: a use case that stores an entity its
  `entity_tags` do not name says so, in its tests at least.
- **Someone else's write** is still not heard by a record or a list (LIVE.md): only this
  process's.

## Saved views (2026-12-23, #183)

- **The panel covered the window it opened.** Every play passed — they find a window under a panel
  as well as over it —, and a photograph showed it. Fixed in web-ui (sincpro_web_ui#136); the play
  now says that nothing of the panel is left.

## Web only (decided 2026-10-31)

This package is the **web** client of sincpro_framework, paired with `@sincpro/web-ui` and
`@sincpro/web-composer`. Mobile (`sincpro_mobile`) has its own core, with REST or gRPC: a generic
package for both platforms would end up lowering the real requirements of each. What is shared is
the contract with the server: `@sincpro/criteria`.

Inside, three folders with one direction (`make doctor`):

| Folder  | Knows about                                   | Rule                                 |
| ------- | --------------------------------------------- | ------------------------------------ |
| `core`  | transport, entity, meta, what text a value is | no React or DOM: tested in Node      |
| `react` | `useListing`, `useRecord`, the provider       | no DOM or web-ui: state, not drawing |
| `web`   | `@sincpro/web-ui`                             | —                                    |

A single entry: `@sincpro/web-framework`.

## Phase 1 — read (done)

| Use case                                     | Story                                      |
| -------------------------------------------- | ------------------------------------------ |
| A list built by naming fields                | `01 · Una lista…`                          |
| A list without naming anything (all scalars) | `01 · …Sin nombrar nada`                   |
| Search with the entity's template            | `02 · Buscar…`                             |
| A record: data, one2many with its real total | `03 · Un registro…`                        |
| From the list to the record and back         | `03 · …De la lista al registro`            |
| No access, does not exist, condition ignored | `04 · Cuando el servidor dice que no`      |
| forge's meta exactly as it arrives today     | `05 · La meta tal como la manda forge hoy` |

Transports: `restTransport` (sincpro_framework REST) and `memoryTransport` (the same criteria
engine, in memory). Hand-written model: `defineMeta` + `field.*`.

## What we found missing

### In other packages

- ~~**`@sincpro/criteria` `restSource`**: it appends `?criteria=` to a route that has its own
  query and sends it as base64url~~ — solved in criteria 0.3.1; `restTransport.list` now
  delegates to it (see «criteria 0.3.1»).
- ~~**`@sincpro/criteria-react` 0.3.0** declares `@sincpro/criteria@^0.1.0` as a peer~~ — solved
  in 0.3.1 (`^0.3.0`).
- **forge does not declare labels**: story 05 shows `display_name` as the header.
- **The meta weighs ~97 KB per response** in forge (even without rows): `useListing` already asks
  for it only on the first page; the framework should serialize it without its default values.
- **sincpro_framework**: `Literal` and `list[...]` types inside a value object arrive as
  `unknown`; a reference to another bounded context (`tenant_id`) does not say what it points to;
  there is no format semantics (email, url, amount); the meta does not say which actions an entity
  has.

### In this package

- **Done after phase 1** (2026-10-31): literal and many2one search (`useLookup`, `EntityPicker`),
  composer (`entityView`, `EntityList` with `api`, published selection), editing (`useRecord` +
  `RecordField` + `dirtyOf`: live hints, preview, version and 409, drafts), commands with dry run
  (`useCommand`, `CommandButton`), history (`useHistory`) and `<SincproApp>`. Stories 08–11.
- **Composer 1.0** (2026-10-31): it no longer depends on web-ui and ships its own skin. This
  package dresses it in web-ui (`webUiSkin`: lucide icons, `Peek`, `Dialog`, `Missing`) and
  `<SincproApp>` uses it by default; `useRecordInWorkspace` uses `setTitle`/`setDirty` so the
  breadcrumb shows the real name and discarding changes asks first.
- **Scale and cache** (2026-10-31): paging by pages with the server's cursor (the default) and a
  ceiling on «load more»; `cachedTransport` with invalidation on write (active in `SincproApp`);
  previews cancelled by the next one; `EntitySearchBar` as a loose piece; table/rows/board views;
  `useRelated`/`RelatedList`; an `EntityPicker` chooser that searches on the server. `web/` split
  into `list/`, `record/`, `workspace/`. Stories 15–16, 200 000 rows.
- **Real scale**: since web-ui 1.2 the table draws only the rows in view from 200 on
  (`rowWindow`); the ceiling and the pages stay, because bringing rows still costs. Grouping on
  the server is already there (see «Grouping» below); measuring (sums, averages per group) still
  has no piece.
- **Phase 2 — edit** (done): `useRecord` with dirty, preview/onchange (the framework's
  `Preview`), `*_when` hints evaluated with `matches`, save/discard, 409 conflict, errors by
  field (`Problem.errors`). `RecordField` with one control per type and `as` to replace it.
- **Phase 3 — act**: `useCommand` with dry-run (`DryRunnable` → `Preview(text, data)`),
  relations that change through commands (share/revoke), history (`/<ctx>-events`).
- **Phase 4 — relations and composer** (partly done): `entityView` gives the entity to composer
  (list, record, ⌘K through `LiteralSearch`); `EntityList` with `api` opens and sets the
  breadcrumbs; `EntityPicker` is the many2one. Missing: publishing the selection (`api.select`),
  `api.pick` from the picker in a story, and backlinks between bounded contexts.
- **Phase 5 — dashboards** (#30): ~~one filter row over N readings bound to entities~~ —
  `Dashboard` holds ONE period (a server-named `dynamic.period` or two days) and gives it to its
  tiles by context; each tile names the date it is cut on (`over`) and reads with the server's
  count or crossing (`Dashboard.Count`, `Dashboard.Chart`); `useBoardListing`, `useBoardPeriod`
  and `boardStateOf` for a tile of the application's own. One state per tile: a refused one says
  so in its place (story 90, which fails when the period is not cut). Open: a second dimension
  (a branch, a company) beside the period — the process's context already carries a company —,
  a list tile, and the period in a window's `params` (`period`/`onPeriodChange` are there for
  it). A board's figure of a SUM (not a count) waits for an aggregate without groups in
  criteria: today it is a crossing with one row.
- **Wizards**: ~~a flow over one entity, by hand over `StepFlow`~~ — `Wizard` is ONE record
  (`useRecord`: its draft, preview and refusals) filled in steps; `Wizard.Step fields` is a mark
  resolved into web-ui's `StepFlow.Step` slot, blocked by the model's missing fields and the
  server's errors, the last step naming what finishing does; a refusal takes the flow back to the
  step that holds the field, including a refused cell under a lines field (story 91). Found on the way: a refused field kept its message after
  it was corrected — every record screen showed it until the next save, and a wizard stayed
  blocked. `useRecord` now drops the refusal's word on a field once it is written again. Open: a
  step that is a choice (no field: «individual or company»), and the step in a window's `params`
  (`step`/`onStepChange` are there for it).
- ~~**web-ui `Record`** without `Record.Actions` remounted its sheet when `dirty` appeared~~ —
  solved in web-ui (`RecordHeader`: `dirty` no longer decides the sheet). Checked by taking
  `Record.Actions` out of `12 · Un formulario…`: typing «Llamar antes» does not lose focus. The
  trap left `AGENTS.md`.
- **web-ui `Picker`** (solved in web-ui 1.0: see «Composer 1.4 and web-ui 1.0») offered «ver
  todos…» only when it held rows it does not draw (and never if it receives `onLoadMore`): it
  cannot say «there is more on the server». `EntityPicker` does not pass it `onLoadMore` so the
  chooser is always at hand; an explicit `browsable` is web-ui's.
- **web-ui `Picker`** filters only what it already loaded and does not know how to ask for more
  by text: `EntityPicker` narrows the loaded page, «load more» brings the next one and «search
  everything» opens the list. A `Picker` that searches on the server is web-ui's.
- **web-ui `SearchBar`**: its field has `choices` but not the word of each, so the bar offers
  «paid» where the cell says «Pagada»; and it offers «Estado es Globex» with a value the enum
  does not have. The two accessibility gaps the `play`s found (the unnamed input with a chip set
  and the panel button that said «1») were closed by web-ui 1.2: `06 · Filtrar` already finds
  them by name.
- **Search by a field of another aggregate** («customer is called Globex»): criteria compares
  only own fields. The entity has to publish the field (`customer_name`) or its search template
  has to include it; it is not solved on the client.
- **Sorting**: `orderBy` asks the server for the order; a case that verifies it is missing.

## The forge console migrated (2026-10-31)

The success criterion of `PURPOSE.md`: forge's console (`~/dev/sincpro_forge/web`) migrated to
0.1.0 with composer 1.0. `forge_client.ts`, `forge_context.tsx`, `collection.tsx`, `model.ts`,
`history.ts` and `views.tsx` disappeared; `records.ts` was left with two wire types and
`tenant_select.tsx` stayed (gap 2). `web/src` went from 3 049 to 2 195 lines. Tested against a
running forge, as admin and as a tenant user: list, search, sort (reaches the server), peek, ⌘K,
share, revoke, issue a token and history.

What could not be replaced, with its owner:

| #   | Gap                                                                                                                                                                                                                                                                                      | Owner                         |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| 1   | ~~`commands` only fills `{id}`~~: **solved** — any other `{key}` of the route comes from the body field with that name (`pathFor`), as sincpro_framework reads it. `POST /projects/{id}/shares/{tenant_id}/revoke` goes through `CommandButton`                                          | web-framework                 |
| 2   | ~~`EntityPicker` without a «none» option or `exclude`~~: **solved** — `none` (choosing nothing, which answers `""`) and `exclude` (the keys the server leaves out, `not in`; also in `useLookup`). `TenantSelect` can now leave forge                                                    | web-framework                 |
| 3   | ~~`entityView` covers list and record, not create~~: **solved** with `create` and `newRef()` (see «Lifecycle and operation»)                                                                                                                                                             | web-framework                 |
| 4   | Permissions: `caller === "admin"` decides views and pages; `useHistory` asks for the history even if whoever is looking cannot read it (forge answers 403 and the view omits it: one lost request per record). Permissions and groups are business, outside the framework (`PURPOSE.md`) | forge                         |
| 5   | Labels: `project` and part of `auth` already declare them (backend uncommitted), but `id`, `created_at` and the `choice_labels` of `Role` («member») do not. The UI does not cover for them                                                                                              | forge backend                 |
| 6   | ~~`<SincproApp>` owns its workspace and draws no bar~~: **solved** — `workspace` (the app's `useWorkspace()`) and `bar`, above the workspace and inside the providers                                                                                                                    | web-framework                 |
| 7   | ~~`cachedTransport` forgets only the first part of the route~~: **solved** — a write forgets every collection its route names and, with `entities`, the entity's history (`SincproApp` passes them). `/facturas` no longer forgets `/facturas-events`                                    | web-framework                 |
| 8   | ~~The ⌘K search of `entityView` uses `entity.list` without `params`~~: **solved** — `search: { params }` says where it searches. That the admin sees everything remains forge's                                                                                                          | web-framework + forge backend |
| 9   | ~~`historyOf` reads a fact without `label` as its id~~: **solved** — «Cambio registrado» (`summary.recorded`)                                                                                                                                                                            | web-framework                 |
| 10  | ~~`EntityList`/`RecordLines` do not expose per-row actions~~: **solved** with `EntityList commands` / `rowActions` and `useRowCommands` (story 23)                                                                                                                                       | web-framework                 |
| 11  | ~~`CommandButton` has no `disabled`~~: **solved** — `disabled`; the server still decides                                                                                                                                                                                                 | web-framework                 |
| 12  | ~~`entityView` receives the components, not a `load`~~: **solved** — `load: () => import(…)` brings the screens when the view is first opened, only once                                                                                                                                 | web-framework                 |
| 13  | ~~The «rows» view of `EntityList` builds the row only with display + fields~~: **solved** with `presented(entity, { row })` — the labels («compartido», «inactivo») go in `row.tags` (see «How a record looks»)                                                                          | web-framework                 |
| 14  | `webUiSkin` gave composer lucide icons at 24 px (its default) inside 22 px controls: a link's peek/side/window and the panel's frame looked bigger than the name. **Fixed in `skin.tsx`** (16 px, like composer's glyphs), release pending; forge uses `DEFAULT_ICONS` meanwhile         | web-framework                 |
| 15  | Composer draws a skin icon as `<Icon />` with no size or class, and its CSS does not bound the `svg` of `.sc-control`: any skin with icons of another size overflows. Bounding it in `.sc-control svg` makes it robust                                                                   | composer                      |
| 16  | `Record` has no density: in a panel or the peek the title, the facts and the activity have the same size as on a page, and a long monospaced fact (an email) sticks to the next one                                                                                                      | web-ui                        |

## Lifecycle and operation (2026-10-31)

What a business app needs from a record besides reading and editing it. Each thing lives where it
has to live: the behavior here, the component in web-ui, the contract in the backend.

| Use case                                        | Story / test                         | Status                               |
| ----------------------------------------------- | ------------------------------------ | ------------------------------------ |
| Create with the meta's `default`s               | `17 · Crear un registro`             | ✅ `useRecord(entity, "")`           |
| On creation, the screen becomes the record      | `17 · …SeCreaYSeVuelveElRegistro`    | ✅ by the answer's identity          |
| Retry a create or a Command without duplicating | `17 · ReintentarNoDuplica`, `tests/` | ✅ `Idempotency-Key` (`retryKeys`)   |
| «Nuevo» in the list, in a page or window        | `18 · Las ventanas de composer`      | ✅ `entity.newRef()` + `api.replace` |
| Choose a record with composer's chooser         | `18 · ElegirEnUnaVentana`            | ✅ `chooserIn` + `api.answer`        |
| Many2one narrowed by another field              | `09 · AcotadoPorOtroCampo`           | ✅ `criteria` in `EntityPicker`      |

With this, gap 3 of forge's console (`new-project`, `new-tenant`, `new-user` as hand-written
`ViewSpec`s) closes: `create` in the entity, `newRef()` and the record view with an empty id.

### Found while writing it

Composer [#6](https://github.com/Sincpro-SRL/sincpro_web_composer/issues/6) was solved in composer
1.1.0 (`useCrumbs`, already installed). [#5](https://github.com/Sincpro-SRL/sincpro_web_composer/issues/5)
was misdiagnosed: it was not composer's (see below). Requests open in sincpro_framework:
[#228](https://github.com/Sincpro-SRL/sincpro_framework/issues/228) (a create answers its
identity), [#229](https://github.com/Sincpro-SRL/sincpro_framework/issues/229) (writing an
aggregate's lines) and [#230](https://github.com/Sincpro-SRL/sincpro_framework/issues/230)
(actions, references and format in the meta; permissions stay in the application, see
`PURPOSE.md`).

- **useRecord** (fixed): with the new id, one render showed the previous record under the new
  identity — the screen read `record.customer` from an empty form. Now a state is shown only for
  the id it was read with.
- **A list in a panel stayed empty** (fixed; it was ours, not composer's — composer #5 answered
  it). A narrow list (window, side panel, phone) is drawn by web-ui as rows after the first paint
  (`useNarrowList`), whatever the screen asks for; `EntityList` wrote `List.Rows` only if the
  screen asked for that view, so it drew nothing there. Now it always writes it. The test saw
  «the row is disconnected» because it pressed the table row that web-ui had just replaced.
- **web-ui — a `List` without a rows face** also falls back to rows when narrow and draws
  nothing. It should stay on the face it has, or warn.
- ~~**composer — a view does not know it was opened to choose**~~: composer has it on main
  (#12, after 1.4.0): `api.choosing` and `pick(…, { question })`. When published, `PICK_PARAM`
  (`entity.chooserRef()`, `EntityList`) is replaced by `api.choosing`.
- **A record's breadcrumb with its real name** (fixed with composer 1.1.0): `EntityList` and the
  stories' views draw the breadcrumb with `useCrumbs(api)`, which follows `setTitle`; with
  `api.crumbs()` in the render the reference stayed («Nuevo», «C-004»). The peer went to
  `^1.1.0`.
- **web-ui `Picker`** (solved in web-ui 1.0, which also brings `onCreate`): it did not offer «ver
  todos…» when it drew all its rows, so with few records composer's chooser needs a button of its
  own. It also has no «crear "Globex"…» (create from the picker), which could already use
  `newRef()`.
- **Duplicate** is not done on the client: it would copy the sequential number. The backend has to
  publish which fields are not copied (`copy: false`, like Odoo) or a `Duplicate`.
- **Editable lines** (one2many): web-ui already has `LineItems`; the backend contract to write an
  aggregate's lines is missing (replace the set, or per-line commands).
- **A create that does not answer its identity** (forge answers `{project_id}`, not `{id}`): the
  hook leaves the answer in `edit.created` and the screen decides. Better for the framework to
  answer the identity under the name of the meta's `identity`.

## Grouping (2026-10-31)

Grouping a list is data management, not a dashboard: it was in phase 5 together with the
dashboards and never arrived. Now «Agrupar por», in the bar's panel, offers the meta's `groupable`
fields (a date with its cuts) and the list shows the groups **counted by the server** over the
whole set (`useGroups`: the list's question + `group_by` — paged since #95, see «Grouped lists,
paged»). A group
starts closed and its rows are asked for when it opens, with the group's own criteria. The
in-memory server also answers groups (criteria's `answerGroups`), like the backend. Stories
`19 · Agrupar` and `15 · AgruparDoscientosMil` (four groups of 50 000, fifty rows when opening
one).

What is missing, with its owner:

- ~~**web-ui — the table groups the page**~~ (solved with web-ui 1.4, see «web-ui 1.4»):
  `DataTable` builds the groups with the rows it has and counts `getLeafRows()`; it ignores
  `group.piles`. That is why, grouped, the list is seen as rows, which does draw the piles it
  receives. Request: that the table draw `piles` counted outside.
- ~~**web-ui — a pile does not say «there is more»**~~ (solved with web-ui 1.4: `group.onMore`):
  an open group shows its first page (50) and its real total in the header, but cannot offer
  «load more» inside.
- **here — measure**: sums and averages per group (`measures`) are already answered by the
  server; showing them in the group header is missing.

## UI cases with data: where each one is (2026-10-31)

The map against which what is missing is measured. «Owner» is whoever has to move to close it.

| Case                                           | How it is used                                           | Story      | Status | Owner of what is missing                           |
| ---------------------------------------------- | -------------------------------------------------------- | ---------- | ------ | -------------------------------------------------- |
| List paged by the server's cursor              | `useListing` + `EntityList`                              | 01, 15     | ✅     |                                                    |
| Literal search (the entity's template)         | `search="box"`, `listing.search`                         | 02, 09     | ✅     |                                                    |
| Filter with the bar, builder and named filters | `EntitySearchBar`, `filters`                             | 06         | ✅     |                                                    |
| Sort on the server                             | header → `order`                                         | 20         | ✅     |                                                    |
| Group on the server                            | «Agrupar por», `useGroups`                               | 19, 15     | ✅     | «Ver N más» in a group (web-ui 1.4)                |
| Measure per group (sums)                       | `EntityList sums`, `useGroups` (`sumsOf`)                | 19         | ✅     | backend: how each field is aggregated              |
| Lists with a domain (fixed sub-filter)         | `defineList`, `useListing(list)`, `listView`             | 21         | ✅     |                                                    |
| A list view of your own with the same search   | web-ui `List` + `EntitySearchBar` (level 2)              | 21         | ✅     |                                                    |
| Several faces of the same set                  | `views`                                                  | 15         | ✅     |                                                    |
| Relations inside a record                      | `RelatedList`, `RecordLines`                             | 16         | ✅     |                                                    |
| Choose a record (many2one)                     | `EntityPicker`                                           | 09, 12     | ✅     |                                                    |
| …narrowed by another field                     | `criteria`                                               | 09         | ✅     |                                                    |
| …from a list with a domain                     | `EntityPicker entity={list}`                             | 09         | ✅     |                                                    |
| …searching everything, as a table              | «Buscar en todos» button, `columns`                      | 09         | ✅     |                                                    |
| …with composer's chooser                       | `chooserIn`, `api.pick`                                  | 18         | ✅     |                                                    |
| …with a chooser of your own                    | `useLookup` (literal on the server)                      | 09         | ✅     |                                                    |
| Literal search INSIDE the dropdown             | `EntityPicker` (`Picker onSearch`)                       | 26         | ✅     | web-ui 1.1.0                                       |
| Search in a table: literal first, with Enter   | `EntitySearchBar` (`SearchBar literal`), box             | 26         | ✅     | web-ui 1.1.0                                       |
| Create from the picker («Crear «Globex»»)      | `EntityPicker create`, `presented(…, { create })`        | 133        | ✅     | not in a line being written: the answer comes late |
| Read, edit, preview, hints, 409, drafts        | `useRecord`, `RecordField`                               | 03, 10, 12 | ✅     |                                                    |
| Create with default values                     | `useRecord(entity, "")`, `newRef()`                      | 17, 18     | ✅     | backend #228 (create → identity)                   |
| Duplicate                                      | —                                                        | —          | ❌     | backend (`copy: false`)                            |
| Archive / delete                               | —                                                        | —          | ❌     | backend (convention)                               |
| Previous / next from the record                | `EntityRecord` + the list's trail (`Trail`)              | 29         | ✅     |                                                    |
| Editable lines (one2many)                      | `RecordField name="lines"` (`RecordLinesEditor`)         | 31         | ✅     |                                                    |
| …written in the table or in the dialog         | `addingOf`, `RecordField adding`                         | 31         | ✅     |                                                    |
| …with a many2one in the line (a product)       | `RelationPicker` in the cell                             | 31         | ✅     |                                                    |
| Add to a one2many of its own entity            | «Agregar» of `RelatedList`, `newRef(values)`             | 28         | ✅     |                                                    |
| Commands with a dry run                        | `useCommand`, `CommandButton`                            | 10         | ✅     |                                                    |
| Retry without duplicating                      | `Idempotency-Key`, `retryKeys`                           | 17         | ✅     |                                                    |
| Per-row actions                                | `commands`, `useRowCommands`                             | 23         | ✅     |                                                    |
| Bulk action over «all those that match»        | —                                                        | —          | ❌     | backend + here                                     |
| Export what is filtered                        | —                                                        | —          | ❌     | backend (`data_analysis`) + here                   |
| Page, peek, panel, window, ⌘K                  | `entityView`, `RecordLink`                               | 08, 13, 18 | ✅     |                                                    |
| List and a detail that follows it              | `useFollowed`                                            | 22         | ✅     |                                                    |
| The breadcrumb with the real name              | `useCrumbs` (composer 1.1)                               | 18         | ✅     |                                                    |
| Open in a modal (and «Abrir en…»)              | `openIn`, `RelatedRecord`                                | 25         | ✅     |                                                    |
| A record at each size (card, link)             | `summaryOf`, `cardOf`, `relationOf`                      | 24         | ✅     | web-ui: card without a round face                  |
| The business's time zone                       | `SincproApp` / `FrameworkProvider timeZone`              | 37         | ✅     |                                                    |
| The call's context (company)                   | `processContext`, `screensTransport` (`sincpro-context`) | 43         | ✅     |                                                    |
| Filters saved per person                       | —                                                        | —          | ❌     | backend                                            |

Found in this round:

- **useListing lost what was typed before the definition arrived** (fixed): without a template
  there was nothing to fill in, and nothing asked again. `EntityList` hid it because it does not
  draw the box until it has the meta; a chooser of our own showed it (09 · UnSelectorPropio).
- ~~**web-ui — the bar's suggestions have no role**~~ (solved in web-ui 1.4: `option`): «Nombre
  del cliente · contiene Globex» are `span`s without `option`; a screen reader does not announce
  them and a `play` finds them by text.
- **web-ui — what is coming** (unpublished in 0.2.0): `List readOnly`, «peek/open» as row
  actions, `collapseAfter` and clear-all in the bar, and the narrow measurement before the first
  paint. When published: `EntityList` passes `readOnly` and stops drawing its own openings.
- **composer — modal as a surface** (in progress, notified): when it exists, `EntityPicker`'s
  chooser and a command's confirmation should open with it instead of the `Dialog`.

## Composer 1.4 and web-ui 1.0 (2026-10-31)

Composer moved to `^1.4.0` and web-ui to `^1.0.0`, both published. While web-ui 1.0 was not on
npm we iterated with an `npm pack` of `~/dev/sincpro_web_ui` put in `node_modules` (`yarn link`
would bring a second React); CI, with the peer still at `^0.2.0`, did not compile (`OpenTarget`,
`onOpenIn`). Lesson: the peer goes up in the same commit that uses the new API.

Nothing this package imports from web-ui disappeared (what 1.0 removes — `Drill`,
`CommandPalette`, `LookupDialog`, `ContactCard` — was not used). With both new versions the 128
tests pass; two `play`s changed because the `Picker` changed:

- **web-ui `Picker` always offers «Buscar más…»** when it receives `onBrowseAll` (as an option,
  with how many more there are in its name). The two «ver todos…» gaps above close. The «Buscar en
  todos» button that `EntityPicker` draws beside it (`browse`) becomes redundant: whether it goes
  is still to be decided.

What it brings and is not used here yet: `OpenTarget` («Abrir en…» in `RelationValue`, `Picker`
and `TagsField`), `onCreate` / `onCreateAndEdit`, `List onChoose` / `rowClick` / `readOnly`,
avatars in `Picker`, `TagsField`, rows and cards, `RecordCard`, `RelationCard`, calendar, Gantt,
timeline and pivot. From composer: the modal (`Destination.Modal` with `size`), `api.over`,
`api.pick` that answers any value, `createTestApi`, phone mode and `RecordLink draggable`.

Found while reading them, with their owner:

- **web-ui — `ListView` peeks by default** (`rowClick = "peek"`), against its own guide («tap a
  row → page»). Until it changes, `EntityList` has to pass `rowClick="open"` if it passes
  `onPeek`.
- **composer — its README says a many2one opens in a window**; web-ui's guide («Nuestro estilo»)
  says modal. One of the two has to be aligned.
- **web-ui and composer both export a `RecordLink`**: web-ui's is the name that opens, composer's
  is the one that knows about destinations (`draggable`). Same name, two things.
- **composer still lacks `api.choosing`**: the `pick` parameter of `entity.chooserRef()` stays.
- **web-ui `Picker` does not expose what is typed** while typing (only when asking for «Buscar
  más…»): the literal search inside the dropdown keeps waiting.

## A record, and opening it (2026-10-31)

The base of the record-management components: **what is known about a record** and **where it
opens**, the same for every entity.

- **The summary** (`summaryOf`, in `core/`): name (the meta's `display`), description, state,
  type, image, and who created and changed it. Each part is the field the entity declares
  (`entity(…, { summary: { image: "logo" } })`) or the customary name (`description`,
  `state`/`status`, `type`, `image`/`avatar`/`photo`/`logo`, `created_at`, `created_by`,
  `updated_at`, `updated_by`); with a meta, only fields the meta has. What is missing is `null`
  and is not drawn. `person: true` gives it a round face (photo or initials). `useSummaryOf(entity)`
  gives it with the meta and the application's language; `cardOf` and `relationOf` turn it into
  the props of `RecordCard` and `RelationValue`. Story `24 · Un registro, en cada tamaño`; tests
  in `tests/summary.test.ts`.
- **Opening** (`openIn`, `targetsFor`, `RECORD_SIZE`, in `web/workspace/`): web-ui's `OpenTarget`
  translated to composer once. A related record opens in a **modal** of a record's size (760×560)
  and «Abrir en…» offers preview, side and page; **from inside a modal** (`api.over`), side or
  preview — asking for a modal there opens at the side. `RelatedRecord` is the many2one read:
  summary + `openIn`. Story `25 · Abrir un registro relacionado`; tests in `tests/open.test.ts`
  (`createTestApi`).

Found:

- **web-ui `RecordCard` has no person face**: `media` is always a square (`Thumb`), so a contact's
  card shows the square photo and, without a photo, nothing — the link (`RelationValue
media.person`) does draw the round face or the initials. Request: `media.person` in
  `RecordCard`, as in `RelationCard`.
- **The backend does not publish the summary's parts**: which field is the state, the image or the
  author comes from the convention or from `entity()`. It goes with
  [#230](https://github.com/Sincpro-SRL/sincpro_framework/issues/230) (format in the meta).
- **The state has no tone**: it is drawn neutral. That «Bloqueado» is red is a rule of the
  business: the meta should say it (a tone per value), not a dictionary written here.

- **A list that is asked again** (fixed here): `EntityList` passed web-ui `loading` on every
  question, and web-ui swaps the rows for a skeleton: when typing, the table flickered and a click
  on a row could land on one that was no longer there (CI, slower, showed it in
  `09 · BuscarEnTodosConUnaTabla`). Now the skeleton is only for the first reading. **web-ui**: it
  lacks a «refreshing» state — the rows stay and something discreet says it is asking.

What comes next, on this base: a complete `EntityPicker` (avatar, «Abrir en…», «Buscar más…» as a
composer modal, create), `EntityTags` (a many2many that adds), and a `RecordField` that picks a
relation's control by itself — for that we need to know which entity a relation points to
(`SincproApp entities` until the backend publishes it).

## Searching as expected (2026-10-31)

There were three searches and each did something different: the chooser loaded 50 and **filtered
in the browser** (a customer outside those 50 «did not exist» even when its exact name was typed),
a table's box asked **on every key**, and the bar offered **a single field** first («number
contains Globex») instead of the entity's literal search. Now it is one rule: the text is the
literal search, the server answers it; in the chooser while typing, in the table with Enter. Story
`26 · Buscar como se espera` (all three failed before).

What was needed in **web-ui** (branch `literal_search` in `~/dev/sincpro_web_ui`, with its
tests): `Picker onSearch` (it neither filters nor cuts: the options are the answer), `Picker
valueLabel` (the chosen one's name outside the page), `SearchBar literal` (the «Buscar «X»» chip
with the filter given by whoever uses it, first unless the model reads the question), and a fix:
`decimal`/`monetary` were read as text and «total <= 1000» could not be asked.

Here: `useLookup` opens with 10 and knows the chosen one's name (it remembers it, or asks once by
its key), `EntityPicker` hands what is typed to the server, `EntitySearchBar` gives the literal
with `matching(meta, text)` and the box searches with Enter (`listing.search(text, { now: true })`).

**Published**: web-ui 1.1.0 brings everything above, and this package's peer went to `^1.1.0` in
the same change that uses it (the lesson of 1.0).

**Several records (many2many)** — `EntityTags`, story `27`: the same search for N, on
`TagsField onSearch` (web-ui, same branch). It opens with 10, searches on the server (an email no
chip shows), the chosen ones do not come back as options and are named wherever they are: those
never seen are asked for in **one** question by their key (`in`). A person
(`summary: { person: true }`) is chosen by face, in `EntityPicker` and in `EntityTags`
(`lookupOf` carries the summary's image).

Pending: the «Buscar en todos» button beside the chooser (`browse`) already repeats the dropdown's
«Buscar más…»; it stays on by default until it is decided whether it goes.

## Relations build themselves (2026-10-31)

`<RecordField name="customer_id" />` is already the many2one, without `as`: `relationFieldOf`
reads from the meta which relation is behind a field (the relation itself or its scalar key,
`identified_by`) and which aggregate it points to (`relation: "Cliente"`); `entityFor` resolves it
to the entity the application declared (`SincproApp entities` / `FrameworkProvider entities`), by
the `aggregate` it declares (`entity(…, { aggregate })`), its meta's, or its key. The field is an
`EntityPicker` of that entity (literal search on the server, the ten, «Buscar más…»), and read-only
the name as `RelationValue`. Story `28`; tests in `tests/relation.test.ts`.

Where it opens is said by the view: `RecordOpening` (in `web/record/`, without composer) is filled
by `entityView` with `openIn` and `targetsFor` — a modal by default, at the side from inside a
modal — and «Buscar más…» as `api.pick` of the entity's list (modal; at the side from a modal).
Outside a workspace the form opens nothing.

Found / pending:

- **one2many by name** (done, story `28 · UnOne2manyQueAbreSusFilas`):
  `<RecordField name="invoices" />` is the list of the entity on the other side, filtered to this
  record by the server (`RelatedList`: it searches, sorts and pages — never the page the record
  brought), and a row opens its record where the view says: a modal over the customer; from that
  modal, its customer opens at the side. It is Odoo's one2many without its in-memory row ceiling.
- **many2many by name**: not yet. It is read as a page (`{items, count}`) and writing it needs the
  backend's contract (#229); `EntityTags` works when the value is a list of keys. **Editable
  lines** (`LineItems`): same contract.
- **«Buscar más…» carries what was typed** (done, story `28 · BuscarMasConLoEscrito`):
  `chooserRef(query)` puts it in the reference (`q`), and the list that chooses starts searched —
  the bar with the «Buscar «Glo»» chip, the box with the text. It travels in the reference, so it
  survives a reload like any parameter. `chooserIn` ignores what is not text (an `onClick` passes
  it the event).
- **Local**: the first run of `make test` after adding new imports sometimes fails when importing
  Storybook's setup («Unexpected token»): it is Vite's optimizer rebuilding its cache; the next
  one passes. It did not show up in CI. If it does, `optimizeDeps.include`.

## An application without writing screens (2026-10-31)

`entityView(entity, { transport, name })` no longer asks for screens: without `list`, it is
`EntityList`; without `record`, it is **`EntityRecord`** — the record drawn from the meta
(`formOf`): its name, type and state on top (the summary), the fields in the model's order (a
many2one by its key, as a chooser), each one2many in its tab (the list of the entity on the other
side, or the lines it brought), the authorship at the foot (`Record.Audit`), «Guardar /
Descartar», the conflict, the recovered draft, the server's advice and the history if the entity
declares it. `fields`, `pages` and `actions` choose and add. Story `29` (from the list to the
record, edit, save, the customer in a modal, one of its invoices at the side); tests in
`tests/form.test.ts`.

Found when looking at it (screenshots) and running it:

- **useRecord flickered on save** (fixed): rereading the record set `record: null` and the whole
  screen went through the skeleton — it lost focus, scroll and the click that landed at that
  moment (the full suite showed it: «Abrir en un modal» got lost). Now rereading the SAME record
  keeps it on screen until the answer; a new id does start «loading».
- **A list of words (`text[]`) was a text area** with one per line: now they are chips
  (`TagsField`), and typing a new one adds it.
- **A related list repeated the column that points to the record** containing it («Cliente» in a
  customer's invoices, the same in every row): `RelatedList` leaves it out.
- **The backend publishes search fields as editable** (`customer_name`, the copy of the customer's
  name for searching): the form shows them as text. It should mark them `readonly` (or not publish
  them as form fields); it is not covered up here.

## Previous and next (2026-10-31)

A record opened from a list knows where it is: «50 / 64» and two arrows (`Record.Pager`), which
replace it in place (`api.replace`, no breadcrumb), like Odoo's pager. Odoo keeps in the browser
the ids of the whole search and cuts off at what is loaded; here the list leaves a **trail**
(`Trail`, `core/trail.ts`): the page on screen, the server's cursors around it, and the question.
At the edge of the page, `stepIn` asks for the neighbor with the same question and the same size —
the next one after the last of page 4 000 is one query, as cheap as the first. The trail travels
as the reference's `from` parameter; the row and its name (`RecordLink`) open the same one, so the
peek, the panel and the window have it too. While something is unsaved there are no arrows: first
«guardar / descartar». Story `29 · AnteriorYSiguiente` (crosses the page edge); tests in
`tests/trail.test.ts`.

Limits: the trail lives in memory (a reload loses it: the record opens without arrows), and those
of the last 50 lists are kept.

## How much each group adds up to (2026-10-31)

Grouped, a list says how much each group **adds up to**, not only how many there are: «Pagada · 22
· Total 53.976», summed by the server over all the invoices of the state (`grouping.measures`,
which the backend and the in-memory server already answered). By default what the record
COMPUTES is summed — an exact read-only number (a total, a balance); what the person writes (a
discount, a percentage, a limit) is not, because adding percentages says nothing (`sumsOf`).
`EntityList sums` chooses, `sums={false}` turns it off. web-ui: `Pile.detail`, which `GroupHeader`
already knew how to draw and the list did not pass it. Story `19 · CadaGrupoConSuTotal`; tests in
`tests/measure.test.ts`.

Found:

- **Groups were asked twice** (fixed): without the meta it is not yet known what to sum, so it was
  asked without sums and again when the meta arrived, and the headers were replaced under the
  pointer (`21 · AgrupadaDesdeElPrincipio` caught it in the full suite). Now, without explicit
  `sums`, the groups wait for the meta and ask once.
- **backend**: the meta does not say how a field is aggregated (sum, average, nothing — Odoo's
  `group_operator`). When it publishes it, `sumsOf` reads it and the «exact and read-only» rule is
  retired.
- **A sum that arrives as a number** is written without fixed decimals («53.976»): the meta does
  not say an amount's scale. The real backend sends it as a decimal in text and keeps its digits.

## Typing before the model arrives (2026-11-01)

**useListing ignored what was typed on a slow network** (fixed). The typing pause (200 ms) called
the `refine` of the render it was armed in: if one typed before the meta arrived and the meta
arrived WITHIN the pause, the framework asked correctly («Globex», with the template) and right
after the old timer asked without a filter and cancelled it — the list stayed whole. CI showed it
as an intermittent story (`09 · UnSelectorPropio`: with 250 ms latency it depended on the order of
two timers). Now the timer calls the current `refine`; story `09 · EscribirAntesDeQueLlegueElModelo`
pins it with the meta arriving at 120 ms, and it always failed before the fix.

## web-ui 1.3 (2026-11-03)

The peer went from `^1.1.0` to `^1.3.0`. Nothing this package imports changed its name; with the
new version all the tests pass after two `play` adjustments:

- **The table draws only what is in view from 200 rows** (1.2): `15 · CargarMasTieneTecho` counted
  `<tr>` and saw 33 of 200. Now it reads `aria-rowcount` (what the table has) and also checks that
  of 300 it does not draw 300.
- **The bar keeps its names with chips set** (1.2): `06 · Filtrar` no longer finds the input by
  structure, and checks «Filtrar, agrupar y favoritos, 1 puesto». With a chip the input is
  `textbox` «Buscar»; without chips, `searchbox`: the role changes with the state (web-ui).
- **`09 · BuscarEnTodosConUnaTabla` failed once with the whole suite** (alone, 5 out of 5): it
  checked whether the header was visible as soon as it appeared, and the dialog enters with a
  fade. Now it waits.

What it brings and is not used here yet: `List.Present` (a presentation of your own with the same
set) and the «Operación · sobre N registros» template.

On web-ui's `main`, unpublished: `DataTable onMore` / `ListSet.more` (the table draws the piles
counted outside and offers «Mostrar N más»: it closes the two «Grouping» requests), `createCopy`
(a single text mechanism for web-ui, composer and the app: a candidate to replace
`installFrameworkCopy` and the three tables of `SincproApp`) and `Panes`.

The remount of `Record` without `Record.Actions` was solved by web-ui afterwards (see above). The
«refreshing» state, `media.person` in `RecordCard` and the suggestions with a role came with 1.4
(below).

## web-ui 1.4 (2026-11-03)

The peer went to `^1.4.0`. What is already used:

- **«Actualizando la lista…»** (`state.refreshing`): `EntityList` passes it when it asks again
  with rows (or groups) in hand; the skeleton remains only for the first reading. Story
  `02 · SeVeQueEstaPreguntando` (fails without the change).
- **The bar is a `combobox`** and its suggestions are `option` (before, `textbox`/`searchbox` and
  buttons): a screen reader announces them. Four `play`s (06, 26, 29) looked for the old roles;
  now `combobox` «Buscar» and `option`. The loose box (`search="box"`) is still a `searchbox`.
- **The card has a face** (`RecordCard media.person`): `cardOf` draws a person or company round,
  with initials if there is no photo — like the link (`relationOf`); the two share `mediaOf`. In
  the card the face is `aria-hidden` (the name is written beside it): `24 ·
CadaEntidadDiceLoQueTiene` finds it drawn, not announced.

- **Grouped, the list keeps its face**: the table draws the piles the server counted, so
  `EntityList` no longer falls back to «rows» when grouping. And **«Ver N más» inside a group**
  (`group.onMore`): `useGroups.more(bucket)` reads the group's next page with the server's cursor
  and appends it, up to a ceiling of 500 rows per group (`maxRows`), like the list. `15 ·
AgruparDoscientosMil` opens «Banco» (50 of 50 000), asks for more (100) and checks that it is a
  table; it fails without `onMore` and with the face forced to rows.
- ~~**web-ui gap**: the button says «Ver 49.950 más» and brings 50; at the ceiling it stays~~ —
  solved in web-ui 1.5 (`Pile.more`, see «web-ui 1.5»).
- ~~The 500-per-group ceiling has no test of its own~~ — it has since 1.5 (story 15).

`createCopy` for the framework's text table waits for the context's decision.

## criteria 0.3.1 (2026-11-03)

`@sincpro/criteria` and `@sincpro/criteria-react` went to `^0.3.1`. 0.3.1 fixes in `restSource`
what forge had found (it sends the criteria as plain JSON and respects the route's own query), so
`restTransport.list` no longer builds the URL by hand: it delegates to `restSource` and only
translates its `RestError` into `TransportError`. `one()` and `send()` stay here — criteria does
not have them —. The tests in `tests/rest.test.ts` (own query, plain JSON, rotating headers,
rejection with its problem) pass the same through `list`.

## How a record looks, said once (2026-11-03)

A proposal from forge: define per entity how a record is drawn and use it everywhere. What already
existed and does not change: the **name** is the backend's (`meta.display`, Odoo's `display_name`;
a compound name like «[C-004] Globex» goes as a computed field of the aggregate with
`DEFAULT_DISPLAY` pointing to it), the **search** too (`meta.search`), and the record's **parts**
belong to the summary (`entity(…, { summary })`).

What is new is **how it is drawn**: `presented(entity, { option, row, card })` in
`web/entity/presentation.ts`.

- Each size answers the web-ui piece's **props** (`PickerItem`, `RowOf`, `RecordCard`) and they go
  **over** the default (`over`): only what changes is given; without a presentation nothing
  changes.
- `option` → `EntityPicker` (every `PickerItem`: `meta`, `aside`, `tags`, `avatar`, `haystack`…),
  `EntityTags` (name and face: it is what a chip has) and `entityView`'s ⌘K (name and detail: ⌘K
  is text). `row` → `EntityList`'s «rows» face, and therefore also the board's card when there is
  no `card`. `card` → the board, with the list's `onOpen`.
- **Why not `entity(…, { present })`** as proposed: `core/` imports neither React nor web-ui
  (`make doctor`), so it cannot name a `ReactNode` or web-ui's props. `presented()` wraps the
  entity in `web/` and returns the same entity with its presentation: it is passed to everything
  that receives an entity.
- **Why props and not components**: web-ui keeps the keyboard, the highlighting of what is typed,
  the rule of what a click does and each piece's accessibility; an app component in place of an
  option would lose them. It is the same reason as `factsOf` / `columnsOf`.
- `LookupOption` now carries the row (`record`): with it the option is drawn.
- Story `30 · Cómo se ve un registro, dicho una vez` (chooser, rows, board, and without a
  presentation the same as before; the first two fail without `presentationOf`) and a ⌘K test in
  `tests/lookup.test.ts`. It closes forge's gap 13: a row's labels go in `row`.

What has to move in **web-ui** to go further:

- **`Picker` and `TagsField` do not accept a drawing of their own** for the option — web-ui 1.5
  brings `renderOption`; `presented` does not offer it yet: the slots are enough, and an option of
  your own would be added as an `option` that returns a node (pending, no case asks for it).
- ~~**`List.Board card` does not receive the click rule**~~ — web-ui 1.5 `card(item, ways)`:
  `EntityList` uses `ways.press` (open, or choose in a chooser).
- ~~**`TagOption` has no `meta`**~~ — web-ui 1.5: `EntityTags` puts the option's `meta` (or the
  key) under the name in the list, never in the chip. Story 30.

## State and context (2026-11-03)

No new store is needed: each state already has an owner (README, «Where state lives»). What is
global is `FrameworkProvider`; what the backend sees on every request goes in the process's
context (`processContext`, sent as `sincpro-context` — since 2026-11-06; never in the transport's
`headers` too, or a request's own context replaces it); what an opening carries is composer's — `params`, `api.over`,
`pick(…, { question })` + `api.choosing`, `api.context`. An earlier analysis asked composer for
all of this because it had only read `api.context`: it is in `AGENTS.md` as a trap.

What is missing, and is ours:

- ~~**A new record does not take the `params` it was opened with**~~ — done: `entity.newRef(values)`
  carries them (`with`), `useRecord(entity, resource)` starts with them over the meta's `default`s,
  and «Agregar» on a one2many opens the new record with its parent set (story 28).
- ~~**The front does not send `sincpro-context`**~~ — done (2026-11-06): see «The company travels
  on every request». It could be done with `headers`, a story
  that shows it is missing (the active company).
- ~~**Editable lines of an aggregate**~~ — done (see «An aggregate's lines»).
- sincpro_framework#228 (the identity in a create's answer) was closed: it is each use case's DTO;
  forge's (`{project_id}` with identity `id`) is fixed in forge.

## web-ui 1.5 and composer 1.5 (2026-11-03)

The peers went to `^1.5.0`. From web-ui 1.5 we use:

- **«Ver 50 más de 49.950»** (`Pile.more`): `useGroups.brings(bucket)` says how many rows the
  next «more» of a group brings, or `false` at the ceiling (500) or without a next page — then the
  group says «Se muestran 500 de 50.000» and the button goes away. `15 · AgruparDoscientosMil`
  reaches the ceiling (scrolling the table down: from 200 rows the group's foot is drawn only when
  seen); it fails without `brings`.
- **`card(item, ways)`** and **`TagOption.meta`** (above, «How a record looks»).

composer 1.5 brings `api.choosing` and `pick(…, { question })`. Not used yet: `PICK_PARAM` in the
reference still marks the chooser (it survives a reload; `choosing` does not, on purpose).
Switching is a change of behavior that has to be decided.

## An aggregate's lines (2026-11-03)

sincpro_framework's contract (3.28 plus the warnings' `path`, unpublished): the lines travel as
the **complete list, in order**, in the same command as the aggregate and with its version
(without it, the complete list would delete a line that someone else added). A read line carries
its id; a **new one goes without id** — the server rejects one it does not know and puts its own.
An error points to the cell with `#/values/lines/1/qty`; the preview says each cell's state in
`states.lines.items[i]` (`fields` until 3.28.1) and each warning brings `{message, field, path}`
with `path = ["lines", 1, "price"]`.

What was done (story `31 · Las líneas de una factura`, tests `edit` and `lines`):

- **`RecordField name="lines"`** of a one2many without its own entity draws `LineItems` and writes
  the whole list with `edit.set` (dirty, preview, save and discard like any field). Adding,
  removing, undoing and reordering are the screen's: there are no per-line commands on the wire.
- **A new line's key** is kept apart (`core/lines`, a `WeakMap` over the line), passes to each
  edited copy and is reconciled **by position** with what the preview answers.
- **Only a whole list is edited**: a record that brought a page of its lines (20 of 120) draws
  them read-only (`RecordLines`), because writing it whole would delete those it did not bring.
- **Errors**: `errorsByField` did not recognize the `#` (everything fell under the key `"#"`) and
  cut at the first segment (a cell's error fell on `lines`). Now `pathOf` reads `#/…`, `/…` and
  paths, removes `values/` and keeps the whole path (`lines/1/qty`); `errorAt` finds a field's
  error or one from inside it. A line's error or warning is said ON the line (`flag`).
- **Per-line states**: `states.lines.items[i]` (`fields` until 3.28.1) is no longer lost:
  `edit.cell(name, i, field)` is the line model's hint refined by the server; the line's dialog
  respects it.
- **A `LineItems` callback runs late** («Deshacer» in a toast, seconds later): it starts from the
  list of NOW, not of the render that created it. A play found it (it added one line too many).

Found against the real backend (it was wrong and the stories did not see it, because the fake
server used the same names):

- **Warnings** carry `message`, not `text`: the front drew empty notices. Fixed (`Advice` is
  `{message, field, path}`, in `core`).
- **Saving the draft** sent `{values, expected}`; the framework's `Edit` is `{id, values (the whole
record), changed, version, origin_version, action}` and answers `ResponseEdit` with `draft:
{version, origin_version, kept_at, stale}`. The body and the reading of the answer were fixed;
  `12 · UnBorradorEnElServidor` saves twice (the second fails if the version does not travel).
- **Reading a record with a draft**: the framework answers the record ALREADY with the draft
  applied and `draft` without `values`; the front did `setTyped(draft.values)` (undefined) and
  broke. Now it tolerates it and marks it «restaurado». **Open**: saving that draft is `Edit` with
  `action: "save"`, and `useRecord.save` uses the `save` route with what changed (nothing, in that
  case). It has to be decided whether an entity with drafts saves through `Edit`.
- ~~**sincpro_framework's working tree renames the preview's answer**~~ — published in 3.28.2 (see
  below); the front already reads the new names.

Measured with 2 000 lines (Node, a temporary test over `core`):

| What                                         | Cost                                                                 |
| -------------------------------------------- | -------------------------------------------------------------------- |
| `changesOf` on every key, with touched lines | 0,34 ms                                                              |
| Preview request / answer                     | 172 KB / 178 KB per 300 ms pause                                     |
| Reconcile keys by position                   | 0,02 ms                                                              |
| `flag` of each line                          | 50 ms → **0,39 ms** (one `findIndex` per line; now a map per render) |

The real cost is the wire: each preview sends and receives the whole list. It is the contract
(complete list); if it weighs, what changes is the backend's contract, not commands invented here.

## sincpro_framework 3.28.2 and web-ui 1.6 (2026-11-03)

**sincpro_framework 3.28.2** publishes the forms vocabulary: `PreviewEntity`,
`ResponsePreviewEntity`, `warn_form`, `apply_values`, `read_only`. On the wire, what a preview and
an `Edit` answer changes: `fields → states` and `advice → warnings` (each `{message, field,
path}`); the request (`{values, changed, id}`, and the `Edit`) does not change, and the error
still goes in `#/values/lines/3/quantity`. Against 3.28.2 the front silently lost the per-line
states and the warnings: now it reads `states` / `warnings` (`useRecord`), and the fake server
answers the same. `31 · Las líneas de una factura` fails with the old names.

**web-ui 1.6** brings `cellState(line, column)` in `LineItems` (read-only, required, hidden, error
and warning per CELL) and `rowState`, and a row window from 200 in `EditableTable` (2 000 lines:
273 → 36 ms per key, measured by web-ui). `RecordLinesEditor` uses it:

- The error that points to a cell (`#/values/lines/3/quantity`) is drawn **under that value** and
  reaches its control as `aria-invalid`; before it was a notice over the whole line.
- A value's warning (`path: ["lines", 0, "price"]`) goes in that cell.
- The line's notice (`flag`) is left for what points to the line and to no drawn cell (an `id` the
  server does not know).
- Each cell respects `states.lines.items[i]` (the price fixed by volume, read-only).

~~Next: editing in the cell~~ (done, see «Where a line is written»): a cell control is named with
`aria-label` (`FieldControl.standalone`), and only there.

## UI review: the queue (2026-11-04)

Reviewed against the code, the stories, web-ui 1.6 and composer 1.5, with Storybook screenshots
(story 28's modal, 29's panel and modal, 12's form, 18's windows).

**1. Opening a record anywhere.** Today:

| From                                       | What it offers                                                                                                | Missing                                         |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Table row                                  | click → page; the name is composer's `RecordLink`: peek, side and window **only as icons on hover** (and ⇧/⌘) | modal; a visible «Abrir en…» usable by keyboard |
| «Rows» row and board card                  | click → page                                                                                                  | everything else                                 |
| many2one (`RelationValue`, `EntityPicker`) | modal by default and «Abrir en…» with all the destinations                                                    | —                                               |
| one2many (`RelatedList`)                   | click → the first of `opening.targets` (modal)                                                                | the other destinations                          |
| ⌘K                                         | page (composer's palette)                                                                                     | it is composer's: request                       |

web-ui already has what is needed: `List onPeek` + `rowClick="open"` (1.5+: the click opens the
page and 👁 peeks, without turning the row into a peek — the `AGENTS.md` trap about `onPeek` went
stale), `rowActions` / `RowOf.actions` for the rest, and its own words (`openIn`: «Abrir en un
modal», «Vista previa», «Abrir al costado», «Abrir en una ventana», «Abrir en…»).

**2. How it looks.**

- **The form** of `EntityRecord` puts all the fields in a one-column `div` of its own: on a wide
  page it is a narrow column and half a sheet empty (screenshots 11, 18). web-ui says it with
  `FormSection columns={2}` inside `Record.Paper` (its «Operación» template): two columns when
  wide, one when compact.
- **The empty rail**: `Record.Actions` was always there (because of a web-ui bug already solved),
  so a record without breadcrumbs, without pager and without actions draws an empty band under the
  modal's or panel's title (screenshot 29).
- **A table in a modal or a panel** splits each number into three lines («F- / 2026- / 0060») and
  each date into three (screenshot 29; and also on the page, screenshot 28). A list that is a
  field of a record opened in a modal or a panel should start as «rows».
- **The record in a modal** repeats the title (the modal's and the record's): it is web-ui's
  `Record`; it is noted, no other is drawn.

**3. More views.** `EntityList views` admits `table | rows | board`. web-ui also draws `sheet`
(spreadsheet, virtualized, coming from the table's columns), `report`, `pivot`, `calendar`,
`gantt` and `timeline`. The sheet comes for free; calendar and pivot need to ask the SERVER (a
date range, two grouped levels): grouping or filtering the page would be wrong (`AGENTS.md`).

**4. Sorting by several fields.** `useListing.order` is ONE `Sort`. web-ui's builder already
builds `order: [...]` and `EntitySearchBar` **drops** it. The table sorts by a header; the faces
without headers (`rows`, `board`) do not offer sorting (`List sortable`).

**5. The bar with a builder in every list of records.** `RelatedList` (one2many) and
`EntityPicker`'s chooser use `search="box"` (a text box): no filters or builder.

Order of work: 1 → 2 → 4 → 5 → 3 (sheet; calendar and server pivot at the end).

### Done (2026-11-04)

- **1. Opening** — `EntityList openTargets` (by default `targetsFor(api)`: modal, peek, side,
  page, window; from a modal, everything but modal) and `onOpenIn`. Pressing opens the page; web-ui's
  👁 (`onPeek` + `rowClick="open"`) peeks; **«Abrir en…»** (`OpenInMenu`, web-ui's `Menu` with its
  `openIn` words) goes visible beside the name in the table and on each row. The one2many gets the
  same through `RecordOpening`. The window was added to a related record's destinations. Story
  `32 · Abrir un registro donde haga falta` (fails without the menu).
- **2. How it looks** — the record uses web-ui's `FormSection`: two columns on a page and in a
  modal, one in a panel, window and peek (`api.surface`); the rail only if it carries something. A
  list inside a record that is not on a page starts as «rows» (`RecordOpening.narrow`). A code, a
  date or an amount is not split (`columnsOf`: `whitespace-nowrap`). Story `33 · Un registro se ve
bien donde se abra`, which measures geometry (a text's lines with a `Range`; a box gives a single
  rectangle even if it has three lines — the first version of the play did not fail without the
  change).
- **4. Sorting by several fields** — `listing.order` is a list; the builder reads and writes it,
  and it travels whole to the server; the table and the sort menu of the faces without headers
  (`sortable`) show and set the first. Found along the way: two changes in the same gesture (the
  builder applies filter AND order) overwrote each other — the second started from the render's
  state; now it starts from the last. `20 · PorVariosCampos` fails without each one.
- **5. The bar in every list of records** — the one2many and the «Buscar más…» chooser use the bar
  with filters and builder; the box is left for whoever asks for it (`search="box"`). Stories 09
  and 16.
- **3. More views** — `views` admits `sheet` (web-ui's spreadsheet with the table's columns); a
  list on screen that says nothing offers table, rows, board and sheet. Story `34 · Un conjunto,
varias formas de mirarlo`.

### Requests that come out of this

- **composer** — ⌘K always opens the page: let it accept «Abrir en…» or `RecordLink`'s modifiers
  (⇧ side, ⌘ window).
- **web-ui `FormSection`** does not narrow by its container: two columns in a 420 px panel crush
  the controls. Today the framework chooses 1 or 2 per surface; a container query would be better.
- **web-ui `DataColumn`** — a `nowrap` option (or that `mono` not split): today the framework
  wraps the cell in a `span`.
- ~~**web-ui order**~~ (solved with web-ui 1.7, see «web-ui 1.7») — `SortState` was ONE: the table
  could not show «Estado ↑, Total ↓» nor ⇧-click to add a field.
- **web-ui `CriteriaBuilder`** — the order chips and the «ordenar por…» list show the technical
  name (`amount_total`), not the model's label.
- **web-ui `SearchBar`** — with Enter it takes the first suggestion, which may be «Estado es
  0060» (a value the enum does not have) instead of the literal search.
- **web-ui `Record` in a modal** repeats the title: the modal's and the record's.
- **web-ui `List.Calendar`** does not say which range it shows (`onRangeChange`): without that the
  calendar can only draw the page (it would lie about the month) or bring everything (forbidden).
  With that, the framework asks the server for `date between start and end`.
- ~~**Pivot**~~ — done: `EntityList pivot={{ rows, columns, measures? }}` offers the `pivot` face;
  `usePivot` asks the server twice (by the two fields, and by the columns alone for their totals),
  never brings rows and only asks while it is the face being looked at; `pivotOf` folds it into
  web-ui's `Pivot` (`folded`) with the model's words («Pagada», «Efectivo»). Story `35 · Cruzar un
conjunto por dos campos` (fails if it does not ask). The grand total is not drawn: nobody
  answered it and cells are not added up.

## The company's time (2026-11-04)

A `datetime` is an **instant**: the server sends and receives it in UTC (`2026-03-12T14:30:00Z`).
A person reads and writes it in the time of the **business's place**, and that place is defined by
whoever is above the screens —the application or the company being worked with—: `SincproApp
timeZone` / `FrameworkProvider timeZone` (`"America/La_Paz"`). Without that, the browser's. It is
installed once, like the framework's words (`installTimeZone`), and installed again before drawing
if it changes (another company).

- **Reading**: `textOf` formats a `datetime` with that zone (the formatter is kept per zone).
- **Writing**: `controlFor` draws web-ui's `DateTimePicker` —which asks for the wall-clock time,
  `"YYYY-MM-DDTHH:MM"`— and what travels is again the instant. The conversions are pure and tested
  in Node (`wallTimeOf`, `instantOf`, `tests/zone.test.ts`): the offset is THAT day's (daylight
  saving time on each side of the change).
- **A `date`** is a calendar day, not an instant: it never moves.
- A date with time now **fits in a cell** on one line.

Story `37 · La hora de la empresa`: the same appointment reads 10:30 a. m. in La Paz and 3:30 p. m.
in Madrid; written an hour later in La Paz, it travels `15:30Z` (both fail if the control ignores
the zone).

## Your way: every level is replaced (2026-11-04)

What the model draws is a default. Until here, a record and a list could be redone piece by piece
(`RecordField as`, `EntityList cells`, `rowActions`, `presented`), but **the lines could not**:
their columns, cells, controls and dialog were fixed. Now each level has its entry point, and what
is not passed remains the model's:

| Level                                      | How it is replaced                                                               | Story  |
| ------------------------------------------ | -------------------------------------------------------------------------------- | ------ |
| A field                                    | `RecordField as` (your own widget)                                               | 12     |
| The lines' columns                         | `RecordField lines={{ columns }}` (the dialog still has all the fields)          | 36     |
| A line's cell                              | `lines.cells[field]`                                                             | 36     |
| The control of a line's field              | `lines.controls[field]` — in the cell and in the dialog; receives the whole line | 36     |
| Columns that are not fields                | `lines.extra` — a line's delivery, with a button that opens a modal              | 36     |
| The line's dialog                          | `lines.editor`                                                                   | —      |
| The cell of a list of records              | `EntityList cells`                                                               | 17, 18 |
| A whole face of the list                   | `EntityList faces` (web-ui's `List.Present`: the same set as the others)         | 36     |
| The related list inside a record           | `RecordField list={{ … }}` (everything `EntityList` takes)                       | 36     |
| The lines, without `RecordField`           | `RecordLinesEditor look={…}` (exported)                                          | —      |
| Opening something from a piece of your own | `useRecordOpening()` (exported): peek, modal, side, window                       | —      |

The rule of where a line is written is not broken: a field with its own control **fits** in the
cell, and a **required** field that the screen left out of the columns sends the line to the
dialog (`addingOf`, with `shown` and `own`; tests in `tests/lines.test.ts`). `adding` became
`lines.adding`. Each play of story 36 fails without its piece (tested: controls ignored, faces
undrawn, `list` not passed).

### Request to web-ui that comes out of this

- **`LineItems` / `EditableTable` — a row with its detail**: «invoice line → its picking, its
  billing» as an expandable sub-row (`rowDetail(line)`) and a per-line actions menu (`rowActions`,
  like `List`). Today it is built with `lines.extra` (a button that opens a modal or a peek); the
  detail under the row has nowhere to go.

## web-ui 1.7 (2026-11-04)

**Sorting by several fields, in the table too.** `sort` is `SortState[]` and `onSortChange`
receives the list (1.7 breaking change). `EntityList` passes it `listing.order` whole and writes
what comes back, whole: ⇧-click on a header adds a field, the sort menu reorders them, and it is
the same list the builder builds. Story `20 · VariosDesdeLosEncabezados` (fails if it keeps a
single field). criteria stays at 0.3.1 (it already was the version).

**1.7.1 and 1.7.2** (this round's requests): tables cut off the `Field` context, a column with
`text` draws the text, a control inside a `Field` is named by the `Field` (its `aria-label` is
ignored: `09 · DesdeUnaListaConDominio` looked for it by an `aria-label` inside a `Field` and was
adjusted), and Esc in the bar's panel closes only the panel.

**Controls with format** (password, card, email, phone, web, duration, mask, code, color;
`NumberInput format/units/rounding`; `Numeric format/signed`). The framework does not choose them
by itself: sincpro_framework's meta publishes `text`, `number`, `date`… and none says «this is an
email» or «this is money in Bs». Until the backend says it (a field `format`: `email`, `phone`,
`url`, `duration`, `monetary` with its currency), a screen sets them with `RecordField as`.
Request to the backend; nothing is guessed here from the field's name.

## Where a line is written, and adding to a one2many (2026-11-04)

**A line is written where it is.** It used to be a button on top that opened a dialog. Now it is a
single decision (`addingOf`, in `core/lines`, tested in Node): in the **table** —«Agregar una
línea» is its last row, a row is written in place, the pencil opens the whole line in its
dialog— as long as every field that is written fits in a cell; in the **dialog** if any does not
fit or if the screen asks for it (`RecordField adding="editor"`). A row that cannot be finished
where it was opened is a trap, so «inline» is never forced. What fits in a cell: text, number,
date, date with time (since «The company's time»), yes/no, options, list of words and a
**many2one of a declared entity** (the picker in the cell). What does not fit: an `embedded`
value, a many2one of an entity the application did not declare (it would be an id nobody types).
What is read-only does not count. In a narrow box web-ui draws cards that open the dialog.

- The columns are the line's **scalars**, like a form (`lineFields`): a many2one is its key
  (`product_code`), **named by its relation** («Cemento 50 kg», not «CEM-50»). Choosing a product
  leaves the chosen record beside the key (`EntityPicker onChange(id, chosen)`): the cell names it
  without asking again.
- A cell draws the model's text (`cell`): before, `LineItems` drew the raw value («1552.00»,
  «CEM-50») — only the search read `text`.
- **Fixed along the way**: the line's editor drew a many2one with `controlFor` (a `TextInput` with
  the key by hand). Now it is the same `RelationPicker` as the form.
- Inside a line —cell or dialog— «Buscar más…» is the picker's own chooser, never the
  workspace's: it opens outside the row (the row is confirmed on losing focus) or it would be a
  modal over the dialog.

**Adding to a one2many of its own entity.** `RelatedList` had no way: `embedded` turns off the
«Nuevo». Now it offers «Agregar», which opens the form of a new record **that already points to
this one** (`entity.newRef({ customer_id })`) where the view says (`RecordOpening.create`: in a
workspace, `api.pick` as a modal —at the side from a modal—); once created, it **answers**
(`api.answer` in `useRecordInWorkspace`, instead of `api.replace`) and the list is read again.
Never a table row: each child is an aggregate with its create, its rules and its preview. Without
a record yet there is nothing to point to: no button. Outside a workspace, neither
(`web/record/` does not import composer).

- What starts a new record travels in the reference as JSON in a param (`with`): a number stays a
  number, and it survives a reload and a link. `startingValuesOf` reads it; a hand-written `with`
  that is not an object is ignored, it does not break. `useRecord(entity, resource)` accepts the
  reference and starts with those values over the defaults. **A record view of your own has to
  pass `resource`** (not `resource.id`) to receive them.

Stories: `31 · AgregarEnLaTabla`, `UnProductoEnLaCelda`, `SinSuEntidadSeAgregaEnElDialogo`,
`AgregarEnElDialogoCambiarYGuardar`; `28 · AgregarUnaFacturaAlCliente`, `SinRegistroNoSeAgrega`.
Tested that they fail: with `addingOf` always on «inline», `SinSuEntidad…` fails; with the create
that never answers, `AgregarUnaFacturaAlCliente`.

Found:

- **A block inside a web-ui `Field` lends its id to every control.** `RecordField` wrapped the
  lines and the related list in `<Field>`: each cell control (and the list's bar) took the same
  `id` and the relation's name (`useFieldIds`). A one2many goes in `FormSection title`. web-ui
  could isolate it in `EditableTable` (see requests).
- **`aria-label` inside a `Field` doubles the name**: React Aria adds both sources («Precio
  Precio»). The control is named by itself only where nothing names it (`FieldControl.standalone`,
  `RelationPicker standalone`).
- **A relation resolves to its entity by `aggregate`** (declared in `entity()`) or by the meta
  already read. Without either, a line's product is not «declared» and the line goes to the dialog
  until the meta arrives. `productos` declares `aggregate: "Producto"`.

- **«Agrupar por» in the «Buscar más…» chooser** was there (the whole bar) but nothing tested it:
  `09 · AgruparEnElSelector` groups by city, opens a group and chooses from there (fails if the
  bar does not receive the groups).
- ~~**A date with time is edited as text**~~ (solved, see «The company's time»).

### Requests to web-ui that come out of this

- ~~**Escape in the bar's panel (filters, group) inside a `Dialog` closes the `Dialog`**~~
  (solved in web-ui 1.7.2): `09 · AgruparEnElSelector` closes the panel with Esc and checks that
  the chooser stays (fails with 1.7.1).

- ~~**`EditableTable` / `LineItems`**~~ (web-ui 1.7.1: `FieldBoundary`) — isolate the `Field`
  context for the cells.
- ~~**`LineItems`**~~ (1.7.1) — a column with `text` and no `cell` drew the raw `value`.
- ~~**Controls inside a `Field` with `aria-label`**~~ (1.7.1: `controlName`) — the name came out
  doubled.

## web-ui 1.8 and 1.9 (2026-11-04)

- **`Record placement`** — `EntityRecord` says where it is mounted: `card` in a modal (it is
  already a card), `page` on the page and the panels; the peek is compact and never carries a
  sheet. Before, web-ui guessed it from the rail (breadcrumbs, pager, actions), and the rail
  changes with the record on screen: the pager goes away when typing starts, the actions arrive
  after loading. The sheet appeared or went away, everything inside was remounted and the field
  lost focus. Composer has no «window» surface of its own (`page | panel | peek | modal`), so
  there is no separate case for it.
- **Heavy faces are loaded on use** (calendar, gantt, the builders' JSON editor). The framework
  does not import them directly. Measured with `make storybook` (minified, no gzip): a list's
  chunks, `List` + `EntityList`, went from 1 130 + 551 KB with 1.7.2 to 385 + 129 KB;
  `RecordCalendar` (299 KB), `RecordGantt` (271 KB) and `JsonEditor` (422 KB) stay apart and are
  downloaded only when shown.
- **The dark rail** with only the stage no longer changes with the first letter: it arrives by
  itself.
- **1.9: `Record.Audit`** speaks like the form (a label and its value, the person as `UserChip`).
  The author is optional: `EntityRecord` passes it only when the record says it, instead of the
  «—» that 1.8 asked for. The date goes the way the framework writes it in the rest of the
  record's facts.

## The forge console's gaps, closed (2026-11-04)

Those in the «The forge console migrated» table that were this package's, with their story:
`38 · Lo que forge todavía hacía a mano` (choosing «ninguno», not offering those already shared, a
Command with two keys and a disabled button), `11 · ConLaBarraDeLaAplicacion` and the tests
`cache`, `entity`, `view` and `edit`.

- **Two keys in the route** — `pathFor(route, id, body)`: `{id}` is the record's key and any other
  `{name}` is the body field with that name. sincpro_framework reads a route parameter as a DTO
  field (`{...body, ...path_params}`), so the body already names it. A missing key is a screen
  error, said before sending anything. It also holds for a nested create (`POST
/tenants/{tenant_id}/projects`).
- **«Ninguno» and `exclude`** — web-ui's `Picker` does not know how to empty a choice, so
  «ninguno» is the first option while nothing is typed. `exclude` is applied by the server; it
  needs the meta's key field, so without a known meta the first page arrives without excluding and
  the reading starts again when it arrives (the first attempt read the meta from the store in the
  same render in which it was saved and never asked again: the story caught it).
- **The cache** — it forgot by text prefix: `/facturas` deleted `/facturas-events`. Now by whole
  route or below, and each segment of the written route is a forgotten collection.
- **⌘K with scope and lazy views** — `entityView` accepts `search: { params }` and `load`. The
  promise of `load` is kept: the second opening is the same component (otherwise it would
  remount); if the chunk did not arrive, it is asked again.

- **Saving by speaking `Edit`** — `entity(…, { edit: "PUT /facturas/{id}/edit" })`: the route of
  sincpro_framework's `Edit` (`EntityEdits`) serves all three things, according to its `action`.
  `keep()` sends `save_draft`; `save()` sends `save`, with the whole record as the form has it, the
  changed fields, the draft version read and the saved version it started from; `discard()` sends
  `discard`, which also deletes the server's draft (before it was only forgotten here and came back
  with the next read). Without `edit`, saving still sends the changed fields with the version to
  `save`. The stories' server speaks the three actions (`12 · GuardarHablandoEdit`,
  `DescartarBorraElBorradorDelServidor`).
- **A key written on create** (a tenant's slug) — it already traveled: `creationOf` discards only
  the meta's FIXED `readonly`, so the backend publishes it with `readonly_when` (read-only when
  the record already exists), not with `readonly`. Deciding it with the form's state
  (`readonly_when` over the new record) was tried and reverted: a currency chosen and then locked
  by the lines stopped traveling on create. The test pins it with the two cases.

### Still open, with owner

- **Live data** (`useLive`: subscribe to an entity's facts and read again) — the contract is
  missing: sincpro_framework
  [#201](https://github.com/Sincpro-SRL/sincpro_framework/issues/201) (events over SSE) is still
  open. The client side already has where to plug it in: `cachedTransport.invalidate` and each
  reading's `reload()`.
- **A «reference to another entity» field** that draws the person or the link by itself — waits
  for the meta of [#230](https://github.com/Sincpro-SRL/sincpro_framework/issues/230) (open).
  Today it is declared by hand with `summary: { person: true }`.
- ~~**web-ui `Picker`** — no way to empty a choice; «ninguno» stands in as an option.~~ Done
  (2026-11-06): web-ui 2.1's `Picker onClear` — a × beside the name, or the name erased and the
  field left. `EntityPicker onClear`, and a record's many2one that is not required can be emptied
  (story `41 · UnaClaveOpcionalSeQuita`); `none` stays for an empty choice with a word of its own.
- **Per-row actions in an aggregate's lines** (`RecordLines`) — they do not go: the lines travel
  whole with their record and have no Commands of their own (adding, removing, undoing and
  reordering are the screen's). A one2many that is ANOTHER entity (`RelatedList`) already has
  them: it is an `EntityList` and accepts `commands` / `rowActions`. A screen action on a line
  would need web-ui's `LineItems` to draw it.
- Gaps 4 and 5 (forge), 15 (composer) and 16 (web-ui) were not touched.

## Everything opens in the workspace, and the front generates the id (2026-11-04)

Found when reviewing the modals: inside an application with composer, a hand-written
`EntityPicker` (the forge console's, `group_views` and `user_views`) opened web-ui's fixed
`Dialog` on «Buscar más…» and had no «Abrir en…»: only `RecordField` read how to open from the
view. And a new record of an entity with `edit` could not save a draft or be created through
`Edit`, although sincpro_framework contemplates it. Stories `39 · Todo se abre en el workspace`
and `17 · NaceConElIdQueGeneraElFront`; tests `ids` and `entity`.

- **The pickers read the workspace by themselves** — `EntityPicker` and `EntityTags` use the
  view's opening (`RecordOpening`, the one `entityView` gives) when the screen does not pass
  `onOpen` / `onBrowseAll`: the chosen one opens where the workspace puts it and «Buscar más…» is
  `api.pick` of the entity's list. What the screen passes still wins. `chooserIn` is left for
  whoever wires it by hand. The own chooser is left for a picker outside a workspace and for a
  line: the lines editor gives an opening **without** `choose` (also to the screen's own controls)
  and `ownChooser` asks for it anywhere else.
- **The chooser carries the picker's cut** — before, even when opened in the workspace, it offered
  the WHOLE entity: neither the `criteria`, nor the `exclude`, nor the scope of the named list.
  Now it travels in the reference (`chooserRef(query, scope)`, param `scope`: it survives a reload
  and a link) and the entity's view gives it to its list (`ListScopeProvider`), which `useListing`
  adds as one more scope — also to the list the application writes. Read from a URL it is untyped
  text: it is read with criteria's `readExpression` and one that cannot be read is not a cut. What
  does not travel from a named list is its columns and its title.
- **UUID v7 from the front** — sincpro_framework creates a new record under the `id` the client
  names («a UUID v7 it mints»); the draft and the saved record share it. `useRecord` generates
  that id (`newEntityId`, 32 hex, the same format and order as `new_entity_id`) once per new
  record, when the entity declares `edit` and its key is `id`: `keep()` saves the draft of a
  record that does not exist yet, `save()` saves it through the same `Edit` route and the hook
  becomes that record. A retry names the same record, never a second one. A new record's `values`
  do not carry what the framework writes (`id`, stamps), which `Edit` rejects. **Without `edit`
  no id is sent**: a `create` DTO is the application's and might not have it (no contract is
  invented); nor when the key is another field (an invoice's number, which the server sets). A new
  line still travels without id.

### Still open, with owner

- **Modal or window to open a related record** — composer's modal moves by its title but is not
  resized; the window is. Composer's README says a many2one opens in a window and web-ui's guide
  says modal (noted in «Composer 1.4 and web-ui 1.0»). Today the first of `targetsFor` is still
  the modal; deciding it belongs to the two guides, not to us.
- **sincpro_framework — `PreviewEntity.id`** is «the saved record being edited; `None` for a new
  one»: a new record with a saved draft is previewed with `id: null`.

## Typed commands and the core without React (2026-11-05)

Phase A of [`prd/PRD_01_generated-domain-and-client.md`](prd/PRD_01_generated-domain-and-client.md):
what does not wait for the backend's contract. Tests `command` (the compiler finds the errors:
each `@ts-expect-error` fails the build if the type stops catching it) and `index`.

- **`entity<T, C>`** — `C` (`CommandBodies`) says what each Command is sent with, by name.
  `useCommand(issues, "send").run(id, { mesage })` and `<CommandButton command="sned" …>` do not
  compile, and neither does a typed Command without a route (`EntityRoutes<C>` requires it). By
  default `C` is the loose shape as always, and a typed entity still works where `Entity<T>` is
  asked for: nothing that existed changes.
- **Writing the type arguments leaves the loose shape.** TypeScript does not infer a part: with
  `useCommand<Issue, Respuesta>(…)` (what forge does) `C` and the name go back to the default. For
  it to check, no argument is written. The answer typed from the contract (`output`) is left for
  when the generator arrives: a third parameter of `Entity`, without breaking `C`.
- **`useRowCommands` is not typed**: `Listing<T>` does not carry `C`. It stays with loose names.
- **`@sincpro/web-framework/core`** — the core's subpath: a script or a Node test imports it (and
  the client to be generated) without loading React. Checked: after `make build`,
  `import("@sincpro/web-framework/core")` from Node gives `restTransport`, and `dist/core` imports
  neither React nor web-ui.

## Generated from the contract: DTOs, client and entities (2026-11-05)

Phase B of [`prd/PRD_01_generated-domain-and-client.md`](prd/PRD_01_generated-domain-and-client.md).
`sincpro-web generate <contract.json> --out <folder> [--domain <name>] [--base <path>]` reads the
contract exported by sincpro_framework 3.32 (`export-client-contract`, #243) and writes
`domain.ts` (the DTOs, types only), `client.ts` (each operation as data and
`clientOf(transport)`), `entities.ts` (an `entity<T, C>()` per model that is listed) and
`contract.json` (the snapshot, for `metasOf`). Tested against forge's REAL contracts
(`stories/support/forge-contract/`: `project`, `auth`, `sandbox`): 3 345 lines in total (counted
with `wc -l`), which compile against today's API and are compared byte by byte (test `codegen`,
`make codegen-fixtures`). Story `40 · Desde el contrato` builds a screen from the generated code
alone: the list and «Enviar» without a hand-written route.

- **A record brings all its fields except its relations.** The contract of a forge model marks no
  field as required (all have defaults), but the server writes the whole record; only a relation
  (`one2many`, `many2one`, `many2many`) arrives when the read expands it. A read with a field mask
  brings less: the type says what a default read brings.
- **Each route comes from what the operation IS for its entity** (`role`), never from its path:
  the list is its `search`, the record its `get`, `edit` and `preview` theirs. With two of the same
  role and none `own`, the generator does not choose and says so in the file (forge: none today).
- **A command carries its record where its body names it** (`target`, `bodyFor`): the id goes in
  that field and `pathFor` takes it from there, whether it is in the route
  (`/issues/{issue_id}/messages`) or not (`POST /issues` with `project_id`). forge's `revokeShare`,
  written by hand, comes out on its own: `unshareProject` with `target: "project_id"` and
  `tenant_id` in the body.
- **criteria is imported, not written**; only the definitions that something reaches are written;
  two things with the same name in TypeScript are rejected, naming both.
- **`--base` strips the version** (`/v1`) that the export puts on each route and the transport
  already prepends; a route outside that base is rejected. **`--domain`** gives the entities' short
  key (`project:issue`): the contract's `context` is the bus's name (`sincpro-forge-project`) and
  the key is the workspace's business, so it is resolved here.
- **`tsc-alias` rewrote the texts the generator emits** (`from "@sincpro/web-framework"` came out
  `from "../index.js"` in the generated code): module names are built in parts.

### What the contract or the transport still do not allow

- **A GET that is neither a page nor a record** (`GET /me` in `auth`, two in `sandbox`) has no
  method: the `Transport` reads a GET only as `list` or `one`. A Query read in the port is needed
  before generating a method for it.
- **A command that creates with a chosen key** (`CommandRegisterProject`, with `project_id` a
  slug) comes out with `target: "project_id"` like one that runs on a record: `targets` does not
  distinguish «create with this key» from «run on this record». It works (`run(newSlug, body)`),
  but reads oddly; it disappears when forge creates through `Edit` (its iteration 6).
- **An entity's history** is not deduced: forge's is a `search` of `ProjectEvent`, not the
  `events` role. `history` is still declared by the screen.
- **The old-snapshot notice** (`onVersionDrift`) waits for a design: a `Meta` does not carry its
  version (`versionOf` reads it from the contract) and the library does not write to the console.

### With sincpro_framework #244

The contract is named by `bounded_context` (the prefix of each identity) and `alias` (the name
under which the gateway publishes it: `project`), and each value a record stores inside is one
more model, with a name (`Issue.project_snapshot` → `ProjectSnapshot`). The generator reads both
(and `context`, from a 3.32 contract): the entities' short key comes from the `alias`, without
`--domain`; only a model with `identity` is an entity (`entities.ts`, `metasOf`), and a value is a
named type. A list of keys as a target (`issue_ids`) carries no `target`: the body sends it whole.
**A value by `$ref` needs `@sincpro/criteria` 1.1**, which resolves it (`shapeOf` with `shapes`):
with 1.0.0 a screen loses a value's definition. This package asks for `^1.1.0`, and two tests pin
it: the transport reading an OpenAPI with a pointed value (`rest`) and `metasOf` over forge's
contract (`contract`) — both failed with 1.0.0.

### Requests to sincpro_framework that come out of this

- **`own`** (two operations of the same role), proposed in PRD_33 and awaiting approval.

## What was missing before the refactor (2026-11-05)

What the ROADMAP noted as «what the contract or the transport still do not allow», done, plus the
guide to adopt it: [`ADOPTION.md`](ADOPTION.md). Story `41 · Una clave que dice de quién es`;
tests `codegen`, `command`, `entity`, `rest`, `relation`, `contract`.

- **A command's answer, typed in the entity** (`Entity<T, C, A>`, `CommandAnswers`):
  `useCommand(issues, "sendIssue").run(…)` returns `CommandSendIssueAnswer` without type arguments
  (`AnswerOf`); the generator writes `A` from each `…Answer`. Writing `R` still wins.
- **A list under a record** (`/tenants/{tenant_id}/members`): `listRoute` fills each `{key}` from
  the list's parameters and sends the rest as query; without the key, it is rejected before
  sending anything. The generator no longer excludes them: `memberships` in `auth`, and
  `listTenantMembers(criteria, { tenant_id })`.
- **A GET that is neither a page nor a record** (`GET /me`): `Transport.read` (optional, so as not
  to break whoever implements the port) and `readRoute`, which says by name when a transport does
  not know how to read. The cache never keeps a read of its own. The generated client already has
  `getCaller`.
- **Per-row actions, typed**: `Listing<T, C>` carries its entity's commands and `RowCommand<T, C>`
  accepts only those names and each one's body.
- **A lone key that says whose it is** (`EntityID[Tenant]`, `relation: "auth.Tenant"` with no
  relation field beside it) is a many2one: `relationFieldOf` recognizes it with `held: false`,
  `entityFor` finds the entity by the model (`auth.Tenant` → `auth:tenant`, `Project` in its own
  bounded context, or the only one of that type), and on read its name is asked once per key
  (`useNameOf`). **What was found doing it:** the lines editor wrote `{ [key]: id, [relation]:
chosen }` — with a lone key they are the same field, and the chosen record ended up INSIDE the
  key.
- **An old snapshot is flagged**: `restTransport({ snapshot: versionsOf(contract), onVersionDrift
})` calls once per model and version when the server answers another than the snapshot's. Never
  an error.
- **`presented` keeps the typed commands and answers** (`Presented<T, C, A>`). I found it writing
  the guide: wrapping a generated entity made it loose and turned the check off.

### What is left, for the refactor

- **In a table, a lone key shows its id**: asking for a name per row does not scale; the right
  thing is for the server to expand the name on read.
- **`useNameOf` repeats a part of `useLookup`** (naming by key): unify them.
- **A list of keys** (`list[EntityID[Tag]]`, `text[]` with `relation`) has no control of its own
  yet: it would be `EntityTags` by keys.
- **Story `30 · EnElSelector` failed once** in the full suite (out of four runs): it asks for an
  option's NIT to be visible while the picker is being drawn. Alone it always passes; check
  whether the assertion should wait for the whole option.

## Open decisions

- **Transports**: REST today; JSON-RPC comes almost free (criteria's `rpcSource`). gRPC from a
  browser needs gRPC-Web or Connect in front of the `GrpcGateway`; the `Transport` port admits it,
  whether the framework serves it is to be decided.
- **OpenAPI** (reviewed against forge): reads have no schema (`GET /projects` and
  `/projects/{id}` answer `{}`, there is no `Project`), so an entity's meta is NOT preloaded from
  OpenAPI: it is preloaded with `FrameworkProvider metas` (a snapshot of the server's meta or
  `defineMeta`). Commands and value objects are well described — better than the meta: `Literal`
  and `list[str]`, which the meta sends as `unknown` —, and `metaFromSchema` + `completeMeta` read
  them. Also, the document weighs 11 MB because each list repeats criteria's schema (~620 KB)
  instead of a `$ref`: that is the framework's.
- **Measured performance**: formatting 2 000 rows × 8 fields went from 153 ms to 22 ms with one
  `Intl` formatter per language; the columns are memoized; the search text waits for a 200 ms
  pause; the meta is asked once per entity (`meta: false` afterwards).

## Split into layers: @sincpro/client-framework (2026-11-06)

What every platform shares left this package for
[@sincpro/client-framework](https://github.com/Sincpro-SRL/sincpro_client_framework) (0.1.0): the
transport (REST, memory, `readRoute`), `entity()` with its typed commands, the client contract,
the model definitions (`defineMeta`, `metaFromSchema`, `metaStore`), the ids and the generator
(`sincpro-client generate`, formerly `sincpro-web`). `Feature` and `ApplicationService` with
interceptors were also born there: a span per use case and the trace on every request. This
package imports them from there and does not re-export them (`tests/index.test.ts`).

- Staying here, because they belong to the screen: `explain` (`core/explain.ts`: a refusal in the
  words of the copy table) and `cachedTransport`, which now passes each call's headers
  (`CallOptions`) and keeps answers by the question.
- On `@sincpro/criteria` 2.0 (`selection` instead of `where`): the code did not use `.where()`.
- The tests of the transport, the entity, the memory, the meta, the wire, the contract and the
  generator now live in client-framework; the screen's stay here.
- **Left:** the own names with `where` (`ListDefinition.where`, the cut of `ListScopeProvider`,
  `listing.where`) still to align with `selection`; and the full suite still fails now and then
  under load (story 30, already noted, and in one run 09 and 29), although each passes alone.

## Towards 2.0: `selection`, services from the screen and optional telemetry (2026-11-06)

- **`selection` everywhere**, like criteria 2.0: `NamedFilter.selection`, `ListScope.selection`,
  `listing.selection` / `filter(selection)`. The bar uses web-ui's new API (`selectionOf`,
  `toggleNamed({ selection })`, `BuiltCriteria.selection`), which writes a filter per relation in
  criteria's shape (`{ through, selection }`): the backend rejected the old format `{ through,
match, where }`, and the `as Expression` cast hid it.
- **`useService(service)`**: a screen runs an application use case (a client-framework `Feature`
  or `ApplicationService`) and gets `run`, `busy`, `answer` and `error`. The trace and the report
  belong to the service. Story 42.
- **`./telemetry` (`browserTracer`) and `./errors` (`glitchtipReporter`)**: optional, built from
  the application's configuration (OTLP endpoint, DSN), their SDK loaded after the first render
  and as an optional peer. Without them nothing breaks. They wrap client-framework's adapters
  (`./opentelemetry`, `./sentry`), which work the same on mobile and in Node.
- **Intermittent stories, read in the code**: 09 and 30 asked once whether something was visible
  inside a window or a popover that was still appearing; now they wait. Story 29 walks almost ten
  scenarios in one `play` and runs out of time under load: **it remains to split it**.
- **Depends on publishing**: web-ui 2.0 (`selection` in the bar, and the builder's grouping in
  criteria's shape) and client-framework with the adapters and the single report of an error.

## The bounded context, built as in the backend (2026-11-06)

client-framework 0.3 changes how an application's logic is built: just like in
sincpro_framework, without «runtime» and without `bindServices`.

- **One folder per bounded context** (`domains/project/`): `dependencies.ts` (the type `ProjectDependencies` and
  `registerDependencies` with `addDependency`), `bounded_context.ts` (its `Feature`s and
  `ApplicationService`s typed with that type) and `index.ts`
  (`export const project = configProjectBoundedContext("project").register({ features, applicationServices })`).
  The dependencies are properties (`this.client`, `this.session`) and an ApplicationService calls
  its Features by name (`this.feature.Issues.close`).
- **It is used by name from anywhere**: `project.Issues.close(input)`; in a screen,
  `useService(project.Issues.close)` — a method is the same function every time it is read. The
  span carries the registered name (`project/Issues.close`, identity `project.Issues.close`), not
  the class's, which a production build renames.
- **Light and unfrozen**: `project` only keeps references, each service is created once when it is
  first asked for, and `project.with({ client })` / `project.scoped({ company_id })` give a variant
  that shares everything else (a test, a window of another company).
- **The process, once in `main`**: `configureProcess({ tracer, reporter, context })`, all optional.
  It is read on every call, so a bounded context can be defined before `main`.
- **The context is a port** (`ContextStore`, with the four methods of sincpro_framework's and
  `watch`): memory by default; the browser or the phone put their technology (sessionStorage, the
  screens' store, MMKV) behind the same API — `processContext.set({ tenant_id })`,
  `project.context`, `this.context` in a service. Here `useContextValues(level)` is added, which
  redraws the screen when it changes. Story 42 · `ElContextoLoVeLaPantallaYLoUsaElServicio`.
- **Depends on publishing** client-framework 0.3.0: the peer goes up to `^0.3.0`.
- **Left**: mobile on this API (today it has its own Feature with a global stack); the reads cache
  with TanStack Query, invalidated by a use case's writes; the typed domain events.

## Values on the wire (2026-11-06)

The day/instant conversions moved to **client-framework 0.4**: they are transversal — mobile reads
and types the same instant on the same wall clock — so `src/core/zone.ts` is gone and
`installTimeZone`, `timeZoneNow`, `wallTimeOf` and `instantOf` are imported from
`@sincpro/client-framework`, with the same signatures. They are not re-exported here
(`tests/index.test.ts` pins it): one zone, installed in one place. `FrameworkProvider timeZone`
installs it there.

client-framework 0.4 also brings the wire rules as sincpro_framework has them:

- **`valuesOf` / `readValues` / `rebuilt` / `pack` / `unpack`**: a decimal travels as text, a
  day is never an instant, bytes travel as `{"$bytes": …}`.
- **`Money`** (`{ amount, currency }`), with exact arithmetic.
- **`momentOf`**, and **`isDay` / `dayOf`**: a day as the server writes it, and the day it is at an
  instant on a zone's wall clock — what «today» means for a company.
- **`plainCodec`**, for a context store that persists.

Still to do here:

- `textOf` drawing a `Money` value.
- The date pickers use `dayOf` for «today», on the installed zone, not the browser's.

The line between the two: only what is transversal goes to client-framework. Formatting for a
person, the inputs and the browser's own libraries stay here.

**Depends on publishing** client-framework 0.4.0: the peer and the devDependency go up to
`^0.4.0`.

## The core, finished overnight (2026-11-06)

- **A Command's answer goes by the backend's name.** The generator (client-framework 0.5) writes
  `ResponseCancelIssue` — the output's own title — and keeps `CommandCancelIssueAnswer` as a
  deprecated alias; `stories/support/forge-contract/` was regenerated (`make codegen-fixtures`).
- **`textOf` draws a money and every digit of a decimal.** A `{ amount, currency }` value object
  reads in its currency, rounded to its decimals (`Money` from client-framework), the amount handed
  to `Intl` as text; a decimal longer than a float holds is drawn whole. An unknown code reads as
  «amount CODE».
- **A view that breaks is reported.** composer 1.6's `onViewError` tells the app; `SincproApp`
  hands it to `reportError` (client-framework) by default — the process's reporter, once, as
  `view <ref>`. A screen of its own passes `onViewError`.
- **«Today» is the company's day.** A date field hands web-ui's `DatePicker` the day it is on the
  installed zone (`dayOf(now, timeZoneNow())`, client-framework); its calendar marks that day and
  opens on it (`DatePicker today`, web-ui 2.1). Before, React Aria marked the browser's day.
- **Story 29 is four stories, one scenario each** (the list to the record; edit and save; a
  related record in a modal and from there beside it; previous and next): the long play that ran
  out of time under load is gone.
- **Depends on publishing:** client-framework 0.5 (`reportError`, the answer names), composer 1.6
  (`onViewError`) and web-ui 2.1 (`DatePicker today`); the peers here are `^0.5.0`, `^1.6.0` and
  `^2.1.0`.

## What a screen reads and writes is a use case (2026-11-06)

- **Every request the screens send is a use case of `screens`.** `FrameworkProvider` reads and
  writes through client-framework's `screensTransport`: a page is `screens/EntityReads.list`, a
  record `…/EntityReads.one`, a save, a draft or a Command `…/EntityWrites.send` — sincpro_framework's
  built-in `EntityReads`, on the client. So each one gets what any use case gets: its span, with
  its route (`http.route`); the trace on the request (`traceparent` — the backend's trace now
  starts in the screen); the process's context in `sincpro-context` (the company — before, the
  framework's own requests carried none); and a report only when it failed unexpectedly (a 5xx,
  nobody reached — a 4xx is the screen's to show). A bounded context's dependencies are not
  wrapped: there its use case is the one that runs.
- **A change of company reads every screen again, keeping what is on it.** `FrameworkProvider`
  hands the readings the process's context (`useFramework().context`): a list reads the same
  question again — its filter, order and page kept (`reading.reload()`); a record with nothing
  typed reads again, one being edited keeps what was typed (losing it is never the framework's
  decision); groups, pivots, names and the history read again. `SincproApp` forgets the cache
  first (`cachedTransport.invalidate()`, synchronously inside `processContext.set`): an answer of
  one company is never served in the other. An app with its own provider and cache forgets it the
  same way (`processContext.watch(() => cache.invalidate())`). Story `43 · La empresa viaja en
cada pedido`. **Found by the review:** the first version gave the screens another transport
  when the context changed — every reading started over, a list lost its filter and its page, a
  record what was typed.
- **Considered, not done:** forgetting by what a Command `reaches` — in forge's contracts it is
  always the Command's own entities, which the route already names: no evidence yet.

## An optional many2one can be emptied (2026-11-06)

- A record's many2one that is not required was impossible to empty: the picker could only change
  the choice. Now web-ui's `Picker onClear` (2.1) draws a × beside the name — and erasing the name
  and leaving the field empties it too —; `RelationPicker` passes it for a field that is not
  required, writing `null` in the key and in the record held beside it — in a record's field and
  in a line's cell alike (a line's key the line model does not require).
- **Found doing it:** `edit.set` built each change over the render's values, so two fields set in
  one gesture (the key and the record beside it) kept only the last. It builds on the latest now.

## A bounded context starts from its skeleton (2026-11-06)

- `sincpro-client scaffold <contract> --out src/domains/<alias>` (client-framework 0.5) writes,
  once, the files sincpro_framework's layout has — `infrastructure/dependencies.ts` (the
  generated client as `this.client`), `infrastructure/bounded_context.ts` (its `Feature` and
  `ApplicationService`), `services/index.ts` and `index.ts` (`export const project`) — and keeps
  every file already there. Proven by compiling what it writes beside forge's generated client
  (`tests/scaffold.test.ts` in client-framework). The «scaffolding» ARCHITECTURE §13 promised.

## The layers, checked (2026-11-06)

- `sincpro-client check --root src` (client-framework 0.5) is the «enforced, not recommended» of
  ARCHITECTURE §3: every import of the application resolved with its own TypeScript and
  `tsconfig` (path aliases included), checked against the layers — another bounded context only
  through its `index.ts` and only from `infrastructure/`; no React, web-ui, composer or the
  framework's screens in `domain/`, `adapters/`, `services/`; no composer or router in
  `components/`; within a bounded context, no layer imports what the table forbids (`domain/` its
  services, `services/` its components); `common` never imports a bounded context; nothing imports
  the entrypoints; and outside the bounded contexts (the entrypoints, `main.tsx`, a `lib/`) a
  bounded context is used through its `index.ts`. It follows a config of references (Vite's
  `tsconfig.app.json`), a monorepo of packages (`domains/<ctx>/src/<layer>`, a package named whole
  is its index), and it stops — never a green — on a missing root or tsconfig, a config that does
  not parse, or an alias no config resolves. The same on a phone (`react-native` is React).
  **Found by the review:** the first version read an unresolved alias as a package, so Vite's
  layout or a mistyped `--tsconfig` turned every rule off and printed green.
- **Found running it on forge's console** (read only, not changed): `domains/*/adapters/forge_*.tsx`
  import web-ui and web-framework — they are each entity's kit (`presented`), which the
  architecture puts in `components/<entity>/`; `domains/*/domain/{membership,issue}.ts` import
  web-ui; `entrypoints/console.tsx` reaches into four bounded contexts' insides instead of their
  `index.ts`. forge's to move; the check says each one with its file.

## A record screen of one's own keeps the framework's (2026-11-06)

- **`useRecordScreen(entity, { api, resource })`** — the level between `EntityRecord` and
  `useRecord`: everything the framework's record screen does, as values — read for editing, the
  workspace's breadcrumb, its name and its unsaved work told to the workspace, its history, the
  previous and next of the list it came from, and web-ui `Record`'s props (placement, name, state,
  unsaved work, the refusal in words — `explain` —, the audit). PROPS, never components: web-ui
  finds a record's regions by type. `EntityRecord` is written over it. Story `44 · Una pantalla
de registro propia`.
- **Found measuring the purpose against forge's console:** the four files PURPOSE named are gone;
  what is left in `src/shared` says what was missing — `record_screen.tsx` (this hook, 150
  lines), `value_lines.tsx` (a list of plain values inside an embedded field, edited with
  `LineItems`: the lines editor only knows lines of a model) and `action_table.tsx` (per-row
  actions on a record's parts: `RecordLines` takes none).
- **A list of values inside a record is written as lines** — `field.embedded(definition, { many:
true })` (a project's channels): `RecordField` draws the lines editor over the embedded
  definition, each value with its local key, the whole list back through the record's save. It
  drew nothing before. Story `45 · Valores dentro de un registro` — forge's `value_lines.tsx`.
- **A record's part is acted on from its row** — `RecordLines rowActions` (handed to web-ui's
  `List.Table`, where web-ui takes them — on the root a spread dropped them unseen): a group's member, a
  project's share, each with its button, running a Command of the record (the parts have no route
  of their own). Story `46 · Actuar sobre una parte del registro` — forge's `action_table.tsx`.
- With these three, what forge's `src/shared` still holds is forge's own (its session and access,
  its slugs, its transport) or waits for the backend (a person drawn across bounded contexts, #230).

## forge on 2.1 (2026-11-06)

forge's console (`~/dev/sincpro_forge/web`, 31 files) moved from web-framework 1.0, web-ui 1.11,
criteria 1 and composer 1.5 to web-framework 2.1, web-ui 2.1, criteria 2, composer 1.6 and
client-framework 0.5; its backend from sincpro_framework 3.31.1 to 3.32.0. On a branch of forge,
uncommitted.

- **The upgrade is one move.** 84 type errors, every one of them a name that left this package
  for @sincpro/client-framework (`entity`, `Transport`, `pathFor`, …). Moving the imports was the
  whole migration: typecheck, its 9 tests and its build green. Written in `ADOPTION.md`,
  «Upgrading from 1.x».
- **The contract comes from forge itself.** `make contract` exports it from the REST gateway forge
  serves (`export-client-contract sincpro_forge.entrypoints.http:rest web/contracts`) and
  `make client` generates `src/domains/<context>/generated/`, reproducibly. Its `auth` and
  `sandbox` are byte for byte `stories/support/forge-contract/`; `project` differs only by its
  MCP bindings (the fixture was exported with both wires) — the stories run on what forge serves.
- **The layers, checked on a real application.** `sincpro-client check` found 10 breaks: a
  `presented()` and the tones (web-ui's) in `adapters/` and `domain/`, and the console importing
  two bounded contexts' insides. Moved to `components/`, with an `index.ts` per bounded context:
  none left, and `make doctor` is in forge's `verify-format`. The rule held as written.
- **sincpro_framework 3.32 closed a workaround of forge's**: `FastApiGateway` points every list
  at one `Criteria` (`criteria_by_reference`, 2.5 MB per route before, is gone).

What the generated entities still lack against forge's hand-written ones, with its owner:

| #   | Gap                                                                                                                                                                                                                                                                                                                                                                                                           | Owner                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| 1   | ~~An entity edited through `Edit` was generated reading its record without the caller's draft~~ (`one: "/projects/{id}"`): a draft kept on one visit never came back. **Solved** in the generator (`?draft=true` when the entity has `edit` and its `get` takes `draft`), release pending; forge's hand-written entities said it already                                                                      | client-framework                      |
| 2   | ~~Where an entity's history is~~: forge wrote `history: { route: "/project-events", type: "Project" }` by hand. **Solved**: each entity declares its `DomainEvents` (`GET /projects/{id}/events`), the contract publishes it as role `events`, the generator writes it as the entity's `history` and `useHistory` reads that route.                                                                           | —                                     |
| 3   | ~~A related record's shape: the contract typed a `many` relation as an array, a read answered a page~~. **Solved**: sincpro_framework publishes it as the collection a read answers (`{items, count, cursor}`, `reference: true` for one that is not a part), the generator types it `EntityCollection<X>` (from an old contract too), and `relatedOf` is client-framework's `collectionOf`; releases pending | sincpro_framework, then the generator |

Done in forge (2026-11-07): the generated entities and wire types in place of the hand-written
ones (commands renamed: `move` → `setProjectTenant`, `cancel` → `cancelIssue`, …), each record's
history from its `DomainEvents`, what a caller sends typed as `<Name>Input`, and the rules a
screen used to keep (`runnable`, `closed`) computed by forge. Next: `src/shared`'s `record_screen.tsx`, `value_lines.tsx` and `action_table.tsx` replaced by
`useRecordScreen`, `field.embedded(…, { many: true })` and `RecordLines rowActions` — then walked
against a running forge.

## A relation with a million children (2026-11-06)

How a to-many reads, counts and travels at any size — the same words in every repository
(@sincpro/client-framework's `UBIQUITOUS_LANGUAGE.md`: collection, part and reference, format,
export). On branches, uncommitted; the client side needs the next releases of criteria and
client-framework.

- **sincpro_framework**: a to-many is declared `EntityCollection[Line]` — recommended, a list
  works too —, immutable, edited the way a string is (`append`, `extend`, `remove`, `replace`);
  a parent's page of children is read with `LATERAL … LIMIT` on PostgreSQL (one parent with
  1 000 000 children: 376 ms → 6.9 ms for 40 of them), counted to a cap («at least 1000»), and a
  relation read whole is said in the log past ten thousand, never refused. A search's page
  travels as JSON or as Parquet (`format`; `auto` past `parquet_above`, a million, for a caller
  that reads Parquet), the cursor and the count in the file's footer. `Export[Entity, Streamed]`
  stays the word for «everything, as a file».
- **@sincpro/criteria**: `restSource({ decode })`, the seam another format plugs into;
  `FieldMeta.reference`.
- **@sincpro/client-framework**: `EntityCollection<T>`, `collectionOf` → `HeldCollection` (the same
  immutable edits), `isPartial`, `countOf`, `relatedCriteria`; `restTransport({ decoders })` and
  `@sincpro/client-framework/parquet` (`parquetDecoder`, over `hyparquet`): a Parquet page reads as
  the JSON one, each value as the wire writes it; the generator types a to-many
  `EntityCollection<X>`, an export as a `Download`.
- **Here**: `relatedOf` over `collectionOf` (the same rule as the backend's `is_partial`), a
  relation that only references other aggregates is never offered as lines to edit
  (`isReference`, `editableLines(value, field)`) — the backend would ignore them on save —,
  «Showing 2 of at least 1000» when the count is a floor, and `useRelated` asks through
  `relatedCriteria`, so a relation by a business key (`parent_field`, `related_field`) lists its
  records.

Next: an «Export» action on `EntityList` when the entity declares `export`, with its story; and
`FrameworkProvider` documenting `decoders: [parquetDecoder]` for an application whose lists may
ask for millions.

## Every screen follows every write (2026-11-12)

forge's console moved its actions to client-framework Features (use cases over the generated
client). Those write through `restOperations`, not through the screens' transport. So
`<SincproApp>`'s cache never heard them, and a screen that reloaded after «Cancel» read the old
issue for up to 30 s. forge worked around it by putting one cache under both doors
(Sincpro-SRL/sincpro_forge#23). Lists open beside never learned anything at all.

- **@sincpro/client-framework** (Sincpro-SRL/sincpro_client_framework#42): every write a transport
  of the framework sends is announced on the process's change feed (`processChanges`: `{ method,
route }`), whoever sent it. A preview or a dry run announces nothing (`changeOf`).
- **Here**:
  - **The rule.** What a write touches moved from the cache to `core/changes` (`touchedBy`,
    `touches`), and the cache, the readings and the names share it.
  - **The cache.** `cachedTransport.changed(change)` forgets as a write through it does, and
    `<SincproApp>` follows the feed with it. The cache is `bindableTransport`: since
    client-framework 1.8 a run binds only what says it may, and a context read through the cache
    lost its `sincpro-context`. Story 43's own transport says it too.
  - **The readings.** `useWrites(route)` counts the writes that touch a route, and every reading
    adds it to what it reads by, as it adds the company: `useListing`, `useRecord` (only with
    nothing typed: losing an edit is never the framework's decision), `useHistory`, `useGroups`,
    `usePivot`, `useNameOf`. Story 47.
  - **Actions.** `ServiceButton`: a use case as an action, with `CommandButton`'s gesture drawn
    once (`ActionButton`). Its dry run is the use case's own (`rehearse`). Story 48
    (Sincpro-SRL/sincpro_web_framework#28).
  - **N records** (Sincpro-SRL/sincpro_web_framework#29). Names are asked through one book per
    transport and company (`nameBook`): the keys asked in one tick go in one request per entity
    (`in`, in slices of 100), and are forgotten when a write touches their entity. The cache
    shares a question already flying: the request is cancelled only when every reader gave up,
    and a write while it flies keeps its answer from being stored. The ROADMAP's «asking for a
    name per row does not scale» is solved by batching, without waiting for the server to expand
    names.

Next: server-pushed changes, the same feed fed by sincpro_framework#201
(Sincpro-SRL/sincpro_client_framework#44); a cross-tab feed over `BroadcastChannel` when two tabs
must agree.

## What quipu found (2026-11-16)

quipu, a reference application on the whole stack (a professional association's portal: members,
dues, courses, a shop, a public site and its back office), listed what this package made hard
(Sincpro-SRL/sincpro_web_framework#34). Each item was checked against the code first; four of
the ten were pieces that existed already or a wrong reading of one.

- **Fixed here**:
  - **Editing a stored record through `Edit`.** The form sent the record whole — `id`, `version`,
    `created_at`, each line's own. sincpro_framework 3.36 refused a field the framework writes at
    every level; 3.37 (sincpro_framework#262) leaves that echo out but, rightly, still refuses a
    relation read as a page written back. A stored record could be created and never edited. Now
    a stored record sends what changed, without what the model marks `readonly` (a line keeps
    its identity): `editedOf` — right on both versions. The fake server's `Edit` filtered
    `values` by `changed`, which hid it; it now reads values as 3.37's `Edit` does (`applied`),
    and story 12 (an invoice whose lines came as a page) fails without the fix.
  - **What composer#15 left here.** A record's name the screen's way, for a model with no
    display field (`entityView title`, `EntityRecord title`, `useRecordScreen` /
    `useRecordInWorkspace` `{ title }`); a reference reads as the view's name while its record
    is a machine's key (a UUID v7), as its key otherwise; a list opened under a cut says whose
    it is (`scopedRef(entity, cut, name)` → «Facturas · Globex Bolivia» in its heading and tab).
    Story 50.
  - **The contract's widget.** `RecordField` and the lines editor honour `widget: "textarea"`
    (web-ui's `TextArea`), except in a cell. Only the framework's own names: one an application
    registers is drawn with `as`. Story 49.
  - **«Group by» chosen by the screen.** `EntityList groupable`, `EntitySearchBar groupable`,
    `defineList({ groupable })`: among what the model lets split the set, in the screen's order.
    Story 19.
  - **A key alone, named.** `RelatedRecord` asks a bare key's name (`useNameOf`); it used to
    show the key. Story 50.
  - **A fact that points at another record is a link.** `factsOf` draws a many2one of a declared
    entity as web-ui's `RelationValue`, opening where the view says (`RecordOpening`); of an
    entity nobody declared it stays the text it was. Story 50.
  - **What other records hold of this one.** `useCount(entity, criteria)` — the server's count,
    a listing of one row that follows the context and writes — and `scopedRef(entity, cut)`, the
    entity's list as a reference opened under a cut (client-framework's `SCOPE_PARAM`, which
    `entityView` already applied to any list). Story 50.
  - **Values outside a model.** `numberTextOf`, `dayTextOf`, `instantTextOf`, `moneyTextOf`
    (what `textOf` used privately) and `useTextOf()` bound to the provider's locale.
  - **Reading through a use case.** `useServiceReading(useCase, args, { follows })`: on mount,
    again on other arguments, another context or a followed write; never another argument's
    answer, the last question wins. `useService` stays the action's. Story 51.
  - **Discoverability.** `docs/ADOPTION.md`: the pieces not to write again, which way a screen
    runs each way of calling the backend (aligned with client-framework's guide, `docs/WEB.md`),
    how to test a screen, and where a public site stands. `useService`: a use case that answers
    nothing answers `null`; `undefined` is a failure (client-framework#51 item 1).
  - **composer 1.7 and web-ui 2.2.** On a phone `targetsFor` offers neither a side panel nor a
    window — composer opens both as the page — and the screens that draw «Abrir en…» follow the
    mode (`usePhone`); `EntityList`'s stand-in workspace has a `layout`. The composer floor is
    1.7. web-ui 2.2 opens the cuts panel in the overlay layer: stories 06 and 20 looked for it
    in the canvas and failed until they looked in the page.
- **Asked of sincpro_framework** (Sincpro-SRL/sincpro_framework#261):
  - a widget for an integer that is not a quantity (a year, a code): `Intl` groups four digits in
    `es-BO` («2.026») and the client cannot tell a year from a count;
  - `groupable` off for the fields that mean nothing to a person (`correlation_id`,
    `causation_id`, `entity_version`) — the type alone makes every scalar groupable;
  - a file / image kind in the Meta (`kind: file|image`, accepted types), which this package will
    draw with web-ui's `ImageInput` / `DropZone`;
  - the context's event subclasses in the contract, so `historyOf` labels a fact's own fields
    and reads who did it and what moved (`by`, `moved`, a tone per kind);
  - a generic `Delete`, which `EntityRecord` would offer.
- **Asked of client-framework**: `FieldOptions.widget` (a hand-written definition cannot say
  it: story 49 spreads it in); `entity.listRef(cut)`, where `scopedRef` belongs with the other
  references; a memory server that speaks `Edit` as sincpro_framework does.
- **Asked of web-ui** (Sincpro-SRL/sincpro_web_ui#28): `Record.Smart` without a count shows «—»,
  right for «not known yet» and wrong for a single link — a link is `RelatedRecord`.
- **Still here**: data loaded on the server and hydrated (with the server-state cache); sections
  in `EntityRecord` (the Meta publishes none).

## sincpro_framework 3.37 and client-framework 1.12 (2026-11-16)

sincpro_framework 3.37 (Sincpro-SRL/sincpro_framework#262–#265) publishes the generic `Delete`,
a trash (`Archive`, `Restore`, `Purge`), a record's life as facts, every fact saying who did it
(`actor`) and who the record was (`entity_display`), a history readable with no code (`name`,
labelled envelope, a subclass's fields labelled), «group by» off for identities, versions and
trace ids, and `EntityRef`. client-framework 1.12 gives the entity its `delete` route and sends a
`DELETE`'s fields in the query string — the wire reads them only there, and 3.37 refuses them in
a body.

- **Here**:
  - **«Delete» in the record.** `useRecordLifecycle(record)` — what the entity declares of the
    record's own lifecycle, each action sending the version read (`origin_version`) and
    rehearsing with the same body —, `RecordLifecycle` drawing it with `ActionButton`'s gesture
    (the server's dry run before «Hacerlo»), and `EntityRecord` showing it and closing the
    surface once the record is gone. `useRouteCommand` is `useCommand`'s machinery for any write
    route. Story 52.
  - **History.** `historyOf` reads who did it (`actor` → `by`, which web-ui's activity draws) and
    keeps `name`, `actor` and `entity_display` out of the detail; the labels of a fact's own
    fields now come from the contract.
  - **client-framework 1.12.** The floor is 1.12. Its generator writes by layer since 1.10
    (`domain/generated`, `adapters/generated`), and the fixtures of story 40 were still the flat
    files of 1.9: `make codegen-fixtures` writes the layered ones now.
- **client-framework 2.0** (Sincpro-SRL/sincpro_client_framework#55) — and so web-framework 3.0,
  its floor a major:
  - **The trash.** `useRecordLifecycle` and `RecordLifecycle` add «Mover a la papelera» on a
    record outside the trash (`entity.archive`) and «Restaurar» on one in it (`entity.restore`,
    `archived_at` set), both on the click — they can be undone; `EntityRecord` closes the surface
    after an archive. `trashOf(entity)` is the entity's own list asking `archived: "only"` —
    the backend's trash is the list route naming it — and each of its rows offers «Restaurar»
    (`RESTORE`, the entity's `restore` route run by `useRowCommands`). Story 53, whose fake leaves
    an archived record out of every reading that does not ask for it (`archived`, else a selection naming `archived_at`), as the backend does.
  - **`entity.listRef(cut, name)`** replaces `scopedRef`; `SCOPE_NAME_PARAM` and `scopeNameOf`
    are client-framework's (one door). **Removed here: `scopedRef`, `SCOPE_NAME_PARAM`,
    `scopeNameOf`.**
  - **`ResourceRef`**: client-framework names the workspace's reference as composer does, and
    `EntityRef` is sincpro_framework's text `bounded_context.Entity:key`.
- **Waiting**: an `EntityRef` field drawn as a link, resolved with `Resolve` — the Meta does not
  mark a field as one yet (asked of sincpro_framework, #261).

## quipu on 3.37 (2026-11-17)

quipu (a reference app on the whole stack) moved its screens onto `useRecordScreen`,
`EntityRecord`, `RecordField` and the text helpers, and reported what it still wrote by hand
(Sincpro-SRL/sincpro_web_framework#39). Almost all of it needed nothing from the backend: the Meta
already publishes it.

- **Here**:
  - **History.** An edit (`EntityUpdated`) reads «Concepto: Cuota → Cuota de noviembre», each field
    in the word it had then (`field_labels`) and each side as the record's own model writes it (a
    choice by its word, money as money); `changes` and `field_labels` never reach the detail as
    JSON. Each fact takes a tone by its `name` — whole or its last part —: the framework's own
    (`FACT_TONES`: deleted, archived, restored) and the application's
    (`presented(entity, { facts })`). `useRecordScreen(…, { history: false })` reads none, for a
    screen that draws its own. Story 54.
  - **A record of an entity nothing can save is read only, whole** (`Editing.writable`): without
    `edit`/`save` (or `create` for a new one) every field is, whatever its hints say. «Agregar» on
    a relation still follows the relation's own hint: adding stores another record. Five story
    fixtures edited records of entities with no write route; they declare one now.
  - **A record says each thing once.** `EntityRecord` leaves out of its fields what its head
    already says — the name, the state, the type — while it cannot be typed in; the framework's
    stamps (`STAMPS`: version, created and updated, by whom, `archived_at`) are the audit's and
    the activity's. One column, label over value, on a phone (`usePhone`): web-ui's grid does not
    narrow by itself.
  - **An embedded value from its definition.** `formOf` gives each value object (not a money) as
    a section (`sections`), `EntityRecord` draws its fields, `RecordField` draws `recibo` whole or
    `recibo.numero` alone (written back into the value whole), `factsOf` names them by path, and
    `textOf` reads one as «N.º de recibo: 0042 · Emitido: 16/11/2026», never as JSON.
  - **A related list inside a record** uses the related entity's columns
    (`presented(entity, { columns })`), else its fields without the stamps and without an
    identity that is not its name; ten records or fewer have no search bar (kept once shown).
    The row's link and «Abrir en…» move to the column that names it when the identity is not shown.
  - **Cells by type**: a choice is a `Tag` in the tone the application declared
    (`presented(entity, { tones })`, neutral otherwise), a yes a check and a no nothing, an amount
    the model draws as money (`widget: money`) money. The same tones colour a row's state tag and
    the record's head.
  - **Money with no currency of its own** is written in the business's (`currency` on
    `FrameworkProvider` / `SincproApp`), rounded to cents without one.
  - **Dates day first.** `DD/MM/YYYY` and `DD/MM/YYYY HH:mm` by default, assembled from the parts
    so no locale reorders them; `dateStyle: "literal"` writes the month in words, which
    `SincproApp` uses on a phone. Cells, fields, facts and `useTextOf` follow it.
  - **A refusal in the application's words**: `explain` heads it with the copy's word for its
    `kind`, says the server's `detail`, then the copy's next step for that kind
    (`failure.next`) — the server's `guidance` only where the copy has none (`invalid`, `domain`:
    only the use case knows how to fix its own refusal). The story fakes spoke `title` for what
    happened; they speak `detail` now, as the backend does.
  - **Totals at a list's foot.** A column the model adds up (`total`: sum, avg, min, max) declares
    web-ui's `aggregate` with its own format, and the table draws the foot; `sumsOf` — what each
    group adds up — reads `total` first and `measuresOf` asks the server with its function. The
    foot adds up **the rows in hand**: while they are not the whole set the list says «Totales de
    esta página». Story 55.
  - **`summary` for names that are not English** is documented where a developer looks (README,
    ADOPTION, `summaryOf`).
- **sincpro_framework 3.37.1, criteria 2.2.2, client-framework 2.2** (#266, #56) — the
  floors are client-framework 2.2 and criteria 2.2.2:
  - **«Group by» works against the real backend.** There is no read of groups of its own: a
    `Search` whose criteria groups answers `groups` on the same route, first, beside the records
    (3.37.1 — #268 is in its tag; 3.37.2 only documents it); criteria reads them by name (`groupsFrom`) and client-framework's `restTransport`
    sends a grouping criteria to it, as `memoryTransport` answers it. `useGroups` and `usePivot`
    ask the same question as before. The stories' REST wire (`stories/support/rest.ts`) answered
    a grouped list with the groups IN the records' place; it speaks the backend's shape now,
    story 19 groups over it (`PorEstadoSobreRest`), and `tests/groups.test.ts` reads an answer
    written by hand as the backend writes it. Still to do: the same on quipu's running backend.
  - **The words of an event's own fields** are its definition in the contract (3.37.1):
    `FrameworkProvider events={eventMetasOf(contract)}` (client-framework 2.1), and `historyOf`
    names a fact's fields by its `name`'s definition before the route's.
  - **The language travels.** `FrameworkProvider` puts its `locale` in the process's context as
    `lang` (never over one the application set), so what the server writes in the call's
    language — a dry run's «Se eliminará «F-0042»» (3.37.1, `data.display` beside it) — comes in
    the screen's. A `Delete` of the domain's own says more than the generic one («sus facturas no
    se tocan», story 52): the server's text is kept, never replaced by the copy's. quipu's
    `RegistroSimple.would` can go.
  - **`summary` stays the client's** (`entity(…, { summary })`): sincpro_framework does not
    publish which field is the state, the type or the description — decided in #266.
- **Waiting**: the total over everything filtered, answered by the server — groups bring their
  `measures`, a list's foot without grouping has no reading of measures yet.
- **Asked of web-ui**: `Record.Smart` without a count draws «—» («not known yet»); a single link
  draws none. Until then a single related record is `RelatedRecord`, documented in ADOPTION
  (Sincpro-SRL/sincpro_web_ui#28). `List`'s `totals` goes on `List.Table`, like its row actions:
  on the root it is dropped in silence.

## web-ui 2.3 (2026-11-17)

- **The floor in development is 2.3** (the peer stays `^2.1.0`: nothing here needs 2.3). Every
  story passes on it. Its new `--ui-*` tokens and `data-ui` parts reach the workspace by
  themselves: `webUiSkin` dresses the composer with web-ui's pieces (`Peek`, `Dialog`,
  `Missing`), never with classes of its own, and the framework's cells draw web-ui's `Tag`.
- **A grouped question answered with records is the list's failure** (`areGroups`,
  `NotGrouped`): web-ui did not let `DataTable` draw a group without `count` — «—» would show N
  empty groups that look valid (Sincpro-SRL/sincpro_web_ui#33) — and left the check to this
  package. `useGroups` and `usePivot` check every answer; story 19 `UnServidorQueNoAgrupa`.
- **`SincproApp` inside web-ui's `AppFrame`**: the workspace scrolls itself, so the frame is
  `scroll="view"` (web-ui 2.3; quipu set `--sticky-top: 0px` by hand). Composer should reset
  `--sticky-top` in its own scroll boxes (web-ui's rule in `foundations/sticky.ts`) — to be
  raised in sincpro_web_composer.

## quipu's demo (2026-11-17)

Reviewing quipu's back office with its product owner (web-framework#43, #45), on web-ui 2.4 and
composer 1.8 — the floor in development; the peers stay `^2.1.0` / `^1.7.0`, nothing here needs
them at run time. Every story passes on both.

- **The bar suggests where a person searches** (`facets`, story 56). It offered every text field:
  «Excel» found sixteen places, «ID» and a storage key among them. Now the screen names them
  (`defineList facets`, `EntityList facets`), else the entity's search template, else its display.
  The cause was web-ui's: its bar reads `facets` only without a `model`, and with one offers every
  text field — so the bar is handed the model with only those text fields (`modelOf texts`) and
  the builder the whole one. **web-ui:** a bar that keeps its `facets` with a model would let this
  package hand one model to both.
- **An action that asks** (`ask` on `CommandButton` / `ServiceButton`, `askFormOf`, story 57):
  «Delegar áreas» lives in `Record.Actions`, asks for the areas in a dialog — each field read as
  the entity's field of that name, filled from the record, its key never asked — and sends them
  on «Confirmar»; a refusal stays over the fields, and an action that rehearses asks first. A
  list whose values are a choice (`text[]` with `choices`) is now web-ui's `CheckList`, in a form
  too.
- **An embedded list is its rows** (story 58): no «Ordenar», no pager while every row fits, no sum
  of a page. Same rule #42 item 3 asked for related lists.
- **⌘K never shows a key** (stories 60, `tests/view.test.ts`): beside a hit, the entity's own
  `option` look, else its summary's description or type, else nothing. Each hit says what it is
  (composer 1.8's `noun`): `entityView(…, { noun })`, else the model's own name once a search read
  it. Never the view's `name` — a plural reads wrong beside one record («Colegiados · …»).
- **A relation column reads its record's name** (story 59): `organo: EntityID[Organo]` read
  «CONSEJO_TECNICO»; now «Consejo Técnico», the page's keys in one request (`useNameOf`).
- **A hierarchy is a grouping, not a face** (#43 item 5, moved to its own issue): web-ui decided
  there is no «tree» archetype (`listing/tree.ts`: collapse is how N is folded), and a face that
  read the whole set would break «built for millions». The directory is `groupBy` + `rows` + the
  row look's `avatar`, grouped and counted by the server. Two gaps remain: groups that start open
  (a short directory) and a group's head that names a key alone's record, as a cell now does.
  **Closed (2026-12-04, #46):** `defineList({ groupBy, open, groupOrder })` — the first `open`
  groups of the list's own grouping start open, once, each reading ONE page (the ceiling stays;
  what is open after is the person's); `groupOrder` is criteria's `grouping.order` (a level's
  field, a figure it adds up, or `count`), each level asked only what orders it — another level's
  field is refused by the server. A level split by a key of another record names each group by its
  record (`keyedLevels`, `namedPiles`, `useNamesOf`: one request per entity, the key until it
  answers). Story 83 (each of the three fails it alone); `tests/groups.test.ts`.
- **Tours (#44) wait on web-ui.** web-ui 2.4 shipped `Guide` (targets `{ part, key }`, `GuideSpot`,
  a selector, a function) instead of the `Tour` and `data-tour` #44 was written for. The parts a
  tour of an entity's screens points at — a record's actions and each action by its command, its
  smart buttons, a list's views, «Nuevo» — are not web-ui parts yet, and wrapping a `Record.*` /
  `List.*` slot in a `GuideSpot` would hide it from web-ui's slot lookup. Asked of web-ui first.

## forge on 3.2: a part's colour, an action's window (2026-11-18)

What sincpro_forge found adopting 3.2.0 (web-framework#49, #50).

- **A part is drawn in its colour, declared once with its record** (#49, story 61). `RecordLines`
  drew a choice of a row as plain text: it handed `columnsOf` no tones, while `EntityList` did.
  forge wrote a cell per field to get the tag back (a run's state in an issue, a member's role in
  a tenant). A part has no entity of its own, so there was no `presented(runs, …)` to say it
  with — and declaring one only for its colours would turn the relation into a `RelatedList` that
  asks for a route the part does not have. Now the record that holds the parts says how they look:
  `presented(issues, { parts: { runs: { tones, columns } } })`, typed by the part (`PartOf`: an
  `EntityCollection<Run>` or a `Run[]`; a field that holds no parts is refused). Every place that
  draws those rows reads it — `RecordLines` (the record's entity given, or the provider's entity
  of the model's aggregate), the lines editor (a coloured choice reads as its tag) and
  `RecordField`'s read-only page — under the related entity's own look when the relation points at
  a declared one. A screen changes one colour with `tones` (`RecordLines`, `RecordField lines`),
  value by value (`tonesOver`); `usePartLook` hands a screen of its own the same answer.
- **An action's window says what it is** (#50, story 57).
  - A field given as an object is **the entity's field with what the action says over it**, key
    by key — `{ name: "areas", hint }`, `{ name: "rol", label, choices, initial: "miembro" }` —,
    not a field that ignores the entity because it was written as an object. Its `initial` is
    where it starts when the record holds nothing there (forge passed a record that was not the
    record, `{ role: "member" }`); what the record holds still wins.
  - **The backend's `help` reaches the dialog** — it was dropped: `AskedField` had no hint. A
    field's `hint` goes over it. A control that names itself (a checkbox, a list of checks) is
    not wrapped in a `Field`, so its hint is the line under it.
  - **The window is titled by the label without its «…»** («Agregar a un tenant…» → «Agregar a
    un tenant»), in the dialog that asks and in the one that rehearses; `dialog={{ title,
subtitle }}` says it the screen's way — a sentence under the title is the dialog's description.
  - `Asked` and `ActionDialog` are exported: `Asked` was already in `ServiceButton`'s signature.

### Found on the way

- **forge:** «sólo usuarios de acme» in the label of «Agregar un usuario…» patches a picker that
  offers every user (`members_page.tsx` passes `exclude`, never `criteria`). `EntityPicker
criteria` scopes it to the tenant — if the user model can be filtered by tenant; if not, that
  is forge's backend to add. A hint is no fix for a chooser that offers what the server refuses.
- **web-framework:** `RecordField` draws a yes/no and a list of checks outside a `Field`, so the
  backend's `help` of those two is not shown on a record either. Same answer as the dialog's (the
  line under the control) — not done here: a record's form should say it the way web-ui's
  `Field` does, and that is web-ui's to offer (a `Checkbox` with its own `hint`).
- **forge:** a user's memberships (`user/form_view.tsx`) are an `ActionTable` over another
  reading, not `RecordLines`: the role's tag there stays forge's own cell.

## A form of settings (2026-11-18, #52)

web-ui added an opt-in form STYLE beside the layout (Sincpro-SRL/sincpro_web_ui#45): an
application sets `FormStyleProvider value="settings"` once and each field is a row with its help
written out, each section a card with an index, and Save floats at the bottom. quipu (CAUOR's back
office) asked for it. Almost all of it reached the framework's records with no change — they
already draw web-ui's `Record`, `FormSection` and `Field` —, and the provider crosses the composer's
workspace (story 62 renders `SincproApp` inside it). Three things were ours:

- `RecordField` passes `optional` to `Field` from the form hints (not required, not read-only now):
  web-ui writes «(opcional)» only in that style.
- `controlFor(…, segmented)`: a REQUIRED choice of up to three short options is a segmented control
  in that style; one that may stay empty is still a select — a segmented control cannot be emptied.
- `EntityRecord` names its main card (`record.general`) when the record has other sections: the
  index lists cards by title, and an untitled first card was missing from it.

### Found on the way

- **web-framework:** a yes/no (`Checkbox`) and a list of checks still go outside a `Field` (see
  above), so in the settings style they are rows without a label column. Same answer as before:
  web-ui's `Checkbox` with its own `hint`, then a row.
- **web-ui:** the floating bar carries Discard · Save only. The record's Delete stays where its
  lifecycle puts it (`Record.Actions`).

## quipu's dashboard on web-ui 2.5 (2026-11-18, #54, #48)

quipu (CAUOR's back office) built its dashboard and its records' activity on web-ui 2.5 and found
three places where the framework handed web-ui less than it can draw:

- **A month reads as a month** (`pivotOf`). A level cut by a grain is keyed by the period the
  server counted («2026-11»), not by the field's value read as an instant — a month bucket was
  «31/10/2026 20:00» in La Paz. web-ui reads the period by the level's grain: «Noviembre de 2026»
  in the grid, «nov» under a chart's tick, and `chartFromPivot` fills the months nothing fell in.
  An undated bucket is web-ui's empty key («sin fecha», last). quipu relabelled the months itself
  (`porMes`); that can go. `tests/pivot.test.ts`.
- **A measure reads short and says whether it adds up** (`pivotOf`). Each measure gives web-ui
  `formatShort` — `shortTextOf`, new in `core/`: «Bs 120 k» under a chart's tick, a money still in
  its currency, where the axis wrote the bare number — and `additive` when the model folds it by
  a sum (`measuresOf`'s default), so a chart may gather a tail into «otros»; an average, a
  minimum, a maximum never are.
- **An edit is audited in sight** (`historyOf`). Each field an edit moved is a
  `HistoryEntry.changes` item — `{ field, from, to }`, each side as the record's model writes it,
  an empty side `null` — drawn by web-ui's activity under the event, struck → as it is, «vacío»
  for nothing. It used to be one line in `detail` («Observación: — → test»): read, not scanned.
  Story 54.
- **⌘K reads what tells a hit apart.** `entityView`'s search asks `matching`'s question with each
  record whole: the `option` look and the summary read fields a reference (identity and display)
  does not carry, so against the real backend the detail was always empty while every story
  passed on whole rows. Story 60.

### Found on the way

- **criteria:** the in-memory engine handed every record back whole whatever the specification
  asked, so a fake server never spoke the reference the backend answers
  (Sincpro-SRL/sincpro_criteria#27, fixed in 2.4.0, the floor now). On it, story 60 fails without
  the ⌘K change.
- **Not done, on purpose:** `useRecord` starting from a record the server already read (the SSR
  step after #55). No public page draws one record yet; it waits for the first that does. Done
  since, in #76 («A record read on the server», below).
- **Server rendering under Next.js:** `installFrameworkCopy` is a process global, the trap web-ui
  documented for `installCopy` (Sincpro-SRL/sincpro_web_ui#49). A prerender in one language never
  meets it; a server rendering several would need a provider, as web-ui's `UiCopyProvider`.

## The search bar chooses a relation's records and an enum's words (2026-11-18, #58)

web-ui 2.7 (Sincpro-SRL/sincpro_web_ui#53) taught its bar to unfold a relation into its RECORDS —
«globex» on «Cliente» → the customers that match, chosen by key and read by name — and an enum
into its WORDS, and its builder to pick both. web-ui draws; the application searches, through one
function (`searchRecords`). What was ours:

- **The framework answers `searchRecords`** (`recordsSearch` / `useSearchRecords`,
  `web/entity/records.ts`): the relation's aggregate → its entity (`entityFor`) → its literal search,
  each record read as a choice (`findChoices`: its name and what tells it apart — the `option`
  look, else its summary). Keys read back from a link are named through the `NameBook` every cell
  asks (one request per entity, kept). `EntitySearchBar` uses it for its bar and its builder;
  `SincproApp` puts it in web-ui's `SearchProvider`, so a bar a screen writes by hand gets it too.
  An application's own `SearchProvider` wins in both. ⌘K reads its hits through the same
  `findChoices` — one reading of a record as a choice, not two.
- **The model web-ui reads** (`modelOf`): each enum's words (`translations.choices`, from
  `choice_labels`) — the gap this file noted, «paid» offered where a cell says «Pagada», is
  closed —, a to-many relation's `relationKey` from its definition, and a to-one relation's key
  column kept in the bar's model without «like» / «starts with» (see AGENTS.md: sincpro's
  `identified_by` is a foreign key, and web-ui read a column that takes `like` as one naming the
  record).
- **The builder's chip** reads as the builder says it (`onApply`'s `said`): a chosen record by its
  name, never its key.
- Stories 06 and 20 follow web-ui 2.7: the builder's door is «Búsqueda avanzada…», and an enum's
  value is chosen by its word. Story 63: a customer by name, a state by its word.

### Found on the way

- **web-ui:** a relation's identifying column is read as naming the record whenever it takes
  `like`. With sincpro_framework every foreign key is a text that does; the framework hands it
  without, but a screen that hands web-ui a model of its own meets the same trap. Worth a line in
  web-ui's README (or a `relationKind: "key" | "name"` on the field).

## Acting on many records (2026-11-19, #60)

What is chosen in a list was the list's own: the page's keys in its state, reachable by nothing
outside it, and «Elegir los 187 que coinciden» drawable by web-ui but held by nobody. Each bulk
gesture — quipu paying several months, «Confirmar» on the invoices ticked — was written by hand.
client-framework now has the value and the run (Sincpro-SRL/sincpro_client_framework#60:
`Selection`, `keysOf`, `runBatch`, `BatchResult`); this is where a screen holds and draws them:

- **`useSelection(listing)`** holds a `Selection` for a list — ticks, «all that match» with the
  server's exact count, clear — and forgets it when the list's question changes (another filter is
  another set). **`EntityList selection`** takes it from the screen (its own otherwise); «Elegir
  los N que coinciden» is offered past the page, with an exact count. `selectionActions` may be
  `(selection) => node`. The workspace still hears what is chosen (`api.select`).
- **`useBatchCommand(entity, name)`** runs a Command once per chosen record — `for rec in self` —
  through the screens' transport, each record its own use case with its own idempotency key, kept
  while unanswered (so «Reintentar» never runs twice what the server did). Keys come from the
  selection (`keysOf`, at most `BATCH_LIMIT` = 200 by default — past it, nothing runs and it says
  so). One at a time by default. `retry` runs again what failed or never ran; `stop` starts
  nothing more.
- **`BatchProgress`** draws it: the bar while it runs, then «2 hechos · 1 falló» with each failure
  named by its record and the server’s reason. After a stop the action says whether it runs pending records alone or retries failures as well.
- **`sendRoute`** (core): a write route sent as a Command for one record — what `useCommand` and
  `useBatchCommand` both send now (it was inline in `useRouteCommand`).

Story 64. Not here: a batch the server runs in one request, «everything matching» sent as a
criteria (#32, after Sincpro-SRL/sincpro_framework#185); choosing many into a relation (#61).

## Choosing many into a relation (2026-11-19, #61, part 1)

A many2many was filled one record at a time: «Buscar más…» opened the entity's list and a row
press answered ONE record. The composer's chooser answers any value, and web-ui's list chooses
several (`onChoose` + `selection`); the framework never asked for more than one.

- **`CHOOSE_MANY`** (core): the question a chooser of several is opened with (composer's `pick`),
  read back by `choosesMany`. **`RecordOpening.chooseMany`** opens it and answers a `Selection`;
  `entityView` fills it with the workspace's `pick`.
- **`EntityList`** opened with it ticks a row on a press instead of answering, offers «Elegir los
  N que coinciden» as any selectable list does, and «Agregar (N)» answers what was chosen.
- **`EntityTags`** uses it for «Buscar más…» when the workspace offers it: the keys chosen —
  ticked, or every record the search matches, read once (`keysOf`) — are added after the chips on
  screen, each once, at most `BATCH_LIMIT`; past it nothing is added and a toast says why. A
  workspace without it adds the one answered, as before.

Story 65 (a mail's recipients: two ticked, then all 71 «Mamani»); story 39 follows it (a tick
and «Agregar (1)»). Left for part 2: «Agregar varios» on a lines editor — one new line per record
chosen for a line's many2one.

**Part 2 (2026-12-04):** «Agregar varios…» under a record's lines opens the workspace's chooser of
several on the line's many2one (`addManyOf`: the only to-one relation a person writes whose entity
is declared, or `look.addMany`; `false` hides it) and adds one new line per record chosen — its key
set, the rest as «Agregar una línea» leaves it; the chosen read once with a ceiling (`keysOf`,
`BATCH_LIMIT`). A line whose many2one record is not beside its key — added that way, or a key alone
— reads by the record's name through the name book (`LineKeyName`), as a list's column does; it
showed the key before. Story 84 (fails without the button and without the name);
`tests/lines.test.ts`. It sits in web-ui's own add row, beside «Agregar una línea» (`LineItems
moreAdds`, web-ui 2.22, Sincpro-SRL/sincpro_web_ui#105).

## «Buscar más…» in the bar, paths in the builder (2026-11-19, #64, web-ui 2.8)

web-ui 2.8 (Sincpro-SRL/sincpro_web_ui#55) offers «Buscar más…» under a relation's records in the
bar and the builder (`browseRecords`), and walks paths in the builder — «Cliente › País (el
registro)» — through `loadModel`. Its PR names what is ours:

- **`recordsBrowser`** (`web/entity/records.tsx`): the relation's entity opened to choose — several
  (`RecordOpening.chooseMany`, #61) when the place takes several, one otherwise —, on what was
  typed, without what is already chosen (`not in`), the keys answered named (`NameBook`).
  `entityView` gives it to every view (`RecordsBrowserProvider`); `EntitySearchBar` hands it to
  the BAR only (`useRecordsBrowser`). Not to the builder: it is a web-ui `Dialog`, and React Aria
  makes everything outside a modal dialog inert — a workspace chooser opened from it could not be
  used. The builder browses once it is a workspace view (web-ui's Invoices template).
- **`modelLoader` / `useLoadModel`**: the model at the end of a path of relations — the
  relation's own definition, else its entity's (known, or read once) — as web-ui reads it; a path
  that leads nowhere is refused. `EntitySearchBar` hands it to the builder.
- **`refusalNotice`**: what a person is told when choosing failed — too many, in the framework's
  words; anything else as the server explained it —, one toast shared by `EntityTags` and the
  bar's browser. **`Chooser<A>`** is the one type of a chooser — `RecordOpening.choose` /
  `chooseMany` use it.

Story 66; `tests/records.test.ts` (a path walked through a definition and through an entity, a
browse of several and of one).

### Found on the way

- **The builder in a `Dialog`** cannot open anything of the workspace above it. A builder as a
  workspace view (as web-ui's template does) would browse too, and hold its own place in the
  breadcrumbs — a piece for #30/#31's round.

## The modern style (2026-11-19, #66, web-ui 2.9)

web-ui 2.9 (Sincpro-SRL/sincpro_web_ui#59) takes the **modern style** as the system's direction
(`ViewStyleProvider value="modern"`). What web-ui draws by itself a screen of this package already
wears — the record's trail as its heading, the pager as a pill, the counters as links, the state as
a pill of pills. What was ours:

- **A list's actions as data.** `EntityList` gives «Nuevo», «Agregar (N)» (choosing many) and the
  screen's actions to `List.Dock` as `DockAction`s, so the application's style draws them: the
  bar's buttons in `traditional`, ONE pill floating at the bottom in `modern` — the chosen rows'
  while some are chosen («2 elegidas ✕ · Confirmar (2)»). `actions` and `selectionActions` take
  `DockAction[]`; a node drawn by hand still works and stays in the bar (`actionsOf`, web/entity/dock).
- **Group totals under their columns.** What the server summed for a group (`Bucket.measures`)
  is the pile's `totals` (`pilesOf`): the grouped table and the sheet say it under each column, as
  Odoo's grouped list. Beside the group's name only what no column shown says.
- **Paging.** «Totales de esta página» and the pager were drawn glued («…página1–50 / 112»).
- **A record's actions as data.** `ActionButton`'s gesture — what it asks, its dry run, a refusal
  — is `useActionGesture` (internal): `start` and the window it opens. On it, a dock's action and
  its window (`DockedAction`): **`useServiceAction`** (a use case, what `ServiceButton` is as a
  button), **`useCommandAction`** (a Command; `destructive` is drawn apart, in red) and
  **`useRecordLifecycleActions`** («Mover a la papelera», «Restaurar», «Eliminar» — apart, in
  «Más acciones», as Odoo keeps it in its ⚙ menu). `EntityRecord` gives its actions and its
  lifecycle to `Record.Dock`; a node drawn by hand stays in the rail with the lifecycle's
  buttons. A screen of its own (`useRecordScreen`) writes `<Record.Dock actions={[…]} />` and puts
  each action's `dialog` on the screen.

Story 67 (the modern list: the pill, the chosen rows' pill, never two; a record's Commands
floating, «Anular» apart); story 64 gives its «Confirmar» as data; story 52 deletes through «Más
acciones»; `tests/groups.test.ts` (a group's totals, and its words without them).

### Found on the way

- **web-ui 2.9 dropped «Elegir los N que coinciden» in the bar** when the chosen rows' actions are
  a dock (traditional style): Sincpro-SRL/sincpro_web_ui#65, fixed in #66. This needs web-ui
  2.9.1 — stories 64 and 65 fail on 2.9.0.
- **The record's name twice** in the modern style — the trail's last crumb and the paper — is
  web-ui's decision (as Odoo); an application that wants it once leaves out the last crumb.

## Rendered on a server (2026-11-19, #71)

customer_cauor's web (Next.js 16, App Router) renders its public site on a server and wrote three
pieces of its own around this package; they are the same in any application that renders on one
(TanStack Start, Remix…), so they live here — none imports an SSR framework, and a single-page
application that never uses them ships nothing of them:

- **`readOnServer(useCase, args, { what })`** (core): the use case the page reads with in the
  browser, run on the server before the page is drawn. Its answer crosses as plain JSON (a Client
  Component receives data, never instances); a failure answers `undefined` and one WARN line on
  the process's log (`logger`, a refusal without its message), and the browser reads it on mount.
  `ServerRead<typeof useCase>` types the page's `initial` for `useServiceReading`.
  `tests/readOnServer.test.tsx`, including its pairing rendered with `renderToString`.
- **`./telemetry/server`**, a new optional entry, the server's `browserTracer`:
  `registerServerTracing` (once per process: OpenTelemetry's provider exporting OTLP/HTTP,
  registered globally so the SSR framework's own spans land there too), `configureServerProcess`
  (once per realm, never in a browser: `configureProcess` with a tracer on that provider) and
  `serverTracer` (the loose piece). Same optional peers, loaded with `import()`.
  `tests/serverTelemetry.test.ts` exports a use case to a real OTLP/HTTP endpoint and checks the
  `traceparent` the API was sent is that span's.
- **`RouteError({ error, reset, where, home })`** (web): the screen a route's error boundary draws
  — web-ui's `Failed` with the copy table's words (`route`), the server's `digest` as the code to
  quote, retry and home, reported once (`reportError`). Story 69.
- **`./errors/server`** (#75), the server's `glitchtipReporter`: GlitchTip saw the backend and the
  browser, never the server in between — a page that broke there reached it only through the
  browser, as Next's generic message and a `digest`, and a use case that failed there was a log
  line. `registerServerErrors` (once per process, on `globalThis` for every realm: `@sentry/core`'s
  `ServerRuntimeClient` over `fetch`, not `@sentry/node`, whose v11 sets up an OpenTelemetry,
  instrumentation and bundler plugins of its own), `serverReporter()` (the `ErrorReporter` for
  `configureServerProcess`) and `reportRequestError(error, { method, path, route })` (what Next's
  `onRequestError` calls: tags `digest`, `route`, `http.method`, `url.path` without its query,
  `trace_id`). The browser's narrowing, shared (`errors/narrowed.ts`). A refusal the server
  explained is not reported; one error handed over twice is one event (the client marks what it
  captured). `tests/serverErrors.test.ts` against a fake GlitchTip reading the real envelopes.
  Left out on purpose: the process's crashes (`uncaughtException`, `unhandledRejection`) — a
  handler changes how Node exits, and a report sent while it exits may never leave; the
  platform's restarts and logs say it.
- **`reportUncaught()`** (#78) in `./errors`: what nobody caught in the browser — an error in a
  click handler outside a use case, a promise nobody waited for — never reached GlitchTip, since
  the reporter registers nothing on `window`. Opt-in; `window`'s `error` and `unhandledrejection`
  go to client-framework's `reportError`, so a cancellation or a refusal is not a fault and a use
  case's failure already reported is not reported again; «Script error.» from another origin,
  with no error, is skipped. Proven in a real Next build: a click that broke and a promise nobody
  waited for arrived, an `AbortError` did not. `tests/reportUncaught.test.ts`.
- **The server's propagator** (#81): `registerServerTracing` registered a provider and no
  propagator, and `@opentelemetry/sdk-trace` registers none — so Next never continued a request's
  incoming `traceparent` and `clientTraceMetadata` wrote nothing, silently. It now registers the
  W3C trace-context propagator (no baggage) unless the platform has one. Proven in a real Next
  build: with `oneTreePerRequest`, a request sent with a `traceparent` → Next's `GET /dinamica` is
  that span's child, ten spans in the caller's trace, and the page carries
  `<meta name="traceparent">` with it; without the propagator, neither. Without a context manager
  Next cannot make the extracted context active, so continuing needs `oneTreePerRequest` too.
- **The person's id, where GlitchTip counts it** (#81): `sentryReporter` set `user: { id }`, the
  narrowing dropped `user`, and the same id still travelled as the `user_id` tag. The narrowing now
  keeps `user.id` alone — the id already sent — and drops the rest of the person (email, name, IP).
  An application that wants no id drops it in `beforeSend`.
- **Readable stacks** (#78): a production stack points at built bundles. On the server Next prints
  its stacks mapped but hands over errors whose `stack` is not (it replaces Node's formatter), so
  `./errors/server` maps each frame with `node:module`'s `findSourceMap` when Node loaded the
  built file's map (`experimental.serverSourceMaps`, `--enable-source-maps`) — no upload, no
  dependency; proven in a real Next build (`page.js` → `app/roto/page.tsx`). Note: a bundler may
  hand `node:module` over as its `default` (webpack does). In the browser: debug IDs injected at
  build and the maps uploaded with GlitchTip's own CLI (`glitchtip-cli sourcemaps inject|upload`,
  per its documentation) and never deployed — the SDKs attach the debug IDs on their own.
  Not yet proven end to end here: it needs the CLI and a GlitchTip with a token.

### Found on the way

- **Next runs one process with several module realms** (instrumentation, Server Components, the
  server render of Client Components): each its own copy of this package and of
  client-framework, so each its own `configureProcess`. What is per process lives on
  `globalThis` — OpenTelemetry's global provider —; what is per realm is configured once in
  each. That is why there are two calls, not one.
- **A server use case's span was a root**, not a child of the SSR framework's request span:
  `openTelemetryTracer` took its parent from the run only (client-framework, on purpose — two
  use cases at once never take each other's span), and `registerServerTracing` registered no
  context manager. Now `oneTreePerRequest: true` joins them: it registers Node's
  `AsyncLocalStorage` context manager (unless the platform has one), and a run with no parent
  starts under the active span (client-framework 2.5's `adoptActiveSpan`, opt-in there too) — a
  run with a parent keeps it, so two use cases at once still never take each other's. Off by
  default, as before.
- **A list's trail key carries the page load** (`trailKeyOf`): it was React's `useId()` alone,
  and React's ids start over on every load, so a record restored from the URL after a reload
  could name the trail of a new list that got the same id. The key never reaches the HTML (a
  row opens on a click), so marking it cannot break hydration.
- **The copy's `route` section is optional** in `FrameworkCopy`: an application's own table,
  written before it, keeps compiling, and English stands in (`routeCopy`). The framework's words
  are still a process global (`installFrameworkCopy`): a server rendering several languages at
  once needs a provider first, as web-ui's `UiCopyProvider`.

## A record read on the server (2026-11-19, #76)

A page drawn on a server could start a list (`readListing`) and a use case's answer
(`readOnServer`) from what the server read, but not a record: `useRecord` read the record and its
model only in the browser, in an effect, so the server's HTML of a record screen was a skeleton and
the browser asked for the record after hydrating. Now, additive — nothing changes for a screen
that does not pass it:

- **`readRecordOnServer(transport, entity, opened, { what, signal })`** (core): the question
  `useRecord` asks — the record (`one`), or for a new one (`""`) only its model, asked of the list
  with one row — through the screens' use case (`screensTransport`: traced like the browser's
  reads, with the process's context), answered as plain JSON, `RecordRead<T>`: the entity's key
  and the id it was read for, the record (`null` for a new one), its model and the caller's
  draft. A failure answers `undefined` and the same WARN line as `readOnServer` (`what` is the
  entity's key unless given; a refusal says its type and kind, never its message); a read the
  caller aborted (`signal`) answers nothing, without a line.
- **`useRecord(entity, opened, { initial })`** starts `ready` from it when it mounts on the record
  it was read for (the entity's key and the id; a stored one with its record): the model goes into
  the provider's `metas`, a kept draft comes back restored as the browser's read brings it, and a
  new record starts from its model's defaults and what its reference carries. The mount's read is
  skipped for that same question only — React's second mount in StrictMode included —; a
  `reload()`, a write, another company or another id read as always, and editing, previews,
  drafts, conflicts and saving are the browser's. An `initial` read for another record, or handed
  after the screen mounted, is never shown.
- **`useRecordScreen(…, { initial })` and `EntityRecord initial`**: the screen-level and the
  declarative entries.

`tests/recordOnServer.test.tsx`: the read (plain JSON, a new record's model, the screens' span, a
refusal and a failure on the log, an abort without a line), and `renderToString` of an
application's own record screen and of `EntityRecord` started from it — the record's values in the
HTML, nothing asked while rendering — beside the skeleton without it; another id or entity never
shown; the model in `metas`; a kept draft. Story 70: the server's HTML (`renderToString`, its own
`restTransport`) hydrated in Chrome by another transport, in StrictMode at the root, with no
difference — text or attribute — and no read of the record on mount; then edited and saved there.
Without `initial`, the skeleton as before; `EntityRecord` the same; and a client-side navigation
(no HTML, the read as data) never shows the skeleton.

### Found on the way

- **A page rendered on a server installs the business's zone and language.** Without
  `FrameworkProvider timeZone`, an instant is written on the host's clock — the same record read
  «05/01/2026 14:14» rendered under `TZ=UTC` and «05/01/2026 23:14» under `Asia/Tokyo` —, so a
  server and a browser in different zones hydrate different HTML; with it, the HTML is the same
  whatever the host. A number without `locale` is written in the host's language, the same way.
  `EntityRecord`'s audit line is safe: the summary writes its instants on the installed zone
  before web-ui draws them (web-ui's `DateValue` reads an ISO instant on the host's clock).
- **React's StrictMode mounts twice only what it wraps from the root.** A `StrictMode` inside the
  page component never ran an effect twice in a story; at the root, as Next puts it, it does —
  when hydrating too. So `useRecord` skips the server's question by what it asked (the transport,
  the entity, the id, the round), not by «the first effect»: `useServiceReading`'s `initial`
  skips the first effect only, so under a root StrictMode (development) it reads the same
  arguments once more on mount — measured, one request more; harmless in production. Not changed
  here.
- **A hydration difference in an attribute is only a console error** (React 19, development), not
  `onRecoverableError`: a play that listens to the latter alone misses it. Story 70 listens to
  both, and each was made to fail once (an attribute, a text) before trusting it.
- **A server read through `screensTransport` writes the use case's own log lines** (its execution
  started and finished) beside the WARN: a test finds the WARN by its message.
- **A many2one's picker reads its first options in the browser on mount**
  (`GET /clientes?…limit 10`, with the discovery document): its own reading, as in a single-page
  application; the record is not asked again.

## web-ui 2.12 to 2.14 and composer 1.9 (2026-11-25, #83)

Read against what this package draws; adopted where it serves a list or a record, the rest noted.

- **2.12, the pure helpers out of `"use client"`**: nothing to change. Nothing here wrapped a
  helper in a client component to reach it from a server (`readOnServer` is `core/`'s and calls
  none). A server component that formats with web-ui installs ITS copy (`installCopy`) — the
  application's job, said in web-ui's README.
- **2.13, `List.Tiles`**: a new face, `views={["tiles"]}` on `EntityList` (and in a named
  list's `views`) — asked for, never in the faces offered by default: a set of invoices has no
  picture. Its tile is declared once with the entity, `presented(entity, { tile })` — web-ui's
  `RecordCard` props without `layout`, over the default made of the row — apart from `card`:
  a board's card is told by its facts, a shop's tile by its picture and price. Story 30
  `EnLosMosaicos`.
- **2.14, recent searches**: `EntityList recent` / `EntitySearchBar recentKey`. `true` keeps
  them under the named list's key, else the entity's kind; a text, under that name. Off by
  default, as in web-ui: what was searched may name a customer, and whether a browser keeps it
  is the application's call. Story 71.
- **2.14, the bar from the keyboard** comes by itself: `/` focuses the bar, chips in parts,
  undo in the screen's `ToastProvider` (`SincproApp` has one). Backspace on the empty bar now
  marks first and removes on the second press.
- **2.14, a chip reads `campo · comparación · valor`**: its whole sentence is its `title`. Stories
  63 and 66 read it by title now (`findByTitle("Cliente: Globex Bolivia")`), as web-ui's own did.
- **composer 1.9 (server rendering)**: nothing to change — `SincproApp`'s workspace has no hash.
  Its finding about `trail:${useId()}` was already answered here (`trailKeyOf` marks the key
  with the page load).

### Found on the way

- **Story 54 failed by the calendar, not by web-ui**: an event over a week old is written as its
  day (`formatRelative`), so «16/11/2026» became the history's `<time>` too once the fixture
  aged past seven days. The play reads the field's value (`selector: "span"`).
- **Not adopted yet, on purpose**: `ListCounter onClick` and `List.Filters` (quick filters under
  the bar) — a list's named `filters` already live in the bar's panel; showing them twice is a
  screen's choice, and a count per filter needs the server's counts by cut (web-ui's own «next
  round», `countRecords`).
- **2.14 holds the whole modern round too** (web-ui #79 and #81: `Price`, `Rating`, `Gallery`,
  `Inbox`, `Banner`, `Kbd`, `RangeSlider`, `ContextMenu`, `PlanCard`, `Empty` with a title,
  `Skeleton shape`, `QrCode`). Its version commit came before those merges, which read as
  «merged, not released»; the `v2.14.0` tag is on #81 and npm's 2.14.0 ships them. Adopted here:
  - **`Empty` as a screen**: `EntityList empty` takes web-ui's empty — `title`, `icon` or
    `illustration`, `action`, `whenFiltered` — every sentence optional (the copy's words);
    a text is still the quiet sentence. Story 72.
  - **`Skeleton shape`** comes by itself: `List` picks it by the face, so the tiles load as tiles.
  - The rest are pieces an application draws with (a shop's `Price`, a payment's `QrCode`);
    nothing in a list or a record reads them. A `RangeSlider` for a «between» in the criteria
    builder is web-ui's builder's, not this package's.

## client-framework 2.6 and criteria 2.5 (2026-11-25)

- **A failed span without its message and stack** (client-framework 2.6, `recordExceptions`):
  `browserTracer` and `registerServerTracing` take `recordExceptions`. `false` where errors go to
  the error tracker (`./errors`): the detail is already there with the trace's id, and copied into
  every span it also reaches whatever stores traces — in an ERP a failure's message can name a
  customer or an amount. Default `true`, client-framework's; a version before 2.6 ignores it, so
  the peer range stays. `tests/telemetryExceptions.test.ts`, against a collector.
- **criteria-react 2.5** marks its hooks `"use client"`: a Server Component can import it.
  Nothing to change here — dev dependency raised, the peer range stays at 2.4.

## The bar says how the set is grouped, and filters of one question add up (2026-11-26, #86)

Found in sincpro_forge's console: a project's issues open grouped by status and the search bar
said nothing about it — the grouping lived only inside the panel, so the list looked ungrouped —,
and «Pedidos» + «Trabajando» + «Terminados» (three values of one status) answered nothing,
each named filter AND'd with the others.

- **The grouping is a facet of the bar.** `EntitySearchBar` hands web-ui's bar the levels as
  group instances (`withLevels(put, groups.levels, levelLabeler(groupable))`): «⧉ Estado ›
  Creado el · mes ×» on the left, before the filters. A change made in the bar goes back where
  it belongs — the chain to `groups.group` (`levelsOf`), the rest to `listing.filter` —, so the
  × of the chain ungroups and the panel and the bar never disagree.
- **`NamedFilter.group`.** Filters of one question share a group: set together they add up in
  ONE chip, «Borradores o Publicadas» (`{ any: [...] }`), and AND with anything else — Odoo's
  rule. The panel lists each group apart, in the order declared. Without `group`, unchanged.
- web-ui #82 (2.15) carries the other half: the funnel on a filter facet, `toggleNamed` with
  `group`, and a group's header named by its column («Estado», not «status», web-ui #36).

Stories 19 · `ElAgrupadoSeVeEnLaBarra`, `LosFiltrosDeUnGrupoSeSuman`.

## Forms and reading as the model says (2026-12-01, #88; client-framework 2.7, web-ui 2.15–2.16)

Gaps found by an application (customer_cauor) on 3.12.1 with web-ui 2.15. Every item is
additive: no prop or behaviour that existed changes.

- **A required answer** (`AskField.required`): an action that asks a reason («Rechazar el
  comprobante») kept «Confirmar» on with the reason empty, and only the server refused it (422).
  `required` — or the model's fixed `required` for a field of the entity — keeps «Confirmar» off
  while it is empty, and the dialog says what is missing (the record's own words, `missing`).
  `unansweredOf(form, values)` is the rule, `isEmptyValue` the emptiness `missingOf` already
  used. **`minLength` was asked and left out on purpose**: how long an answer must be is the use
  case's rule; its refusal lands on the field. Story 57 · `UnMotivoObligatorioEsperaLaRespuesta`.
- **Money edited in its currency**: `controlFor` reads `widget: "money"` (and a value object of
  an amount and a currency) as web-ui's `NumberInput` with `format` — «Bs 1.150,50» while it is
  typed, the currency's decimals; a code `Intl` does not know is the unit. A bare exact amount
  goes back as text, a money whole. One rule for a record's field, a line's cell and an action's
  dialog. Story 73.
- **#42, points 1, 4 and 5** (small, so here): `FrameworkProvider region` (`"es-BO"`) writes
  numbers and money as the business does while words stay in `locale` — `Intl` wrote
  «1150,50 BOB» for `es`; `useTextOf().money` and `amountTextOf` read a bare amount in the
  business's currency (a total a use case answered); `ChoiceTag` / `choiceTagOf` draw a choice's
  word in its declared tone outside a list. Points 2, 3, 6, 7 and 8 of #42 stay open.
- **#42, the rest** (2026-12-04): a refusal of who is calling reads in the client's words whole —
  `unauthenticated` has its own next step, so the server's English default is not appended, and
  its heading no longer assumes an expired session («No pudimos identificarte»: on a sign-in form
  a 401 answers the credentials just typed; `tests/explain.test.ts`). A record's line under its
  name is the screen's (`subtitle`, beside `title`; story 79). Point 3 was story 58, point 7 is
  `RecordScreen.Notices`, point 8 web-ui's level labels. The voice — tú or vos — is the three
  packages' at once: #109.
- **Rich text by its widget**: `widget: "html"` is `RichTextControl` — web-ui's editor written,
  `RichTextValue` read (in `RecordField` and as a record's fact), its plain words in a cell
  (`textOf`, `richTextPlainOf`). The toolbar, the embeds and `sanitized` are said once
  (`FrameworkProvider richText`); pictures go through `uploads` with the record's id and the
  field. **The backend does not name `html` yet**: Sincpro-SRL/sincpro_framework#371 asks for
  `Widget.HTML`; until it ships, an application names it with `presentation(widgets=…)` — read
  here as the name sincpro_framework is about to own, never as a registry of strings. A field the
  model does not mark asks for it by reference: `as={richTextControl}`. Story 74.
- **A person reads as a person**: a relation to an entity with `summary.person` is web-ui's
  `UserChip` in a record's field and fact — the photo the related record holds (a link, or a
  stored picture by its `thumb`), else the initials —; its card's «Abrir» opens the record where
  the view says, and with nowhere to open it the chip is not a button. A key alone (`EntityID`)
  is named by key and drawn with its initials: the name book asks names, not photos. Story 75.
- **The browser's report carries the `digest`**: `glitchtipReporter` tags a failure that carries
  one (`RouteError` reports Next's error with it), as `./errors/server` already did — the two
  reports of one failure share the tag. No change in client-framework: the reporter's client
  adds it. `tests/browserErrorsDigest.test.ts`.
- **The browser continues the server's trace** (`browserTracer({ continueServerTrace: true })`):
  the page's first root span is a child of `<meta name="traceparent">` — the render's —, what
  comes later starts its own traces (OpenTelemetry's document-load does the same). Off by
  default; never on a cached page (ISR, a static export): every visitor would continue one trace,
  long over. `serverTraceOf` reads the meta. `tests/telemetryServerTrace.test.ts`.
- **A file given in the record** (#36, point 2 — unblocked by sincpro_framework#364 and
  client-framework#68, released in 2.7): sincpro_framework takes no file inside a Command and
  publishes no route that says which Command takes a field's file, so that step is the
  application's: `FrameworkProvider uploads.publish(file, { entity, id, field }, signal)` runs
  its Command for an upload id and answers `{ link, value?, src? }`. The framework sends the
  bytes (`sendFile` → `uploadTo`) with progress, cancel and retry (`useUpload`), says a refusal
  by its `reason` and what the backend disclosed (`uploadRefusalOf`, the copy's optional
  `upload` words), and the field takes `value` — the record dirty, saved by its own Command —, or
  is read again when the backend already holds it. `FileControl` is web-ui's `DropZone` with the
  file the record holds. Without `uploads`, a file field is read only, as before. Story 76.

### Found on the way

- **`cachedTransport` dropped `upload` and `download`**: it rebuilt the transport with `list`,
  `one`, `read` and `send` only, so behind `SincproApp` no file could be sent and no export
  streamed. Both pass through now, never kept. `tests/cache.test.ts`.
- **Sentry's client gives `beforeSend` no `originalException`** when `captureException` is
  called on the client itself (as `sentryReporter` does): the digest is added where the error is
  still in hand, a wrapper of the client's `captureException`.
- **Peers raised**: client-framework `^2.7.0` (`uploadTo`), web-ui `^2.15.0` (the rich text's
  `images`, `embeds` and `sanitized`). Dev: web-ui 2.16.0 — its media pieces (carousel, stories,
  notification centre, previews, `CheckField`, `PortalNav`) are an application's to draw with;
  nothing in a list or a record reads them yet.
- **Not done**: removing a file from a field (web-ui's `DropZone` has no «remove»; an
  `ImageInput` with its crop for an `image` field is a screen's choice today), and a person's
  photo for a key alone (the name book would have to carry the record's image).

## Records put in their order by hand (#91)

- **A list whose model marks a position drags its rows.** The field the model marks with the
  widget `handle` (`presentation(widgets=lambda h: {h.orden: "handle"})`) is the position; when
  the active order (the Search's, else `default_order`) holds it ascending, `EntityList` passes
  web-ui's `DataTable` `onReorder` and each row gets its grip (drag, Alt + ↑ / ↓). A drop is
  **one `Edit`** of the record moved — `values: { orden: n }`, `changed: ["orden"]`, its
  `origin_version` — through the entity's own edit route: halfway between its neighbours, a
  `GAP` (1000) past the first or the last; without room (a set never ordered, all `0`) the group
  on screen is respaced, one Edit per row that changes. The sorts before the handle are the group
  a row moves within (`album_id,orden`); a drop among another group writes nothing and says so.
  The row moves at once and the list is read again after the writes, also after a refusal
  (`StaleAggregate`). Rule in `core/reorder.ts` (`reorderingOf`, `movesFor`, `placed`), sending
  in `useReorder` (`web/list/reorder.ts`) — a screen of its own can use it without the list.
  Story 77, `tests/reorder.test.ts`. No reorder Command in the backend: sincpro_framework#390.

### Found on the way

- **web-ui's `DataTable` turns the grip off under any column sort** (web-ui#92): it cannot know
  that a sort by the handle is the position. So while the rows can be dragged the list gives the
  table no `sort` — the order shown is the position's, and a header shows no arrow for it.
- **`DataTable` does not know a group**: a row can be dragged over another group's rows; the
  list refuses that drop and says why (`copy.reorderElsewhere`). A `groupOf` in web-ui's
  `useRowReorder` would stop the landing line there instead.
- **`widget: "handle"` is the application's name until the backend's enum has it**
  (`Widget.HANDLE`), as `html` was (#371).
- **Not done**: the phone's rows (`List.Rows`) do not reorder — web-ui keeps the drag to the
  table. **Peer**: web-ui with `DataTable onReorder` (web-ui#92, after 2.17.0); until it is
  published this needs the web-ui built from its `main`.

## Grouped lists, paged (#95)

- **A register of 2 329 people grouped by surname is 800 groups, and every one is reached.**
  Each level is the first level of its own question (`levelQuestion`, sincpro_framework#391 /
  3.44.3): a page of 80 groups, how many there are in all (`groups_count` → criteria 2.5.1's
  `Page.groupsCount`), and «Ver 80 grupos más de 720» after the last one (web-ui 2.19's
  `pilesCount` / `morePiles` / `onMorePiles`), at the first level and under an open group alike.
  A level below is asked when its group opens — the group's criteria, split by the next level —,
  never every sub-group of every group at once.
- **No record comes with the groups** (`pagination: { limit: 0 }`): a page of one made the
  backend read one record per group, all of them. The summary is the server's `groups_count` and
  `count`, never the sum of the groups in hand. A server that does not group answers an empty
  page now, so it is told by its count (`isGroupedAnswer`): records always make a group.
- **What is open stays open across a new question** (a search, a filter, an order, a write):
  `useGroups` keeps the open groups by the values of their path — a bucket's criteria carries
  the search, so it is not a key — and reads each again with as many groups and rows as were
  shown; what was on screen stays until the answer. A closed group forgets what it read.
- **Grouped, the list does not read its own page** (`Listing.hold`): it kept asking the
  ungrouped page under the groups on every narrowing. It follows the question and reads once
  when the grouping ends.
- Story 78 (three scenes over `support/colegiados.ts`), story 19 updated (the months of a state
  are asked when it opens), `tests/groups.test.ts`.

### Found on the way

- **web-ui's `Pile` has no place for a group's own failure**: a group whose level or rows could
  not be read says why in its `detail`, beside its name. A `Pile.error` would draw it as one.
- **criteria's engine still sorts each group's rows under `pagination: { limit: 0 }`**
  (`pageOfIds` reads a page as asked when there is a limit at all): the ids come out empty, as
  the backend's, but the work is done. In memory only; worth a `limit > 0` check in criteria.
- **Peers**: @sincpro/criteria ^2.5.1 (`groupsCount`), @sincpro/web-ui ^2.19.0 (piles paging),
  sincpro_framework 3.44.3 on the server. Against an older backend the groups still come — the
  first page of them, with no «more» —, since nobody counts them.

## Patterns: a screen by parts (2026-12-03)

An evaluation of the web side (this package, forge's console and quipu's front end, against the
two hand-written mobile apps) found the same gap everywhere: between `EntityRecord` (everything)
and `useRecordScreen` (write web-ui's whole tree) there was nothing. quipu wrote `EntityRecord`
nowhere and built its own factories of screens instead (`registroSimple`, `registroEnRevision`:
seventeen options, hooks passed as data, `as never`). The patterns are now written down in
[`PATTERNS.md`](PATTERNS.md).

| Use case                                                            | Story                                |
| ------------------------------------------------------------------- | ------------------------------------ |
| A record screen of its own written with the framework's parts       | `79 · …LaPantallaSeEscribePorPartes` |
| A part that is not written is not there; one written empty is whole | `79 · …LoQueNoSeEscribeNoEsta`       |

`EntityRecord` is now `RecordScreen` with no tree of its own: one screen, written once.

Hooks were reviewed against PATTERNS §3: every hook here holds state, an effect or a
subscription, or binds the process to a pure function. The wrappers are in applications (quipu
passes hooks as data to its factories); `useCount` is kept as a named reading of `useListing`.

`EntityList` by parts followed (2026-12-03): its first 600 lines are its controller
(`useEntityList`, no layout), its tree is parts (`Bar`, `Crumbs`, `Identity`, `Search`,
`Actions`, `Pager`, `Table`, `Rows`, `Sheet`, `Pivot`, `Board`, `Tiles`, `Faces`, `Notices`),
and a block of the application reads the set with `useScreenListing`. Both pieces share one
mechanism, `web/parts.tsx`. With a tree, the faces offered are the faces written; a rows face is
added when not written, since web-ui draws a narrow list as rows.

| Use case                                                         | Story                             |
| ---------------------------------------------------------------- | --------------------------------- |
| A list of its own by parts, with a block that reads its set      | `80 · …LaListaSeEscribePorPartes` |
| A bar of the screen's choosing: what is not written is not there | `80 · …LoQueNoSeEscribeNoEsta`    |

`useEntityList` split by concern followed (2026-12-03): one hook per question in
`web/list/entityList/` — `useListChoosing` (why it is open, what is chosen), `useListOpening`
(what a row does, where it opens, «Nuevo»), `useListFaces` (columns, sheet, facts, cards,
pivot), `useListGrouping` (the server's groups, what failed), `useListPaging` (the way through,
the foot's totals), `useListRowActions` (Commands, the trash, reordering) — and the props in
`props.ts`. The controller only orders them. A pure refactor, guarded by every list story;
breaking `useListChoosing` fails stories 64 and 65 (5 plays).

`useServiceReading` takes `enabled` (2026-12-03): a reading that cannot ask yet — nobody signed
in, a key still unknown — stays `loading` and asks nothing, and reads once it is enabled. quipu
held its profile back with a promise that never resolved (`mi_perfil.tsx`). `loading`, not a new
status: a new member of the union would break every exhaustive `switch` in the applications.
Story `51 · …EsperaHastaTenerAQuienLeer` (fails when the hook reads while disabled).

Each face brings its own model definitions (2026-12-03): `<ModelDefinitions metas events>` adds
them to the provider's for the screens under it, so a public site's root carries none and the
backoffice — or a lazily loaded bounded context — brings its contracts with its code. quipu built
`METAS` from all seven contracts in `common` and shipped 1.1 MB (185 KB gzipped) to its home page.
The metas go into the process's one store and never replace a definition already known (the
server's); the events are added for the subtree only. `tests/modelDefinitions.test.tsx`.

One `FrameworkProvider` per product (2026-12-03): `SincproApp` without `transport` joins the
provider around it — its transport and cache, its context, zone and currency — and brings only its
entities, definitions and facts (`ModelDefinitions`, which now takes `entities` too). quipu mounted
two: its zones' provider with a cache, and `SincproApp`'s with another cache and the same locale,
zone, currency, events and metas passed again. With `transport` it is a whole application, as
before. Story `81 · …ElBackofficeSeSumaAlProveedorDelSitio` (fails when it mounts a provider of
its own).

The web guide is in Sincpro's knowledge base (2026-12-03): the `web` domain of
sincpro_internal_mcp (`/web/mcp`, branch `feat/web-knowledge`), with its hard rules
(`_instructions.md`), `web_module_structure` (faces and how each renders, one entry per face, where
a component goes, a screen's anatomy) and `web_ui_style` (a root and its parts, hooks, readings vs
actions, server vs client, web-ui, words, stories) — from `PATTERNS.md`. Its test fails while the
domain does not exist (`tests/knowledge/test_web_knowledge.py`).

A part written outside its root now throws («… is drawn by its root») instead of drawing nothing
(`tests/parts.test.tsx`): web-ui would not find it either, and a silent gap is what the manifesto
forbids.

A record's notices are web-ui's (2026-12-04, #103): `RecordScreen.Notices` and `.Advice` resolve
into `Record.Notice` instead of drawing `Callout`s among the fields. Someone who saved first is
`bad` — the blocking band between the rail and the paper, with «Read it again»; a draft that came
back is `info`, in the rail's indicator, and can be put away; the server's advice is `info`, or
`warn` when the save will refuse it. Story `82 · Los avisos de un registro` (both plays fail with
the notices among the fields).

A record screen without a factory (2026-12-04): rewriting quipu's `registroSimple` — seventeen
options, `useEnlaces` and `useOtras` hooks passed as data — with `RecordScreen` showed what the root
could not say as values. Now: `tag` (the heading's tag, the screen's way), `creating` («Nueva
noticia»), `links` (what hangs off the record: `RecordScreen.Smart`, in the default rail), `actions`
that bring their own dialog (`DockedAction`: the screen calls the hook, the root draws the dialog),
and `RecordScreen.Fields hint controls` (a section's words; a field drawn the screen's way — a body
with pictures, a year — with its control and the record). Story 85 (each of the five fails it
alone).

What a hook-level screen no longer copies (2026-12-04, #112): `useRecordNotices(reading)` — the
edit's notices and the server's advice as `RecordScreen.Notices`/`.Advice` draw them, elements of
web-ui's slot for a screen that writes `Record` itself (quipu copied them as `Callout`s among the
fields) —, and `RecordScreen.Actions visible`, how many actions stay in sight beside the primary.
Story 89 (each fails it alone).

The voice (2026-12-04, #109): `SincproApp voice="tú"` installs web-ui's and the framework's Spanish
in tú (`SPANISH_COPY_TU`, web-ui 2.22; `SPANISH_FRAMEWORK_COPY_TU`); vos stays the default. The
composer's Spanish never addresses the person: one table. Story 88.

«Exportar» (2026-12-04, #32): the list's question on screen — filter and order, every page — as a
spreadsheet. The server exports JSON Lines (`exportRoute` + `downloadRoute`, client-framework; no
page of the list is fetched for it), and `core/export` writes the CSV a person opens: the model's
words as headers, the region's separator and decimal («;» and «1150,5» in `es-BO»), a BOM for the
accents. Offered, tucked among the list's actions, when the entity declares `export`. Decided
over Parquet for this: whoever asks «export it for the accountant» opens a spreadsheet. Left:
reading the export as it streams (it is read whole today) and the list's visible columns instead
of the model's. Story 87, `tests/export.test.ts`.

«Nuevo» for an entity that creates through `Edit` (2026-12-04): the list offered «Nuevo» only for
`create`, while the record it opens creates through `Edit` under the key the client mints — quipu
wrote its own «Nuevo» for every list. One rule now, `canCreate(entity, meta)`, for the list and the
record (`useRecord`). Story 85, `tests/edit.test.ts`.

A list's «new» in the business's words (2026-12-04): `EntityList create="Nueva noticia"` — quipu
turned «Nuevo» off and wrote the same action by hand to say it its way (`listaSimple`), and with
`useScreenColumns` a block lays itself out as the screen's form without asking the composer
where it opened. Stories 85 and 79.

A record's related lists, declared (2026-12-04): quipu counted what hangs off a record with a hook
per link (`useLoDelColegiado`, `useInscritosAlCurso`…), called before the record was read — each
asked once with an empty key. `RecordScreen links` now takes a `RelatedLink` — icon, words, the
entity listed, `where` from the record, the title its list opens with —; the root counts them
together once the record is read (`useCounts`) and opens the list. Story 85.

Who is who, and the screen's moment (2026-12-04): quipu's review screens renamed every username
of a record's history and authorship by hand (`usePorNombre`) and computed the dock's pill from
who looks (`can`). Now `FrameworkProvider people` / `SincproApp people` — the application's use
case, usernames → names, asked once per screen (`usePeopleOf`) — names them in every record
screen, and `RecordScreen moment` is the pill's word the screen's way, over the entity's
(`presented`). Story 86 (each fails it alone).

Open, from this work: the server-state cache to decide (#102 — §7 of ARCHITECTURE promises TanStack
Query, the code keeps its own), a record's notices as web-ui's `Record.Notice` (#103), and quipu's
adoption of these patterns (#104).

Next:

1. quipu on these patterns (#104): its factories replaced by parts, a session in a cookie read by a
   proxy, the site and the portal rendered on the server, one public entry per face, eslint and
   `sincpro-client check` in its CI.

The server-state cache is decided (2026-12-04, #102): the framework's own (`cachedTransport` and
the change feed), not TanStack Query — ARCHITECTURE §7 promised the latter and the code never had
it. Everything §7 wanted from it is done here; persistence is the POS's, behind its transport.

## 2026-12-04 — useServiceQuery and useServiceCommand (5.0)

- **The Command is the query.** `useServiceQuery(boundedContext, new CommandX(…), { follows,
enabled })` replaces `useServiceReading(useCase, args, { initial })`: no function around the
  Command, no list of arguments beside it. Keyed by `queryKeyOf` (bounded context, the Command's
  registered identity, its values), cached and shared by the provider's `QueryCache`
  (deduplicated in flight), invalidated by a followed write, another context or `refetch()`.
- **A command typed by its class.** `useServiceCommand(boundedContext, CommandX)` and
  `execute(new CommandX(…))` replace `useService(fn)` and `run(…)`; the Response is typed by the
  class and another Command is refused. `ServiceButton` keeps running the app's own function.
- **Prefetch and hydrate.** `prefetchQueries([[boundedContext, new CommandX()]])` and
  `<HydrationBoundary state>` replace `readOnServer` and the `initial` prop (`ServerRead`): a page
  hands its screens no props, they find the prefetched Response by running the same query.
- Known names on purpose — query, command, cache, prefetch, hydrate, response —: the user asked
  for the industry's words, never ours, where the industry has one. Measured in quipu: see its
  pull request.

## 2026-12-06 — A screen extended, not rewritten (#130)

From moving customer_cauor's last hand-drawn records and `{ action, dialog }` hooks to parts and
`<Action>` (0 left of each):

- Lists given as data take holes (`core/holes.ts`): `links`, `actions`, `rowActions`,
  `selectionActions` — `can(X) && { … }`, as children do.
- `title`, `subtitle`, `tag` receive the framework's own value (`standard`) to extend it.
- `RecordScreen.Notice when`: a notice decided on the record, as a part (web-ui's `Record.Notice` is
  a slot). Written alone it adds to the default screen; `RecordScreen.Actions` at the top of a
  written tree goes where the rail draws actions.
- `useActions`: the action scope for a piece of the application's own (a list, cards); it takes the
  entity's model when none is given — without it the record's id was read from `id`.
- `run` may be a plain function (a navigation, ticking lines).

Found on the way: a web-ui `Record.Dock` written outside the rail is ignored silently (web-ui only
reads it in the rail) — the framework no longer leaves one there, but web-ui could say so in dev.

## 2026-12-06 — An action is a component; a list is extended without rewriting it (#126)

- **`<Action>`**, one component for every place an action is offered: `EntityList.RowActions`
  (the row), `EntityList.SelectionActions` (the selection), `EntityList.Actions` (the bar),
  `RecordScreen.Actions` (the record). `run` / `command`, `rehearse` / `destructive`, `ask`, a
  window of the application's own as children (`useActionSubject`, `useActionWindow`); `when` a
  function or an `Expression`; `label` and `disabled` may read the subject. One runner per scope:
  busy and refused per action and subject, one window. Story `92 · Una acción es un componente`.
- **Contributions add to the default tree** — the four scopes above, `EntityList.Metrics`,
  `EntityList.Column` — instead of replacing it.
- **`EntityList.Metric`**: counted by the server over the list's search (`listing.searched`) and
  its `where`; pressed, it pins `where` (`listing.pin`, new and optional on `Listing`) under the
  search, without touching the bar's chips.
- **`EntityList.Column cell={Component}`**, and `cells` without memo (the table keeps one stable
  function per field calling the latest).
- **A face of the screen's gets `set.actionsOf(row)`** (`EntityListSet`).
- **`EntityList actions` takes a `DockedAction`** and draws its window, as `RecordScreen` did.
- **`EntityListProps` accept `| undefined`** on every optional prop, as `RecordScreenProps` do: a
  wrapper forwards its own optional props without `{...(x === undefined ? {} : { x })}`.
- Design and research: `docs/prd/PRD_05_design.md`, `PRD_05_research.md`.

### Found on the way

- **web-ui's rows face draws no row actions.** `RowActions` is a `<td>`: the narrow list (a phone,
  a panel) shows «Abrir en…» only, for `commands` as for `<Action>`s. A screen's own face gets them
  (`actionsOf`); the built-in rows face needs a web-ui piece that is not a cell (web-ui).
- **A server page renders no `<Action>`**: they register after hydration. React Aria's hidden
  collection document renders them on the server at the cost of rendering twice and patching
  `HTMLTemplateElement`; not worth it while the data props cover what a server page must show.

## 2026-12-07 — Group by a related record, and only the folds it allows (#397)

- **`groupableOf`** offers a to-one the model marks `groupable`, then one level of that record's
  groupable fields (`customer.city`, «Cliente › Ciudad»). A to-many is not offered: the server
  refuses it by name. A screen's `groupable` list still wins, paths included only when named.
- **A group's name** is `bucket.display` when the server sent one (already in the caller's
  language). `display: null` with a real value is «Sin acceso» / "No access" — never the id.
  An empty value stays «Sin valor». A grain key stays the period (`dateLabel` / the raw period
  in a pivot), so a chart can still fill the months.
- **`measuresOf`** asks a fold only when the field publishes no `aggregates`, or that function is
  in the list. An empty list (a `Money`) asks for none. A saved view that still asks for a
  refused fold is the server's `InvalidCriteria`, shown by `explain` as it arrives.

### Still elsewhere

- **The hour cut** is `part: "hour"` (a number 0–23), not a grain. web-ui's `GroupGrain` has no
  hour, and the bar would have to send `part`. Not offered here.
- **The in-memory store refuses a relation group** (`ProgrammingError`). Storybook does not open
  one; the database adapter is what answers a path. Ordering of groups stays the server's.

## 2026-12-08 — A record's conversation, and filters one press away (web-ui 2.26)

web-ui 2.26 (#119) draws a chat and a chatter as a composable API: `MessageView` in parts,
editing, delete with undo, retry, pins, reactions, threads, blocks, WhatsApp-style templates,
files and voice in the composer, a virtualized thread. The framework had no conversation at all:
cauor wrote its own (`conversacion.tsx`, three copies around it, three services), with the kinds,
the attachment chips, the five-file cap, the send and its failure by hand.

- **`ConversationSource`** (`core/conversation`): the application's read (a page, oldest first,
  an `older` cursor, whether the reader may log `notes`) and, when it has them, `post`, `edit`,
  `remove` / `restore`, `pin`, `react`, and the entity it `follows`. Not a contract invented
  here: sincpro_framework has no conversation role yet (`PURPOSE.md`), so the application hands
  its own routes, as it hands `uploads`.
- **`useConversation`**: the message is drawn before the server answers (`pending`); a refusal
  leaves it `failed` with its words and `retry`; edit, pin and react are drawn first and read
  again if refused; reading again keeps the older pages loaded (`refreshed`); writes of the
  followed entity and another context read it again.
- **`RecordScreen conversation={{ source, author, attach, voice }}`**: the messages and the box in
  the record's activity, beside its history. A fact that IS a message is drawn once
  (`withoutEchoes`) — cauor filtered that by hand. **`EntityConversation`** draws it alone.
- **`NamedFilter.quick`** → web-ui's `MenuOption.quick`: a pill under the bar. The panel's filters
  are found by those who open it; story 06 · FiltrosRapidos.
- Story 99 runs it on an in-memory source, failure and retry included.

Next, in the backend: a `messages` role in sincpro_framework's contract (read by cursor, post with
files, edit, delete, pin, react, `parent_id` for threads), generated like `events` — it becomes a
`ConversationSource` with no screen changing. Then threads in a composer panel, planned
activities («Lo próximo») and templates by channel.

## 2026-12-08 — The backend's discussion, and interactions from a screen

sincpro_framework 3.47 holds a record's conversation (`EntityDiscussion`, #405) and processes
several calls build (`Interaction`, #407). The client generates both (client-framework #98: the
`timeline`, `post_comment` and `amend_comment` roles on the entity; #402: an interaction's group).

- **`discussionSource(operations, entity, options)`** (`core/discussion`) and
  **`useDiscussion(entity, { viewer, notes })`**: the `ConversationSource` read off the entity —
  the timeline with `facts: false` (sincpro_framework#415: the comments alone, paged by the
  server), the files sent to the provider's `uploads` first, each change one `amend_comment`.
  An application no longer writes a source for it; cauor's `useFuenteDeConversacion` goes.
- **`interactionSession(operations, group, changed)`** (`core/interaction`) and
  **`useInteraction(group, { id, client, says, every })`**: the id `start` answered, the version
  each write sends, a 409 read again before it is said, and a heartbeat that answers who else is
  here — and the state as it is now, until the server pushes changes (sincpro_framework#408).
- Story 100 runs the discussion on an in-memory backend; `tests/discussion.test.ts` holds what
  travels for both.

## 2026-12-09 — The backend's conversation, and screens that hear what changed

sincpro_framework 3.48–3.49 replaced the record's discussion with a conversation of its own
messages (`EntityConversation`, #417, #419) and tells what changed as a `ChangeNotice` on
`GET /changes` (#421). The client brings the roles and `noticeHub` (client-framework #100).

- **`entityConversationSource(operations, entity, options)`** (`core/entity-conversation`) and
  **`useEntityConversation(entity, { viewer, notes })`** replace `discussionSource` and
  `useDiscussion`: the timeline with `include_events: false` (its `entries` of messages, `cursor`
  for older pages), `post_message`, `edit_message` (the files it keeps, by key), `change_message`
  (`delete`, `restore`, `pin`, `unpin`) and `react_to_message` (`remove` for the viewer's own).
  A redacted message is drawn deleted.
- **`ConversationPage.live`**: the topic the page names and where it stood; with the provider's
  **`notices`** (`FrameworkProvider notices={noticeHub(serverSentNotices(…))}`), `useConversation`
  reads the newest page again when anyone writes it.
- **`useInteraction`** reads again when the envelope's `topic` moves — another device's write is
  seen at once, not at the next beat; the snapshot carries `topic`.
- Fix: the heartbeat sent `says`, a field the backend does not have — what a client was doing was
  always lost. It is **`activity`** now (`useInteraction(group, { client, activity })`,
  `ClientPresent.activity`), as the backend names it.
- Story 100 runs the conversation on an in-memory backend; `tests/entity-conversation.test.ts`
  holds what travels for both.

## 2026-12-10 — Interaction members, «no answer» in words, live screens explained

- **`useInteraction` members as gestures:** `asistente.responder({ respuestas })`, typed member
  by member, over client-framework's `interactionSession` (#102), the same session a phone
  drives. `call(member)` and `join(id)` go; `read({ id })` joins. A member named like the
  snapshot (`state`, `busy`, …) is refused. `core/interaction` leaves this package.
- **No answer, in words:** a request that got no answer (`TransportError` with no status,
  `unknown_outcome`) is explained in the copy's words — «No se pudo hablar con el servidor»,
  «No se sabe si se hizo. Volvé a leerlo antes de repetirlo» —, never the transport's message.
  Story 17 asserts it.
- **[LIVE.md](LIVE.md):** what is live, where each topic comes from, and the trace of a message
  and of an interaction from one screen to another.

## 2026-12-10 — Threads, and chats with no record

sincpro_framework #440 makes the conversation a messaging core: threads, notification levels and
badges, messages a channel brought, and chats with no record behind them — a direct message, a
group, a channel — as an entity with roles of its own (client-framework #104 names them).

- **Threads.** `ConversationMessage` says its thread's `replies`, its `threadId` and the `channel`
  it came through (absent for the application's own); `ConversationPost.threadId` posts a reply
  under a message; **`ConversationSource.thread(id, root, page)`** reads one thread, oldest first,
  with its `root` — `entityConversationSource` implements it over the `timeline` role
  (`thread_id`).
- **`chatsSource(operations, chatEntity, { viewer })`** (`core/chats`): the caller's chats over
  `chat_list` — newest activity first, each a `ChatItem` with its `title` (a direct chat's other
  person), its last message, `unread`, `notified` (the badge) and `level` —, and each gesture its
  role: `open` (`open_chat`), `openDirect` (`open_direct_chat`, the one chat with a person),
  `changeMembers` and `edit`. A chat's messages are `entityConversationSource` over the same
  entity, threads included.
- `tests/chats.test.ts` holds what travels.

## 2026-12-21 — Catalog faces on an entity list

web-ui draws queue, compare, review, map, floor plan, calendar, Gantt and timeline as faces
of the same `List`. The framework maps entity fields onto those functions: a screen names
`queue={{ category: "state" }}`, `compare`, `review`, `calendar={{ start }}`,
`map={{ lat, lng }}`. Story `102 · El conjunto en otras caras`. The queue face is
`RecordQueue` (lanes of records). The peer is `@sincpro/web-ui` `^2.27.0`, the release that
publishes that API.

- **Queue.** Lanes are a choice field (the model's order, empty lanes kept) or, when the list
  is grouped, the server's piles. Inside a lane the order is the list's: the first numbered
  record is the first the server sent. Enqueue, richer grouping and «who is next» as a
  gesture stay for later — the list already holds the order.
- **Compare** reads the list's selection and the columns on screen; a numeric field can rank
  (`best`). **Review** walks the page.
- **Calendar, Gantt, timeline** draw the page in hand. `List.Calendar` still does not say
  which range it shows (`onRangeChange`), so asking the server for the month is not possible
  yet: the face would lie about days the page does not hold. Same gap as 2026-11-04.
- **Map.** `List.Map` draws web-ui's `RecordMap` loaded on use. Leaflet is an optional peer:
  a list that never offers a map does not install it.
- The peer range is `^2.27.0`: that is the first published web-ui with `List.Queue`,
  `RecordQueue`, compare `same`, and the other catalog faces. 2.27.1 is the same drawing.

## Catalog comparisons and visible periods

Story 102 compares exact decimals, changes the reference, refuses a partial selection
and finds a February invoice outside the initial page. Calendar and timeline can now ask
for the visible interval. Maps can supply their own criteria from the visible bounds.
The page ceiling stays in effect. Group and pivot measures still come from the server.

Remaining gaps include cross-page comparisons by identity, a Gantt range callback,
server queue positions and commands for claiming the next item. Whole-result medians,
distinct counts and weighted averages require server support before they can be offered
as list totals. The comparison helpers only operate on the bounded operands of a diff.

## Gantt previews and partial queues

Story 102 reads invoice dates and a customer field into a Gantt and renders a preview
for the hovered invoice. The chart's span covers the loaded tasks. The queue tells
web-ui when a lane size comes from a partial page. Absolute positions and totals still
belong to the service. Group paging within a lane is a separate interaction.

## Found while writing `./testing`

- **web-ui: a field is marked in one form style only.** `Field` and `DataField` carry `data-ui="field"`
  in the «settings» style and not in the dense one, and a value only read (`ReadValue`) is tied to its
  label by nothing: a screen reader does not say which field it is, and a test finds it by the group
  they share. `data-ui="field"` in both, and `aria-labelledby` on the value, would serve both.
- **web-ui: the copy table cannot be read in Node.** Its entry loads stylesheets, so the words of
  «Save», «Discard» and «Close» are written again in `src/testing/words.ts`. An entry with the copy
  alone would remove them.

## What a person does with N records and with one (2026-12-24, needs web-ui 2.34.1)

Read against the controls of OpenUI5, Ant Design, Element Plus and Kingdee, keeping what an ERP is
used for every day and web-ui could already draw or draws now:

- **Records that hang from one another** (story 123): `defineList({ tree })` and `useTree`. The
  expensive way — read the whole tree, draw the open part — is the one this package exists to
  avoid, so a level is a question and a branch is another.
- **Lines pasted from a spreadsheet** (story 120), **what a refused save has to correct** (121),
  **files looked at in place** and the camera (68, 76), **columns each person arranges** (110) and
  **Ctrl+P prints the view with the focus** (122).
- **The keys that work here, one press away** (124). Nobody finds out that Alt+← goes back or that
  a table answers to the arrows; «?» says it, reading what is bound so it never says one that does
  nothing.
- **A pile of new records** (125): «Save and new», the button SAP Business One puts on its own
  documents («Add & New»). Opt-in: beside every «Save» it would be a button nobody presses on a
  company's settings. The remembered choice of the last one used is left out — the shortcut costs
  nothing to learn and a button that changes what it does is read every time.
- **A voice note where a file goes** (76): `RecordField file={{ microphone }}`.
- **Several files in one field** (126). The model already published `list[StoredFile]`; it was drawn as
  lines with the storage key to type in, and left out of a screen that names no fields.
- **The pages a `RecordScreen` draws by itself are kept once opened** (126), as the ones an application
  writes already were. React reused one field for the next tab: photos on their way showed under
  «Papers», and what was searched in a related list was gone on coming back.
- **A key is the view's where it was pressed** (124). With two records on screen the last one opened
  answered both keyboards, and with an untouched record in a modal, Mod+S saved the half written one
  under it. web-ui's `ShortcutScope`, put around each `entityView` and the workspace's modal. With the
  cursor nowhere it is the view the workspace has the focus on (`current`, web-ui 2.34.1).
- **A draft that was dropped came back** with a reading asked before it, and the save pressed next met
  a conflict of the person with themselves: once in thousands of random sequences
  (`tests/recordAtRandom.test.tsx`), pinned in `tests/recordOpening.test.tsx`.
- **A file half way to its record** (127), read by two people who had not written it: a photo given
  while the record was being saved went out again with the ids of the save before; one that failed
  was dropped when a new record was stored, or by «Save and new»; «Discard» left the ones on their
  way to land in a clean record; a refusal that pointed at a photo just given broke the list of what
  to correct; and leaving with three on their way asked nothing. What a control holds beside its
  value is unsaved work now (`edit.unsaved`, `edit.notSent`), of one edit (`edit.key`). The random
  sequences send files too, and found one more: a save pressed while the screen read the record
  again went twice, or against its own draft.
- **«Save and new» from the keyboard left the last amount out** (125): a number says its value when
  the cursor leaves it, and a key takes the cursor nowhere.
- **A branch in any order** (`tests/treeAtRandom.test.tsx`): a branch open on another page stayed
  «reading» for ever after a write, one that failed to be read again kept rows that were no longer
  so, and the spreadsheet of a tree carried its first level alone. Back from another face, the rows
  of every level were drawn as the first one until the answer came, and the branches repeated them.
  Found before anyone used it.

Not done, and why:

- **A relation to a record of a tree is still chosen from a flat list.** web-ui has `TreePicker`; the
  form needs to know that the OTHER entity is a tree, which today only a list says. It enters when
  the entity can say it.
- **A month typed as a month** (a period, a card's expiry): web-ui has `MonthPicker` and
  `MonthRangePicker`, used today with `as`. The model has no type for a month, and a text that
  happens to look like one is not told apart: asked of sincpro_framework.
- **Going from panel to panel is not in the list of keys.** composer binds it to the place of the
  brackets (`BracketLeft`), where a Spanish keyboard has other signs: what would be written is not
  what the key says. It enters when composer says its keys (`useKeyboard` binds them and lists none).
- **With the cursor nowhere, a modal over ANOTHER surface takes the key** from the view with the focus:
  a window comes first in web-ui's `ShortcutScope`, and nothing there says which surface it covers.
- **composer's palette (⌘K) is outside every scope**: a key pressed in it may reach the page. To be
  put in one by composer.
- **A voice note recorded and not accepted yet goes with the control** that holds it: it is nobody's
  value, and nothing says so when the record is left.
- **Moving a record to another branch by dragging it.** It is an edit of its parent, with its version
  and its refusals; from its record it already is.
- **Search inside one branch**: the criteria has no «hangs from, at any depth»; a server that keeps
  the path of each record can be asked with its own filter.

## A refusal is seen and heard (2026-12-24)

Found adopting 5.20 in an application that uses it every day, in its back office and in its portal:

- **A step refused at the foot of a long process looked like a dead button** (story 115): the answer
  is written over the process, out of the window. `InteractionScreen` brings it into view, and
  announces «somebody answered first». In web-ui, `Failed` is an `alert` since the version after
  2.34.1: every `Refused` of this package is heard with it, with no change here. `Callout live` is
  there too; the `role="alert"` around ours leaves when that version is the one required.
- **A tour of a process pointed at `ol` and `footer`**, and each application kept by itself who had
  seen which: web-ui names `StepFlow`'s parts and has `useGuide`, one tour at a time.

- **`chooseRow` pressed the middle of the row** when its words were several cells': on a CI, whose
  fonts are wider, that was the button that copies a value, and the record never opened — it passed
  on every machine but that one. It presses the first of the words it was found by
  (`tests/browser/record.spec.ts` puts the button in the middle; red before).

### What a review of 5.20 found (2026-12-25)

- **One person answering twice in a row was told «somebody answered first»** (`tests/interaction.test.tsx`):
  the second gesture left with the version the first was about to change. `useInteraction` sends them one
  at a time now; the same one pressed twice is one; and what waited behind one that WAS late is not sent
  over what somebody else wrote.
- **The state of an interaction was typed by hand** in every block that reads it: it comes from the
  generated client (`StateOf`), and a misspelled field does not compile.
- **A gesture the interaction does not have drew nothing**, as one that is not allowed now: it throws,
  with the ones there are.
- **A number pasted into lines was read in the language and drawn in the region** (`tests/pastedLines.test.ts`):
  in Spanish with the numbers of Mexico, «1,500» was one and a half.
- **«All that match» took the count of the tree's first level** when the list went from flat to tree
  (`tests/tree.test.tsx`): 8 chosen said 1.
- **`Stages` written alone in a list took the bar, the table and the pager away** (story 116): alone, it
  adds itself to the figures, as `Metrics` does.
- **An installed copy table without a new word left a hole**: what it does not say is read in English
  (`tests/words.test.ts`), so a new word never forces an application to translate it to compile.
- **The guide of files taught a value the backend refuses.** `Edit` reads a file field as `StoredFile` —
  its key, name, type and size — and not as an upload's id; the fake server of stories 126 and 127
  turned one into the other, and hid it. It refuses it now, as the real one does.

### Found on the way, not done

- **The stage bar on a phone draws a number for every stage but the current one** («1 · In review ·
  3 · 4»): nobody knows what 3 is. It is web-ui's `StatusBar`.
- **A file that arrived and is not in the record yet.** An application whose own command takes the
  upload joins by hand what is on its way, what arrived and what was refused. `attachmentOfSending`
  draws the first; the other two are still over fifty lines that `useUploads` could answer.
- **A stored record that is closed.** «Read only once it is stored and of last year» is not the
  model's to say: `readonly_when` freezes the new record too. It is sincpro_framework's to say.
- **`SincproApp` takes no `savedViews`**: they are `FrameworkProvider`'s, and an application that
  only writes `SincproApp` does not find them.
- **A step that only calculates and gets no answer** says «it is not known whether it was done»:
  true of a write, and a scare for a calculation. The member would have to say it writes nothing.

## What a screen of its own had to write by hand (2026-12-26)

Found moving an application in production to 6.0: three things it kept writing for itself that any
other would write the same.

- **`EntityTags` said only the keys.** A screen that keeps a name beside each key had to draw its own
  chips over `EntityPicker` (65 lines). `onChange(keys, records)` now, the records by key.
- **The workspace's chooser answered `EntityPicker` a key with no record**, while the picker's own
  window brought its row: the same field said more or less depending on where it was drawn. The
  record is read before it is said now, and another choice made meanwhile is the one that stands.
- **A view written by hand knew no workspace**: `EntityTags` offered no «Search more…», a related
  record did not open. `screenView` gives it what `entityView` gives inside. It is asked for and not
  given to every view by `SincproApp`: a screen that draws a picker in a web-ui `Dialog` of its own
  works today, and would find the workspace's list inert under it. **For the next major:** give it to
  every view, with that dialog bringing `OwnChooser` by itself.
- **Reading again on coming back asked for an interval.** `autoReload={{ onReturn: true }}`, on a
  list, a record or a board, and `useAutoReload` around the whole application. A `useServiceQuery`
  that says what it `follows` is read again with what is around it: it was left out.
- **Back from «Search more…», the field's own list opened over what was just answered** and covered the
  button under it: a window that closes gives the focus back, and web-ui's `Picker` and `TagsField`
  open on focus. Fixed in web-ui, not here.

## One bounded context adds to another's screens (2026-12-26)

Found in an application in production whose member's record shows the account, the dues and the
payments of three other contexts: eleven imports among the three, going round. And its root was four
lists of every context's entities, models, views and menu.

- **`recordPoint(entity).add({ id, before | after, Block, Actions, links })`** (story 129): the place
  of a record is its entity's, so its owner opens nothing. The framework's screen draws what was
  added; one written by parts, where it writes `RecordScreen.Added` — left out, the console says it.
- **`extensionPoint<T>(key)`, `useAdded`, `Isolated`, `AdditionsProvider`** (story 130): the same for a
  place of the application's own, in a face with no workspace.
- **`SincproApp boundedContexts`** (`BoundedContextScreens`): a context comes whole, and the list may
  change while the application runs. A record that was open keeps what was typed.
- **`FrameworkProvider` read the models once**: an entity, or a model, given later drew a list with rows
  and no columns. It learns them as `ModelDefinitions` did; both do it in one place now.
- **The first error boundary of this package**: until now one block that threw took the whole view,
  and the composer's notice took the place of what was typed.

**Not done, on purpose:** a list's columns from another context. A column needs its data in the page's
reading — else it reads once per row —, and what the server lets another context add to a search is
not decided. It enters with an application that needs it.

## Several aggregates, none the owner (2026-12-26)

A record screen is about one record, and every other one on it is its guest. The screen that follows a
sale, its invoice and its deliveries is about none in particular, and an application in production that
needed one wrote by hand what waits for what, two saves and which of them arrived.
[Several aggregates](aggregates.md), story 131.

- **`useAggregates`** declares them by name — each one read off the ones before it — and governs them:
  what is unsaved, one save in order, what was refused, the key a new one takes from another. **`store`**
  hands the same save to one use case of the backend, when all or nothing is the rule.
- **`AggregatesProvider`, `useAggregate(entity)`** share them: a section asks for its own.
- **`AggregatesScreen`** is the screen, with the blocks of `RecordScreen`. A block is about the record
  around it and never about the screen, so one written for a record is drawn there and in a page with no
  workspace.
- **`useRecord(entity, null)`** answers `absent`: there is none, and it says so in its type.
- **What a sequence of gestures at random found** (`tests/aggregatesAtRandom.test.tsx`), and no scene
  had: what a save left was still said of the next sale opened, and a sale opened while another was being
  stored was the one `onSaved` told. Every opening is its own now.
- **`useScreenRecord(entity)` answered the nearest record whatever its entity.** It walks up to the one
  asked for; with none around, it still answers the nearest, and the console says it. **For the next
  major:** that is an error.

**Not done, on purpose:** the set read on the server (`initial`), a draft of the set, and N new children
declared at once — new lines are their parent's. Each enters with an application that needs it.

## The code read as a whole (2026-12-27, SP-2026-2690)

After 73 releases in two months, the package was measured as one piece of software. Nothing here
changes what an application writes: every public name stays, with the same type.

- **`web/list` and `web/record` imported each other**: 24 modules in one cycle, 16 at run time, so
  neither could be read, nor loaded, without the other. What both need is `web/entity/`; the order of
  the folders is a test.
- **`useRecord` was a state machine inside a hook** of 861 lines. It is `RecordSession` in `core/`, drawn
  by the hook. Old and new were given the same 1000 sequences of gestures at random: the same requests
  (6048 reads, 1536 saves), and 3% fewer renders.
- **A save could go out twice** (fixed): with a discard in between, «saving» went off while a save still
  waited for a file, and pressing again sent a second one from the version the first had just replaced —
  refused as a conflict with oneself. Found by the sequences at random, in the old hook too.
- **An aggregate's block replaced its own heading when its record came** (fixed, story 104): it drew one
  tree while waiting and another afterwards. One frame holds the three.
- **Assertions**: 105 the compiler no longer needed, and the four `as unknown as` left. The build loaded 50
  modules for nothing, by types imported as values. Lint holds both in `src/`.

**Left:** `RecordField` and `useEntityList` are the most branched pieces. `useGroups` and `useListing`,
the other two conversations, are sessions now (below).

## The list and its groups are sessions (2026-12-28, SP-2026-2690)

`useListing` and `useGroups` held a conversation with the server in refs and effects, as `useRecord`
did. They draw `ListingSession` and `GroupsSession` now, in `core/`. Every public name and type stays.

| Hook         | Lines     | Branches | `useRef` | `eslint-disable` | Its session                  |
| ------------ | --------- | -------- | -------- | ---------------- | ---------------------------- |
| `useListing` | 330 → 74  | 80 → 12  | 15 → 2   | 4 → 0            | 334 lines, 70 branches, Node |
| `useGroups`  | 546 → 129 | 142 → 22 | 9 → 0    | 2 → 1            | 351 lines, 85 branches, Node |

Old and new were given the same sequences of gestures at random — typing, filters, pages, groups opened
and split, late and failed answers, another company, session, scope or entity —, and what they asked and
showed was compared after each: 2 400 sequences, 168 000 gestures, 57 858 requests. They differ only in
the five mistakes of the old hooks below, and the new ones draw 5.5% less (164 418 → 155 297 renders).

Fixed, each with a scene in `tests/listingOnScreen.test.tsx` that fails over the old hooks:

- **A list showed another scope's rows as its own.** With the first page read on a server (`page`), the
  second change of scope drew that page again — Andina's records under Initech — and asked for nothing.
- **A group kept the rows of the question before.** Opened and closed while a search was on its way, its
  late answer landed on the closed group, and opening it again showed rows the search leaves out.
- **Split another way, the groups that were open were asked again** when the answer was already in the
  cache, though the new split starts closed.
- **What was being typed over one entity asked the next one's list twice**, once its pause ended.
- **Typed before the model came and then erased**, the same question went out again when it came.

**Left as it was, on purpose:** a grouped list whose scope changes still reads its own page, which nobody
draws; grouping a tree asks one flat page first, for the same reason; and under StrictMode, in
development, a list born with `page` is read once more.

**For the next major:** nothing here imports `@sincpro/criteria-react` any more (only `useListing` did). It
stays a peer dependency until then: an application may import it without declaring it.

**Left, in the order they would pay:** `useGroups` (546 lines) and `useListing` are conversations too, and
would read as sessions; `RecordField` and `useEntityList` are the most branched pieces left.

## The debt, paid (2026-12-28, SP-2026-2691)

A release about how the package is made, and about what reading it whole turned up. Every public name
stays, with its type; what is new is added.

| Measured                                                             | Before  | Now     |
| -------------------------------------------------------------------- | ------- | ------- |
| One letter in a form of 24 fields                                    | 3.90 ms | 0.30 ms |
| A list of 80 rows × 10 columns, when its screen draws again          | 17.3 ms | 2.8 ms  |
| The same, read again with the same answer                            | 29.6 ms | 4.8 ms  |
| Memory held by the cache after 3 000 different searches of 50 rows   | 50.0 MB | 0.2 MB  |
| A list opened in the workspace, from the press to its rows           | 367 ms  | 40 ms   |
| A workspace with a list and a record, downloaded (gzip, React aside) | 597 KB  | 559 KB  |
| Exports that explain nothing to an editor                            | 103     | 0       |
| Blocks of 60 tokens written twice                                    | 5       | 0       |

Times in Chrome, a production build, both versions over web-ui 3.2: the best of three rounds of medians.

- **A root is a frame.** `RecordScreen` (579 lines) and `EntityList` (976) read their tree in one pure
  function and ask each concern of a hook; a screen's actions, several aggregates and the lines' editor
  are a module per concern. What each means is in PATTERNS §1 and §3. In `core/`, how a value is written
  (`valueText`) is apart from how a field is read (`present`), and an edit is four questions: the state of
  a field, what a change reaches, what is missing, what the server refused.
- **A field has one language.** Its name, a part of an embedded value by its path (`receipt.number`), and
  a relation by either of its two names (`customer`, `customer_id`) work wherever a field is named: a
  form, a column, a group, a refusal, an export, a row's face.
- **Fixed, each with a test or a story that fails without it:** a refusal of a checkbox or of a part of an
  embedded value was said nowhere; a many2many named by a screen could be typed over; a wizard held
  «Next» for a customer already chosen; a line whose required part had no column could not be finished; a
  pivot the server refused looked empty; an export wrote «[object Object]», instants in UTC and a text a
  spreadsheet would run; records with no value vanished from a timeline by a relation; an action that
  asked told `afterRun` twice; an answer that came while its screen was hidden (`<Activity>`) left a
  button busy for good; and `SincproApp` took neither `savedViews` nor `notices`.
- **Lint holds what a reader had to:** no value goes untyped, a name has one door, an `undefined` prop is
  an absent prop.

**Found on the way, fixed where it belongs:** the 300 ms were React's, which holds whatever appears after a
`Suspense` fallback, and every view was a `lazy` of its own (web-composer 1.10.1); a relation and an
embedded value dropped part of what `field` was told of them (`required`, `readonlyWhen`), and the zone
was asked of the platform once per value written (client-framework 3.13.1). And with web-ui 3.2: a list
inside a record put the server's page in another order, its blanks last (`sortingMode`), and a piece that
loads when it is drawn is web-ui's own. The three are the minimum this version asks for.

**Left:**

- **A natural key in a relation.** A many2one holds the identity of the record it points at, and a record is
  fetched by its key (`keyFieldOf`). Where the two differ, `useLookup`, the pickers, the name book and a
  related list still read one as the other. No application declares such an entity today.
- **For the next major:** the deprecated `capped` and `groupsCapped`; `stats` of a `Dashboard`, and `w` and
  `h` of a plan, by their whole names.
- An export of a relation writes its key unless the page brought the record.
