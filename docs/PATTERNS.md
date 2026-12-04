# Patterns

How a piece of this framework — and a screen of an application built on it — is shaped. Each
pattern is the answer to one question; a piece that answers it another way needs a reason written
in `ROADMAP.md`. `MANIFESTO.md` says what we believe; `ARCHITECTURE.md` how an application is laid
out; this page is how the code in it is written so that it reads easily and extends without
patches.

## 1. A screen piece is a root and its parts

**Question: how do I take the framework's default and change one thing?**

A screen piece (`RecordScreen`, `EntityList`) is a **compound component**: a root that
reads and holds the state, and parts that each draw one region from it.

```tsx
// The default: the whole screen, from the model.
<RecordScreen entity={invoices} {...props} />

// One piece replaced, the rest kept.
<RecordScreen entity={invoices} {...props}>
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

| Rule                                                    | Why                                                                         |
| ------------------------------------------------------- | --------------------------------------------------------------------------- |
| No children: the whole default                          | Zero code first: the screen exists before anyone writes it                  |
| A part that is not written is not there                 | The tree says what is on screen; no `showX={false}` props                   |
| A part written empty draws its default content          | Replacing one region never means rewriting its neighbours                   |
| The root draws its children only once the data is ready | No `status === "loading"` guards in every screen                            |
| A block of the application reads the root by a hook     | `useScreenRecord(invoices)` — never props threaded through three components |
| Anything that is not a part passes as it was written    | web-ui's own slots and the application's components go anywhere in the tree |

**How parts reach web-ui.** web-ui's archetypes (`Record`, `List`) read their slots as data, by a
mark on the element, so a slot wrapped in a component of ours is never found. A part that becomes
a web-ui slot is therefore a **mark with a `resolve` function**: the root replaces it by the slot,
filled from its state, before handing the tree to web-ui (`web/parts.tsx`: `part`, `resolveParts`). A part
drawn inside a region (`Fields`, `Sections`) is an ordinary component that reads the root's
context. Never wrap a web-ui slot in a component.

**Where each part goes.** A part sits where web-ui reads its slot; one written outside its root,
or hidden inside a component of the application, throws («… is drawn by its root»). Where it is
DRAWN is web-ui's: `Notices` and `Advice` are the record's notices (`Record.Notice`), written at
the top or in the paper — the blocking one stays in view between the rail and the paper, the rest
gather in the rail's indicator; none goes among the fields.

| Root           | At its top                                       | Inside                                                                                                               |
| -------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| `RecordScreen` | `Rail`, `Notices`, `Advice`, `Paper`, `Activity` | `Rail`: `Crumbs`, `Pager`, `Smart`, `Actions` · `Paper`: `Notices`, `Fields`, `Sections`, `Advice`, `Pages`, `Audit` |
| `EntityList`   | `Bar`, the faces, `Faces`, `Notices`             | `Bar`: `Crumbs`, `Identity`, `Search`, `Actions`, `Pager`                                                            |

**Not** a component with thirty props. A prop is right for a value (`entity`, `fields`,
`actions`); a region is a part. What a root knows before it draws lives in its controller hook
(`useEntityList`, `useRecordScreen`), never mixed with its tree.

**What a root says of its record is a value, computed from the record.** A record screen's
heading, pill and links are props of the root — `title`, `subtitle`, `tag`, `creating`, `moment`,
`links`, `actions` —, never a slot the application writes by hand. What hangs off a record is
declared (`{ icon, label, list, where, title }`): the root counts the links together and opens
them — a hook per link asked before the record was read. An action that needs a dialog is the
screen's hook returning `{ action, dialog }`. A block of the application lays itself out with
`useScreenColumns()`, never by asking the workspace where it opened; who is who comes from the
application's port (`people`), never renamed in a screen. A list says «new» in the business's
words (`create="Nueva noticia"`).

## 2. Three levels, each usable without the one above

| Level        | Record                                 | List                                | Write it when                              |
| ------------ | -------------------------------------- | ----------------------------------- | ------------------------------------------ |
| Declarative  | `<RecordScreen entity={…} />`          | `<EntityList listing />`            | The model already says it                  |
| Parts        | `RecordScreen.*` + `useScreenRecord`   | `EntityList.*` + `useScreenListing` | One region is the application's            |
| Hooks        | `useRecordScreen`, `useRecord`         | `useListing`                        | The whole tree is the application's        |
| Loose pieces | `RecordField`, criteria, the transport | columns, search model               | Something no screen of the framework draws |

A level never depends on the one above it: a hook never needs a component, and a part never
needs the declarative root's props it does not read.

## 3. A hook earns its name

**Question: when is something a hook?**

A hook exists when it does one of these, and its name says which:

| It…                                                 | Named                    | Example                                        |
| --------------------------------------------------- | ------------------------ | ---------------------------------------------- |
| reads something from the server, with status        | `use<Thing>` → a reading | `useRecord`, `useListing`, `useServiceReading` |
| runs an action on a gesture                         | `use<Verb>` → an action  | `useService`, `useCommand`                     |
| follows a store or a stream                         | `use<Thing>`             | `useContextValues`, `useWrites`                |
| binds the process (locale, zone) to a pure function | `use<Thing>Of`           | `useTextOf`, `useSummaryOf`                    |
| reads the root around it                            | `useScreen<Thing>`       | `useScreenRecord`                              |

A hook that only renames another hook, or passes its arguments through, is not written: call the
one below. The pure function a binding hook wraps is exported from `core/` too, so a server or a
test uses it without React.

A reading answers a union by `status` (`loading | ready | failed`); a screen narrows it once, at
the root, never in every block.

**A controller is one hook per concern.** When what a piece knows before it draws grows past one
screenful, it is composed of hooks that each answer one question, in a folder beside it:
`useEntityList` is `useListChoosing`, `useListOpening`, `useListFaces`, `useListGrouping`,
`useListPaging` and `useListRowActions` (`web/list/entityList/`). Each takes what it reads as
named arguments and returns named values; the controller only puts them in order.

**Never pass a hook as data** (`{ useLinks: () => … }` in an options object): a hook is called by
a component. A factory that needs one is a component with parts.

## 4. A screen is a view and its state

**Question: where does a screen's code go?**

```
pagos/entrypoints/portal/mis_pagos/
  mis_pagos.view.tsx    draws — no state of its own, no request (≈ 60–120 lines)
  use_mis_pagos.ts      the screen's state and actions: runs Commands of its bounded context
```

The view reads the hook and lays out; the hook decides. Most screens need no hook of their own:
a `RecordScreen` or an `EntityList` already holds the state. A wizard is a folder: `index` (the
steps), its state, and one file per step.

## 5. Where a component goes

Ask in order; the first yes decides.

1. It knows nothing of the business → **web-ui**. Never in an application.
2. It draws a concept two or more bounded contexts share (money, a person, an address) →
   `domains/common/components/`.
3. It draws an entity of one bounded context and two or more screens use it →
   `domains/<context>/components/<aggregate>/`.
4. One screen uses it → **beside that screen**. It moves at its second use.
5. It is the frame of one face (header, menu, session) → `entrypoints/<face>/`.

Atomic design (atoms, molecules, organisms) is web-ui's business, and web-ui already has it as
`foundations → primitives → components → views`. An application groups by bounded context and
aggregate, never by size: the same row ended up as a molecule in one place and an organism in
another (sincpro_mobile_distribution).

`common` holds the shared language, the components that draw it and the cross-cutting
infrastructure. Never services, never a factory of screens, never «utils».

## 6. Words

- **Technical words in English**: `services`, `entrypoints`, `dependencies`, `view`, `use_…`.
  The framework and the layers speak them; an application does not translate them.
- **Business words in the business's language**: `pagos`, `colegiados`, `mensualidad`. A bounded
  context, its entities and its Commands keep the name the business uses.
- One word per thing: never `ENTITIES` beside `ENTIDADES`, never `dependencies.ts` beside
  `dependencias.ts`.

## 7. Comments

A comment says **why** in plain English, short. The file's top block is the design record: what
the piece is for and what it replaced. A reader who does not know this repository's history must
understand it; when a sentence needs our own vocabulary to parse, rewrite it.
