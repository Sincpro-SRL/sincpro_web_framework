# Patterns

How a piece of this framework — and a screen of an application built on it — is shaped. Each
pattern is the answer to one question; a piece that answers it another way needs a reason written
in `ROADMAP.md`. `MANIFESTO.md` says what we believe; `ARCHITECTURE.md` how an application is laid
out; this page is how the code in it is written so that it reads easily and extends without
patches.

## 1. A screen piece is a root and its parts

**Question: how do I take the framework's default and change one thing?**

A screen piece (`RecordScreen`, `ListScreen`, `CollectionList`, `InteractionScreen`) is a **compound component**: a root that
reads and holds the state, and parts that each draw one region from it.

```tsx
// The default: the whole screen, from the model.
<RecordScreen entity={invoiceEntity} />

// One piece replaced, the rest kept.
<RecordScreen entity={invoiceEntity}>
  <RecordScreen.Rail />                       {/* written empty: the framework's rail */}
  <RecordScreen.Paper>
    <RecordScreen.Notices />
    <InvoiceTotals />                         {/* the application's own block */}
    <RecordScreen.Fields names={["customer_id", "due_date"]} />
    <RecordScreen.Audit />
  </RecordScreen.Paper>
</RecordScreen>
```

The rules, which every root follows:

| Rule                                                    | Why                                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------------------- |
| No children: the whole default                          | Zero code first: the screen exists before anyone writes it                       |
| A part that is not written is not there                 | The tree says what is on screen; no `showX={false}` props                        |
| A part written empty draws its default content          | Replacing one region never means rewriting its neighbours                        |
| The root draws its children only once the data is ready | No `status === "loading"` guards in every screen                                 |
| A block of the application reads the root by a hook     | `useScreenRecord(invoiceEntity)` — never props threaded through three components |
| Anything that is not a part passes as it was written    | web-ui's own slots and the application's components go anywhere in the tree      |

**How parts reach web-ui.** web-ui's archetypes (`Record`, `List`) read their slots as data, by a
mark on the element, so a slot wrapped in a component of ours is never found. A part that becomes
a web-ui slot is therefore a **mark with a `resolve` function**: the root replaces it by the slot,
filled from its state, before handing the tree to web-ui (`part`, `resolveParts`). A part
drawn inside a region (`Fields`, `Sections`) is an ordinary component that reads the root's
context. Never wrap a web-ui slot in a component.

**Where each part goes.** A part sits where web-ui reads its slot; one written outside its root,
or hidden inside a component of the application, throws («… is drawn by its root»). Where it is
DRAWN is web-ui's: `Notices` and `Advice` are the record's notices (`Record.Notice`), written at
the top or in the paper — the blocking one stays in view between the rail and the paper, the rest
gather in the rail's indicator; none goes among the fields. **A block of the application is drawn where it is
written**: in the paper, among the fields; in a list, over the rows when it comes before the first face and under
them when it comes after.

| Root             | At its top                                       | Inside                                                                                                                                      |
| ---------------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `RecordScreen`   | `Rail`, `Notices`, `Advice`, `Paper`, `Activity` | `Rail`: `Crumbs`, `Pager`, `Smart`, `Metrics`, `Actions` · `Paper`: `Notices`, `Problems`, `Fields`, `Sections`, `Advice`, `Pages`, `Audit` |
| `CollectionList` | `Bar`, `Faces` or each one, `Notices`            | `Bar`: `Crumbs`, `Identity`, `Search`, `Actions`, `Pager`                                                                                   |

**The faces a list tree offers are the ones it writes**, in its order, and where it writes
`<CollectionList.Faces />`, the ones the root was asked for (`faces`): a list with one's own block over the rows is
`Bar`, the block and `Faces`.

**What a tree CONTRIBUTES adds; what it lays out replaces.** `CollectionList.RowActions`,
`.SelectionActions`, `.Metrics`, `.Column` — and `.Actions` / `RecordScreen.Actions` with
`<Action>`s inside, `RecordScreen.Metrics` — are contributions: written alone in the root, the default tree stays and
they are added to it. Writing a region (`Bar`, `Table`, `Rail`, `Paper`) is still writing the
whole tree. See §1b.

**A part is told whose the fields it names are.** Inside a tree the compiler cannot tell what the root holds:
`<CollectionList.Queue<Due> category="state" />` and `<RecordScreen.Fields<Due> names={["concept"]} />` refuse a
field a due does not have, and not told they take any text. A part that takes the root's own type names what it
takes (`CollectionQueue`, `RecordFieldsProps`), for a component that wraps it.

**Not** a component with thirty props. A prop is right for a value (`entity`, `fields`,
`actions`); a region is a part. What a root knows before it draws lives in its controller hook
(`useCollectionList`, `useRecordScreen`), never mixed with its tree. `EntityList` is the same root told what an
entity knows of itself (`useEntityList`), with the same parts.

**A root is a frame.** It reads what is written ONCE, with a function that draws nothing and is
tested with no screen (`readRecordScreen`, `readCollectionList`), asks each concern of its own hook, and
hands web-ui the tree its parts resolve to. Two rules come from there:

- **Nothing written is the default, whatever left it so.** `{sendsMail && <RecordScreen.Actions>…}`
  where no mail is sent is a screen that adds nothing: the default one, never a blank record.
- **A face written as a part adds to what the root asked of it** — `timeline={{ start, end, row }}`
  on the root and `<CollectionList.Timeline options={…} />` in the tree are one timeline —, and the part
  wins where both speak.

**What a root says of its record is a value, computed from the record.** A record screen's
heading, pill and links are props of the root — `title`, `subtitle`, `tag`, `creating`, `moment`,
`links`, `actions` —, never a slot the application writes by hand. What hangs off a record is
declared (`{ icon, label, list, where, title }`): the root counts the links together and opens
them — a hook per link asked before the record was read. An action that needs a dialog is the
screen's `<Action>` with the window as its children (§1b) — the hook returning `{ action, dialog }`
(`useServiceAction`) still works, and a list draws its dialog too. A block of the application lays itself out with
`useScreenColumns()`, never by asking the workspace where it opened; who is who comes from the
application's port (`people`), never renamed in a screen. A list says «new» in the business's
words (`create="Nueva noticia"`).

<a id="a-screen-of-your-own-by-parts"></a>

### A screen of your own, by parts

What an application draws may be opened by others the same way: `part` says what a part becomes with what its
root knows, and the root resolves the tree it was given, or the one it has by default.

```tsx
const Totals = part<{ title?: string }, Closing>(
  "DayClosing.Totals",
  ({ title = "Sold" }, closing) => <Metric label={title} value={closing.total} />,
);
const Rows = part<NoProps, Closing>("DayClosing.Rows", (_props, closing) => (
  <ClosingRows rows={closing.rows} />
));

function DayClosingRoot({ children }: { children?: ReactNode }) {
  const closing = useDayClosing();
  return (
    <Block>
      {resolveParts(
        children ?? (
          <>
            <Totals />
            <Rows />
          </>
        ),
        closing,
      )}
    </Block>
  );
}
export const DayClosing = Object.assign(DayClosingRoot, { Totals, Rows });
```

With nothing written it is whole; with one part written, only what is written. A block of anybody's own goes
between them as it is. `partsIn` and `writtenIn` read what a tree contributes before it is drawn. Story 142.

## 1b. An action is a component, written where it is offered

**Question: how do I add «Confirmar» to each row, «Importar…» to the bar, «Aprobar» to the record —
with a window, a dry run, a condition, my own hooks?**

```tsx
<CollectionList collection={pedidos}>
  <CollectionList.Metrics>
    <CollectionList.Metric label="Por pagar" tone="warn" where={["estado", "=", "PENDIENTE_PAGO"]} />
  </CollectionList.Metrics>
  <CollectionList.RowActions>
    <Action id="pagar" label="Pagar…" icon={QrCode} primary
      when={["estado", "=", "PENDIENTE_PAGO"]}>
      <PagarOrden />                 {/* its window: useActionSubject() is the row */}
    </Action>
    <AccionRecibo />                 {/* the application's own, with its hooks */}
  </CollectionList.RowActions>
</CollectionList>

<RecordScreen entity={colegiadoEntity}>
  <RecordScreen.Actions>
    {can(ADMINISTRAR) && <AccionesDeSituacion />}
  </RecordScreen.Actions>
</RecordScreen>
```

| Where it is written               | Its subject — what `run`, `when`, `disabled`, `label` receive |
| --------------------------------- | ------------------------------------------------------------- |
| `CollectionList.RowActions`       | the row                                                       |
| `CollectionList.SelectionActions` | the selection (`ListSelection`: keys, or all that match)      |
| `CollectionList.Actions`          | nothing — the bar                                             |
| `RecordScreen.Actions`            | the record, once stored                                       |

- **One component, one gesture.** `run` (a use case on its bounded context, executed with the
  gesture it is handed: `execute(command, gesture)`) or `command` (the operation itself — a
  method of the client, a command of the record, or of the collection over what is chosen —, run with its
  idempotency key); `rehearse` / `destructive` ask the dry run first; `ask` opens its
  fields first; children are a window of the application's own, which reads `useActionSubject()`
  and ends with `useActionWindow()`. A refusal opens its window: never silent.
- **`when` is a function or an expression.** `(pedido) => pedido.recibo !== null`, or a criteria
  `Expression` read with the model, as the server's hints are. A hint, never protection.
- **The root runs them**: busy and refused per action AND per subject — a receipt asked on one row
  does not turn off the others —, one window at a time, the list read again after a row's action.
- **It is React.** Wrapped in the application's component (with its hooks), written under a
  condition, drawn in the order written: each `<Action>` leaves a hidden mark and the scope reads
  them in document order.
- **What a server page renders.** An `<Action>` registers once mounted: a page rendered on the
  server draws its scope's actions after hydration. A bar action that must be in the server's
  HTML goes as data (`CollectionList actions`).
- **The props still work** (`commands`, `rowActions`, `actions`, `selectionActions`): data for
  what has no state. A face of the screen's gets what each row offers as `set.actionsOf(row)`.
- **A scope of your own.** A list, cards or a panel the application draws takes `<Action>`s as its
  children with `useActions({ name, children, subjects, keyOf, definition })`: `rowActionsOf(subject)`
  and `dockActionsOf(subject)` give web-ui's data, `drawn` holds them and their window — the same
  runner as the framework's scopes, so «Recibo PDF» is written once for every place.

**Figures and cells.** `CollectionList.Metric` counts on the SERVER the list's search AND its `where`,
and pressed, pins that `where` under the search (`collection.pin`) — the bar's chips untouched. A
figure of the application's own is any component inside `CollectionList.Metrics` reading
`useScreenCollection`. `CollectionList.Stages` is a figure per stage of the state, all counted in one
question ([stages](stages.md)). `CollectionList.Column name cell={Component}` draws a cell with a component written
at module level — no memo; `cells` needs none either now.

**A record extended, not rewritten.** `title`, `subtitle` and `tag` receive what the framework would
say as their second argument, to complete it — `subtitle={(c, rol) => [rol, "usuario " + c.id].join(" · ")}`.
`<RecordScreen.Notice tone title when={(c: Cuenta) => !c.activo}>` is a notice of the screen's own,
decided on the record (web-ui's `Record.Notice` is a slot: a component of the application cannot
decide it). Written alone, notices and `RecordScreen.Actions` with actions in it ADD to the default
screen; `RecordScreen.Actions` at the top of a tree written by hand goes where the rail draws its
actions, and `RecordScreen.Stages` puts its bar in the rail — with or without one written.

## 2. Each level is used without the one above

**Question: which piece do I take?** The one that solves the screen, and one of a level below only in the part that does
not fit ([the levels](levels.md)):

| You have…                            | Many                                         | One                                              |
| ------------------------------------ | -------------------------------------------- | ------------------------------------------------ |
| something with a name                | `<EntityList entity>`                        | `<RecordScreen entity>`, `<EntityRecord entity>` |
| data, whoever has them               | `<CollectionList collection>`                | `<RecordForm record>`                            |
| one region that is the application's | `CollectionList.*` and `useScreenCollection` | `RecordScreen.*` and `useScreenRecord`           |
| a whole drawing of its own           | `useCollection`, `useGroups`, `useSelection` | `useRecord`, and `RecordField` where it helps    |
| no screen: a job, a script, a server | `readCollection`, `exportCollection`         | `readRecord`, `saveRecord`, `runOnRecord`        |

A level never depends on the one above it: a hook never needs a component, and a part never
needs the declarative root's props it does not read.

**A piece that draws data is handed them.** It takes a `Collection` or a `RecordReading`, with everything that can be
asked of it, and says what happened (`onOpen`, `onSaved`). One that takes an entity, and looks inside for who answers,
cannot draw three rows somebody has in hand.

**A piece of a level above adds properties, and hides none.** `EntityList` returns the properties of `CollectionList`
(`useEntityList`): what an entity says by itself is written by the screen when it wants it another way.

## 3. A hook earns its name

**Question: when is something a hook?**

A hook exists when it does one of these, and its name says which:

| It…                                                 | Named                    | Example                                         |
| --------------------------------------------------- | ------------------------ | ----------------------------------------------- |
| reads something from the server, with status        | `use<Thing>` → a reading | `useRecord`, `useCollection`, `useServiceQuery` |
| runs an action on a gesture                         | `use<Verb>` → an action  | `useServiceCommand`, `useRecordCommand`         |
| follows a store or a stream                         | `use<Thing>`             | `useContextValues`, `useWrites`                 |
| binds the process (locale, zone) to a pure function | `use<Thing>Of`           | `useTextOf`, `useSummaryOf`                     |
| reads the root around it                            | `useScreen<Thing>`       | `useScreenRecord`                               |

A hook that only renames another hook, or passes its arguments through, is not written: call the
one below. The pure function a binding hook wraps is the client's — `textOf` of `@sincpro/client-framework`,
`summaryOf` of its `/records` —, so a server or a test uses it without React.

A reading answers a union by `status` (`loading | ready | failed`); a screen narrows it once, at
the root, never in every block.

**A controller is one hook per concern.** When what a piece knows before it draws grows past one
screenful, it is composed of hooks that each answer one question, in a folder beside it:
`useCollectionList` is `useListChoosing`, `useListColumns`, `useFoldedPivot`,
`useListGrouping`, `useListPaging` and `useListRowActions` (`collections/components/collectionList/`). Each takes what
it reads as named arguments and returns named values; the controller only puts them in order. One that
keeps nothing is a plain function (`rowLooksOf`), and is tested as one. `useRecordScreen` is
`useAuthorship`, `useNeighbours` and `useSaveAndNew`, with `headingOf` and `momentOf`
(`screens/components/recordScreen/`).

**What the last draw handed is read through `useLatest`.** A handler or an effect that must call the
function of NOW — not the one of the draw it was made in — keeps it with `useLatest(value)` and names
it among its dependencies; `useLatestWriter` when a handler also writes it. Never a ref written in the
middle of a draw: React may throw that draw away. What is read WHILE drawing is a value, never one of
these.

**No hook keeps a `mounted` flag around a `setState`.** React lets one on a component that left go by
itself, and under `<Activity mode="hidden">` the flag loses the answer that comes meanwhile: the button
stays busy for good. What must not land late says what it belongs to — the key of its question, the
session it was asked by.

**A hook that holds a conversation draws a session.** When what a hook keeps has an order — a read
that may arrive late, a save that waits for a file, a draft, a discard in between —, refs and effects
that must agree with each other are a state machine nobody can read. It is written as a class of
the client with no React: one immutable `snapshot`, `subscribe`, and a method per gesture; the hook
makes one per subject and draws it with `useSyncExternalStore`. `RecordSession` is `useRecord`'s,
`CollectionSession` is `useCollection`'s and `GroupsSession` is `useGroups`'; all are
@sincpro/client-framework's, where their tests drive them in plain Node. What only follows one
value, or one request, stays a hook.

What changes under a session that stays — the operations, a size, the question a list hands its groups —
is `given` to it in a layout effect; what makes it another subject is another session, made while
rendering. What the screen calls does not change with either: a gesture starts from what the session
holds now, never from the render its callback was made in.

**Never pass a hook as data** (`{ useLinks: () => … }` in an options object): a hook is called by
a component. A factory that needs one is a component with parts.

## 4. Where a piece goes

**Question: where does it go, so that opening the folders is enough to find it?** The tree is
ARCHITECTURE §2, the one tree; this is how a piece finds its place in it. Two questions, each
with one answer.

**Who owns it** decides the unit — asked in this order, the first yes decides:

1. **An entrypoint is the main component**, nothing else: a screen's pieces — a form, a section,
   a figure of the panel, a list of criteria — live in `components/`. What only that screen uses
   and is not a piece (a one-off action) stays inside the screen's file.
2. It belongs to one bounded context → that context's `components/`. A piece that names one
   context's entity stays that context's, published in its `react.ts`, however many contexts draw
   it (the payment step two contexts embed is `pagos`'s).
3. It is generic over `Entity<T>` and names no context's fields → `common/components/<subject>/`.
4. Nothing of the business is in it: a primitive any application would use → **web-ui** (until
   it is there, `common/components/atoms/` and an issue in web-ui); one of this application's
   own — its brand's blocks, its card, its title — → `common/components/atoms/`.

**What it is** decides its folder: a context's `components/` is **atomic design**, the level
first.

```
<context>/components/
  entidades.tsx     the context's entities, presented
  atoms/            no context, only props — the app's own primitives on top of web-ui's
  molecules/        one piece coupled to its context — its domain, its Commands, the bus
                    (`useServiceQuery`, `useServiceCommand`) —, even when it executes something
  organisms/        orchestrates molecules of one context — a section, a card made of pieces
  templates/        a root and layout: owns what its parts share, gives it by context (Context API,
                    `<root>.context.tsx` beside it), renders `children` into its regions; the list
                    definitions and composition helpers it reads
  hooks/            a read or an action used in MORE than one place — promoted when it repeats
  constants/        navigation, menus, brand, criteria, formats, a template's data
```

**There is no `lib/`** (`sincpro-client check` refuses one): a pure business rule is the context's
`domain/`, a constant `constants/`, composition `templates/`, the browser's IO (downloads, media)
`infrastructure/`. **A component may use the bus directly**: a one-off read or action stays in the
component that does it — a hook only when it repeats, so a screen reads top to bottom.

An atom of the application (a brand block, a card, a title) lives in `atoms/`, on top of
web-ui's. `sincpro-client check` reads the level by what a piece imports: an atom imports no
context's domain, services or adapters, no hook and no higher level; a molecule imports no
molecule and no organism — one that composes is an organism. No level in the file name — the folder
says it.

**How big it is** decides what is inside a level. A small or simple context keeps its pieces loose
in each level. Past **15 files**, inside each level the pieces group by aggregate or subdomain —
`pagos/components/organisms/pago/ficha.tsx`, `organisms/mensualidades/…` — and what spans the
aggregates stays loose in the level. Never the other way round (`<aggregate>/organisms/`): the
level is what a reader looks for first. `common/components/` groups by subject inside each level
(`molecules/brand/…`, `organisms/log/…`); `common/components/hosts/` and `ports/` are contracts,
not levels.

Elsewhere the kind is still in the name: a screen `.view`, `.list`, `.record`, `.step` (§5), a
root's `.context`, in `services/` a `.feature`, `.service`, `.handler`, and `.stories` beside every
molecule, organism, template and screen.

- **A component that renders nothing is a hook.**
- **A template is composition, never a factory.** A factory is a function that returns a
  component or a `ViewSpec`, called at module scope (`registroEnRevision(opts) => View`):
  forbidden — except the framework's view builders (`entityView`, `listView`, `screenView`) in a screen folder's
  main file (`cursos/cursos.ts`); its `index.ts` only exports it — **an index never holds logic**. A template is a component in the tree — a root, or one that renders a framework root
  and leaves its regions to `children`. It turns into a factory when it stops taking `children`,
  or takes a callback returning JSX for a region it could take as a child. A record's callbacks
  (`(r) => value`) are values, not a factory.
- **What another context embeds is an organism or a template of its `components/`**, published in
  `react.ts` — never a `.step`: the embedding context's `.step` wraps it.
- **A piece that needs the workspace itself** (opening a window, choosing in one) never imports
  composer from `components/`: it reaches it through the face's `open` and `navigate` ports — or,
  if only one face draws it, it lives beside that face's screens.
- **A kit** — a hook that returns values for a root's props, and parts that read that root (a
  review's `useReview` and its blocks over `RecordScreen`) — is neither: it is how one concern is
  shared across screens without a second root.

## 5. A screen and its state

**Question: what is a page, and where does its code go?** A screen is a use of the business on
one face: a folder in `<context>/entrypoints/<face>/`, named by its files.

```
pagos/entrypoints/admin/
  pagos/      pagos.ts (entityView)  pagos.list.tsx  pago.record.tsx  index.ts (exports only)
  menu.ts  panel.ts   what this context brings to the admin's menu and panel
  cobrar/     cobrar.view.tsx (a <Wizard> over the payment)  resumen.step.tsx (a block of one step: useWizardRecord(payment))
  hosts/dashboard/   what this context brings to the admin's dashboard (ARCHITECTURE §9)
```

- A screen **composes**: a root (the framework's or a template), organisms, values. It may map a
  value to words and tones; it never decides **who may, how much or whether** — that is a
  capability, an amount or a count the backend publishes (a record's available actions, a
  query's total).
- **A hook exists only when it repeats**: a read or an action used once stays in the component or
  the screen that does it (the bus and its Command); used in more than one place, it is promoted to
  its context's `hooks/` (`hooks/<aggregate>/` once the context groups by aggregate), published in
  `entrypoints/react.ts` if another context uses it; generic over `Entity<T>`, `common`'s.
- The framework's hooks are called, never wrapped (§3).

## 6. Context: injection and a root's state — nothing else

| Case                                                                | Where it lives                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A face's ports: session, `can`, `open`, `navigate`, uploads, people | their types and contexts in `common/components/ports/`; the face provides them, components read them                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| The view a screen is drawn in: its `resource` and `api`             | web-composer's `useView()`, in the screen (`entrypoints/`) — never handed down to `RecordScreen`, `ListScreen` or `RelatedRecord`, which read it themselves. A component (`components/`) imports no composer (`sincpro-client check`): it opens through the framework — `RelatedRecord`, `useOpen()` for a list under a cut or a new record, `useReplace()` to put the record it registered in its place, `useRecordPlacement()` for a `Record` it draws by hand, `useRecordOpening()` as a many2one does — or receives what its screen decided. The view's own list is `ListScreen`; `EntityList` is a list inside something and takes `api` only when it is the view's on purpose |
| A framework root sharing with its parts                             | already there: `useScreenRecord`, `useScreenCollection`, `useBoardPeriod` (a `Dashboard`'s period), `useWizardRecord`, and inside an `<Action>`'s window `useActionSubject` / `useActionWindow`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| What an action asked, in its `run`                                  | typed by its `ask` (`AnswersOf`): `run={(c, { situacion, motivo }) => …}` — a choice gives its values, a required field is given, an optional one may be `undefined`. Never `String(asked.x)` or a cast back to the type the `choices` already say; a list of fields worth reusing is declared `as const`                                                                                                                                                                                                                                                                                                                                                                           |
| A flow in one file                                                  | its `useState` — no context                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| A flow over one entity whose draft survives a reload                | `<Wizard entity resource>`: the record's own draft and preview (`useRecord`, `newEntityId`), each `Wizard.Step` its fields; the step in the window's `params` (`step`/`onStepChange`). A branch that depends on a rule reads a field or a capability the backend publishes                                                                                                                                                                                                                                                                                                                                                                                                          |
| A flow whose steps are files; a template's parts                    | the root's context (`<root>.context.tsx`), read with its `useX()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| What changes on every keystroke (a POS cart)                        | the root owns a store (`useReducer` / `useSyncExternalStore`); its context carries a **stable** handle; parts read with a selector (`useCart((c) => c.total)`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| A value contributions share (a dashboard's period)                  | the framework root's: the face's host renders `<Dashboard periods>` and each contribution reads over it (`Dashboard.Count`/`.Chart`, `useBoardCollection`) — a host contract never carries it again. `period`/`onPeriodChange` into the window's `params` only when it must survive a reload                                                                                                                                                                                                                                                                                                                                                                                        |
| What the server says (lists, records, readings)                     | never a context: the framework's hooks and their cache                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| What survives a reload (an offline queue)                           | `common/infrastructure/` (a transport with its queue), read by a hook in `common/components/offline/` — never React state; what it computes offline (a total) is a Feature over the prices the backend published, checked again on sync                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| The theme                                                           | web-ui's                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

The rule: **a context injects, or a root gives its parts what they share.** It is never a store.

## 7. Views that mix aggregates or bounded contexts

**Two aggregates a person reads as one** — a member and the account they sign in with, a payment
and the dues it covers — are one template with one block per aggregate, opened by any of them:

```tsx
function PersonRecord({ entity }: { entity: OpenedEntity }) {
  return (
    <RecordScreen entity={entity}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Aggregate
          entity={memberEntity}
          title="Member"
          id={(one: Account) => one.id}
        >
          <RecordScreen.Actions>
            <MemberActions />
          </RecordScreen.Actions>
          <MemberData />
        </RecordScreen.Aggregate>
        <RecordScreen.Aggregate
          entity={accountEntity}
          title="Account"
          id={(one: Member) => one.id}
        >
          <RecordScreen.Actions>
            <AccountActions />
          </RecordScreen.Actions>
          <AccountData />
        </RecordScreen.Aggregate>
      </RecordScreen.Paper>
    </RecordScreen>
  );
}
```

| Question                            | Answer                                                                                                                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What changes with the way in?       | Whose call to action the dock gives: the opened record's. The other's steps wait in «More», under its name                                                                                          |
| Who is edited?                      | Both, each saved by itself: one record, one version, one transaction                                                                                                                                |
| Who tells the blocks to read again? | The write: its Command declares every entity it changes (`entity_tags` on the server)                                                                                                               |
| How does a block know its record?   | `useScreenRecord(entity)` — the same block in either screen                                                                                                                                         |
| N of the other?                     | A list inside the block (`CollectionList embedded`), its `RowActions` on each                                                                                                                       |
| One list to search both?            | A read model on the server: one entity over both, its own `Search`; a row opens the record it is about (`onOpen`). Never two searches joined on the page: neither could be paged, sorted or counted |
| When is a smart button enough?      | When the other is somewhere to go, not part of the answer: «Payments (12)»                                                                                                                          |

**None is the owner of the others?** A sale, its invoice and its deliveries move by turns: a screen that
belongs to one of them hides the other two. `AggregatesScreen` over `useAggregates` is about all of them,
with the same blocks inside and one save ([several aggregates](aggregates.md)):

| The screen          | What it is about             | Its save                                                               |
| ------------------- | ---------------------------- | ---------------------------------------------------------------------- |
| `RecordScreen`      | One record; the others visit | The record's; each other saves in its block                            |
| `AggregatesScreen`  | Several, none the owner      | One for all, in order; what was refused is said, and only it is resent |
| `InteractionScreen` | One process of the backend   | The step's Command: the server says which one follows                  |

A section — `InvoiceSection`, with its `RecordScreen.Aggregate` inside — belongs to whoever owns the
aggregate, and is written once for the three.

**The other belongs to another bounded context?** The block is the same; who writes it into the
record is not. Its context adds it (`recordPoint(members).add`), and the record's never imports it
([extension](extension.md)). `RecordScreen.Aggregate` written in the record's own file is for two
aggregates of one context, or of one it already depends on.

**Where a button goes** says what it is. Four places, and never the same thing in two:

| Place                                                        | What goes there                                                                                                                              | Written as                                          |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| The dock — the bar, or the floating pill in the modern style | What is done to a record of the screen, whichever it is. ONE call to action; the daily ones in sight; the rare and the destructive in «More» | `RecordScreen.Actions`                              |
| Smart buttons                                                | Somewhere else to go, with its count: «Payments (12)»                                                                                        | `links`                                             |
| A block's heading                                            | What only touches that block's data: «Edit», «Add a contact»                                                                                 | `RecordScreen.BlockActions`                         |
| A card about others                                          | What starts from what the card says: «Register a payment» on the dues, «Reset the password» on the account's summary                         | `RecordScreen.Actions` inside `Summary` / `Related` |
| A row                                                        | What is done to that one                                                                                                                     | `CollectionList.RowActions`                         |

**«More» shows whose each action is**, and how that one stands: the opened record first, what undoes
last in its group. `RecordScreen.Actions grouping` picks how:

| `grouping`           | It reads                                               | When                                             |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| `sections` (default) | The record's name and state, its actions a step in     | Nearly always                                    |
| `columns`            | The same, side by side; one under the other on a phone | Two or three records with several actions each   |
| `note`               | «Reset the password (Account)», one flat list          | Two or three actions: a heading each is too much |
| `submenus`           | The record's name, a row that opens its actions        | Many actions of each: a click more, a short menu |

None of them fits: `grouping` takes a function, given the same sections and `run` (web-ui's `DockMenu`).

The test for a block's heading: is it a Command on a record — «Approve», «Reset the password»? Then it is
the dock's, even when the record is another one of the screen. A card is the exception, because
the record behind it is not on the screen: its buttons are drawn in it and only there.

**How much, now, is a metric.** A smart button says how many there ever were and leads to all of them; a
metric says how the record stands — «Owes Bs 75,00» — and leads to the ones it counts. They go in the rail,
under the links, never among the fields, where a figure reads as something to fill:
`RecordScreen.Metrics`, and `recordPoint(members).add({ Metrics })` for what another context knows.

**Embedding does not replace the smart button.** A paid due shows its payment on the page AND keeps
«Its payment», which opens it whole: the block answers the question, the link goes on from there.
Two records that are one thing to a person (a member and their account) are one page from either
side.

**Side by side, or one under the other.** `RecordScreen.Columns side={…}` puts beside the main thing
what it is read with — the proof a payment is judged by, a member's account —; on a narrow screen
it follows. The side is short: a long one leaves the main column empty.

**The form style is the screen's kind.** Rows that explain themselves (`settings`) are for
configuring once in a while; a record of the daily work is a sheet (`dense`). An application with
both sets one and writes `FormStyleProvider` around the other.

**Simple and advanced are not two screens.** The day's fields in sight and the rest folded to its
name, with what it holds said on the line (`RecordScreen.Disclosure`); each person finds open what
they left open. A screen-wide switch makes two screens to learn, and support never knows which
one the person on the phone is looking at.

**Five or six views in one record.** The blocks are written once; the form only places them, so
changing it is changing the screen's file and nothing else (story 107 draws the same record in
the five):

| Form                    | When                                                              | What is asked for, and when        | Against                                            |
| ----------------------- | ----------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------- |
| Side column (`Columns`) | One thing is worked on; two or three others are looked at with it | All of it: keep the side light     | A long side leaves the main column empty           |
| Summary cards on top    | The record is opened to know how everything is                    | The summaries                      | Not for typing: the form starts lower              |
| Folded (`Disclosure`)   | A few fields every day, the rest now and then. The default        | On opening; remembered             | Two folded sections are not compared               |
| Tabs (`Pages`)          | Views of equal weight, looked at one at a time                    | On opening the tab                 | What is behind a tab is forgotten: give it a count |
| Index (`sections`)      | Long, read or filled from top to bottom                           | On scrolling to it (`WhenVisible`) | Takes a column; under four sections it is noise    |

They combine — a side column and folded sections below is the usual one —, but never tabs inside
tabs, nor tabs inside a folded section. Beyond six, it is more than one screen: a smart button.

**How much of another record to show** — from least to most, and take the least that answers:

| Weight                                | It answers                                | Written as                  |
| ------------------------------------- | ----------------------------------------- | --------------------------- |
| A link, with a card on hover          | who it is                                 | a many2one: `RelatedRecord` |
| A smart button                        | how many there are, and takes you         | `links`                     |
| A summary card                        | how it stands: its state and 2 to 4 facts | `RecordScreen.Summary`      |
| A relation's card                     | how many, the latest, and what to do next | `RecordScreen.Related`      |
| A list inside                         | which ones                                | `RelatedList`               |
| The whole record, edited in its place | everything, without leaving               | `RecordScreen.Aggregate`    |

**Close things whole, many things summed up.** A member and their account are one page: each an
`Aggregate`, and `grouped` when its blocks have names of their own («Personal data», «Contact») —
the index then shows the name with its sections under it. Their dues and payments are a
`Related` each: how many, the latest, «See all» and its own buttons. A whole list in the form asks
to be searched and paged there, and pushes down what the record is about.

```tsx
<RecordScreen.Paper>
  <RecordScreen.Aggregate entity={memberEntity} title="Member" grouped>
    <PersonalData />
    <Contact />
  </RecordScreen.Aggregate>
  <RecordScreen.Aggregate entity={accountEntity} title="Account" id={(member) => member.id} />
  <FormGroup title="Dues and payments" columns={2}>
    <RecordScreen.Related entity={dueEntity} where={ofTheMember} />
    <RecordScreen.Related entity={paymentEntity} where={ofTheMember} />
  </FormGroup>
</RecordScreen.Paper>
```

**Ready forms, and your own in the same place.** Each piece comes with the usual forms; where it
takes one, it takes a component of the application's, which READS what the piece already read —
no second request, no props handed down —, and the heading, the state, the buttons and the errors
stay the framework's:

| Piece                  | Ready                                    | Your own                                                                         |
| ---------------------- | ---------------------------------------- | -------------------------------------------------------------------------------- |
| `Related`              | rows; `row` says how each one reads here | what is written in it, by `useRelatedRecords(dueEntity)`: `{ collection, open }` |
| `Summary`              | `facts`                                  | what is written in it, by `useScreenRecord(accountEntity)`: the card's record    |
| `Aggregate`            | its model's fields                       | the same: `useScreenRecord` gives the record of the block around it              |
| `Actions`              | `grouping`: four forms                   | `grouping={({ sections, run }) => …}`                                            |
| The index (`sections`) | every titled section                     | `useFormIndexEntry(title)`: the id for a block that draws itself                 |

A new form goes into the framework when a second application needs it; until then it is a component
there.

**The activity stays in sight** in every one of these forms: what happened and what was said is
half of what a record answers. When width is short, the fields go one per line before it goes.

A record with no page of its own opens whoever holds it: `Summary opens={(variant) =>
products.ref(variant.product_id)}`.

**What is typed in a block outlives what happens around it**: another tab, a narrower window, the
screen's record failing to be read again, or pointing at another one. It goes when it is saved or
discarded, and leaving the screen asks. A block's own `BlockActions` wait until then.

Another record always looks like one: a card with its state's colour on the edge, or a block
headed by its name and its state. Its fields are never mixed with the screen's.

**The context is what makes a block movable.** `Aggregate` gives its record to what is written in
it (§6: a root shares with its parts), and a block reads it with `useScreenRecord(entity)`. So the
same block goes in a tab, in the side column or in another record's screen, with no props to hand
down; the data stays in the framework's hooks and their cache, never in the context.

**What makes a screen hard, and what answers it:**

| The screen…                                    | Answer                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| is long                                        | The day's fields, then `Disclosure`s. More than some six: `FormStyle` «sections», with its index |
| is heavy: lists, charts, other records         | Inside a `Disclosure`: asked for when it is opened. Never everything on opening «just in case»   |
| has hundreds of related records                | A smart button to their list, already filtered; inside, only the few that decide                 |
| waits for somebody's decision                  | The `moment` says what is waited for, beside the call to action; what they judge by, unfolded    |
| is worked in a row (twenty payments to review) | The pager in the rail: the next one without going back to the list                               |
| is the same thing done to many                 | The list's selection actions, which say what failed and open it                                  |
| has an action hard to undo                     | Asks why, says what it would do first (`Preview`), and stays in «More»                           |
| is a step by step used once a month            | Its own screen with `Steps`, never fields of the record                                          |

- **N aggregates of one context**: that context's screen — one root (the main aggregate's) and a
  block for each other.
- **Another context's data on a record** (an order's customer credit, each line's stock): what
  the owning context adds to that record (`recordPoint(orders).add`, [extension](extension.md)); data
  per line is **one reading per page** by the lines' keys, as a name is
  (`useNameOf`). A figure that decides (is the credit enough?) is a backend query: the front never
  joins contexts to decide.
- **N bounded contexts on one view** (a portal's home, a dashboard): the face's host
  (ARCHITECTURE §9). A piece that reads one context is that context's contribution, exported by
  its face's door; the face only places and orders.

## 8. Server and client (Next.js)

- `app/**` imports only `entrypoints/<face>/`.
- A server page prefetches the same queries its screens run (`prefetchQueries`) and wraps them in
  `<HydrationBoundary state>`: the screens find them, no `initial` prop. A module only a server runs is `*.server.ts`; a context's server door,
  `<face>.server.ts`, re-exports only its `entrypoints/<face>/*.server.ts`, and no client door
  re-exports it.
- A molecule without ports renders on the server; an organism and a template are `"use client"`.

## 9. Permissions

One face port, `can(permission)`; each permission's name lives in the domain of the context that
owns it; a component asks a permission, never a role — and prefers the record's actions the
backend publishes over `can` and a state put together in the front.

A condition is written where the item is. An `<Action>` takes `when={() => can(X)}` or is
written under `{can(X) && <Action … />}`; a screen's links and actions given as data take
**holes**, as React's children do (`filled`):

```tsx
links={(c) => [
  can(ADMIN) && { icon: KeyRound, label: "Cuenta", onClick: () => api.open(cuentas.ref(c.id)) },
  can(PAYMENTS) && { icon: Receipt, label: "Pagos", list: pagos, where },
]}
```

never `...(can(X) ? [{ … }] : [])`. The same for `actions`, `rowActions` and
`selectionActions`.

## 10. Words

- **Technical words in English**: `services`, `entrypoints`, `dependencies`, `view`, `use_…`.
  The framework and the layers speak them; an application does not translate them.
- **Business words in the business's language**: `pagos`, `colegiados`, `mensualidad`. A bounded
  context, its entities and its Commands keep the name the business uses.
- One word per thing: never `ENTITIES` beside `ENTIDADES`, never `dependencies.ts` beside
  `dependencias.ts`.
- **A face's name is technical**, in English: `site`, `portal`, `admin`, `pos` — the folders and
  the doors (`site.ts`) say it the same in every application.

## 11. One word for one thing

What a prop is called and what it hands back is web-ui's to say
([its standards](https://github.com/Sincpro-SRL/sincpro_web_ui/blob/main/docs/API.md)): a screen
writes both packages in the same tag, and must not have to remember whose prop it is. What this
package adds to them:

- **What the backend can add is never listed; what the front knows is.** The ways out of a state
  (`presented(entity, { exits })`), the fields a screen leaves aside. A list of what the model already
  says is a copy that goes stale with nothing failing. A place that wants exactly some of them says
  `only`.
- **A value emptied is `null`, through the `onChange` that hears every other value.** `EntityPicker`
  says so with `clearable`, as web-ui's controls do; without it `null` cannot arrive, and the type says
  so. `none` is something else: an option of the application's, with a word of its own and `""` as its
  key, for a backend where «no tenant» is a value.
- **What a person arranged is kept as what they CHANGED** (`SavedView.layout`): what the screen gains
  later is there for them too.
- **A share that is read goes from 0 to 100** (`useUpload().percent`), as everywhere it is drawn. The
  0 to 1 of a transfer stays in the function that sends it (`sendFile`), under its own name
  (`fraction`).
- **What a hook answers is handed to web-ui whole** (`attachmentsOf`, `attachmentOfSending`): two
  pieces used together never need a translation written by the screen.

A break is worth it when the shape there is lets a mistake through in silence, or makes everybody
translate between two pieces used together. Everything else is added beside what there is.
`tests/apiStandards.test.ts` holds these names over the public entry.

## 12. Comments

A comment says **why** in plain English, short. The file's top block is the design record: what
the piece is for and what it replaced. A reader who does not know this repository's history must
understand it; when a sentence needs our own vocabulary to parse, rewrite it.
