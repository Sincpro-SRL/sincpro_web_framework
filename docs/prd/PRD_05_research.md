# PRD_05 · Research: how others let an application declare actions and extend a screen

Done on 2026-12-06 over the current source code and official documentation, and over what quipu
(customer_cauor) writes on web-framework 5.0. The decisions are in
[`PRD_05_design.md`](PRD_05_design.md).

## The conclusion, before the detail

1. **Reading `children` as data is the fragile option.** It gives data a layout can read and is
   right on a server, but a wrapper hides what it carries — MUI's `GridActionsCell` refuses any
   child that is not its own item; React's own docs call `Children` «uncommon and can lead to
   fragile code» and say «there is no way to get the rendered output of an inner component». It is
   what web-ui's slots and our parts do, and why «never wrap a slot» is a rule here.
2. **Compound components with a context wrap freely and render on a server** (Radix, shadcn,
   react-admin's per-row `RecordContext`), but the parent never gets data: «two in sight, the rest
   in ⋯» cannot be computed from them.
3. **A registry the components write into wraps freely and gives data**, at the cost of the
   server render (WordPress `SlotFill`, Radix's collection): nothing registers before mount, and
   order is mount order unless it is read from the document (Radix: `querySelectorAll` over a
   data attribute).
4. **React Aria's collection builder is the only one that does all three** — wrappable
   components with hooks, an immutable data `Collection`, correct SSR — by rendering the children
   twice, once into a fake document (a `<template>` on the server), and patching
   `HTMLTemplateElement` for hydration. Its own pitfall: a context a wrapper provides does not
   reach the item rendered for real.
5. **For contributions a framework does not own, keep a declarative layer underneath** that the
   components compile down to (React Aria's nodes, Odoo's registries with `sequence`). Odoo's own
   reason for `patch()` and XPath — «a pragmatic decision» because React state is hidden — is what
   ARCHITECTURE §14 already rejects.

## 1. What quipu writes today (web-framework 5.0.1)

| Measured in `frontend/src`                                 | Count | What it costs                                                            |
| ---------------------------------------------------------- | ----- | ------------------------------------------------------------------------ |
| `EntityList commands=`                                     | 0     | The built-in row path serves only entity Commands; actions are use cases |
| Hooks returning `{ action, dialog }` (`useServiceAction`…) | 17    | Hoisted to the screen's top; every one called, shown or not              |
| `{x.dialog}` drawn by hand                                 | 12    | Forget one and the action opens nothing                                  |
| Conditional array spreads `...(c ? [a] : [])`              | 10    | A condition written as data                                              |
| `{...(x === undefined ? {} : { x })}`                      | 19    | `EntityListProps` lacked `\| undefined`, `RecordScreenProps` had it      |
| `cells` memoised with `useMemo`                            | 5     | A trap the framework asked for                                           |
| Row actions whose refusal is drawn                         | 0 / 4 | A failed receipt download says nothing                                   |

- `useAccionesDeSituacion` (colegiados): six `useServiceAction` hooks, a four-branch ternary to
  pick which to show, and a fragment of six dialogs the screen must place.
- «Mis compras»: «Pagar» on a row cannot open a window, so it sets state that opens a block above
  the list; «Recibo PDF» disables on `recibo.busy` — every row's receipt goes off at once.
- `ListaDelPortal` hands `rowActions` to its own face by hand: `ListSet` carries no actions.
- Figures (`ResumenDeInscripciones`, `ResumenDeLista`) are drawn outside the list, read apart: a
  search changes the rows and never the figures, and pressing one does nothing — while web-ui has
  `List.Metrics` and a `Metric` with `onClick`/`active` made for «the metrics that also narrow».

## 2. The libraries

| Library                     | How actions/extensions are written                                                        | Collected how                                                        | Wrappable | Data for layout | SSR                         |
| --------------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------- | --------------- | --------------------------- |
| React Aria Components       | `<Menu><MyItem/></Menu>`, `createLeafComponent`                                           | children rendered into a hidden fake document; nodes registered      | yes       | yes             | yes (`<template>`, patches) |
| react-admin 5 (`DataTable`) | `<DataTable.Col><EditButton/></DataTable.Col>`; `useRecordContext()`                      | the same children rendered once per context (header, data, selector) | yes       | partly          | yes                         |
| MUI X DataGrid 8.19         | `renderCell: (p) => <GridActionsCell><GridActionsCellItem showInMenu/></GridActionsCell>` | `Children.forEach`, type identity, `cloneElement`                    | no        | yes             | yes                         |
| WordPress SlotFill          | `<Fill name>` anywhere, `<Slot name>` in the screen                                       | `useLayoutEffect` registry, portals                                  | yes       | yes             | no                          |
| Radix / shadcn              | compound components, context; `asChild` merges props                                      | items register refs; order by DOM query                              | yes       | no (for layout) | yes                         |
| TanStack Table              | a display column's `cell` function                                                        | column definitions                                                   | n/a       | n/a             | yes                         |
| Odoo 17–19                  | `<button>` in the arch; `xpath` inheritance; `registry.category(...)`; `patch()`          | XML data; registries with `sequence`                                 | n/a       | yes             | n/a                         |

Sources: react-aria.adobe.com/collections and `packages/react-aria/src/collections/CollectionBuilder.tsx`;
marmelab.com/react-admin/DataTable.html, `useRecordContext.html`; mui.com/x/react-data-grid/column-definition
and `GridActionsCell.tsx`; developer.wordpress.org/block-editor/reference-guides/components/slot-fill;
radix-ui.com/primitives/docs/utilities/slot and `collection-legacy.tsx`; tanstack.com/table/latest/docs/guide/column-defs;
odoo.com/documentation/18.0 (view architectures, registries, patching) and owl's `why_owl.md`;
react.dev/reference/react/Children.

## 3. What this framework already had

- **The good pattern, in one place.** `Dashboard.Count` / `Dashboard.Chart` are real components
  that read their root by context (`useBoardPeriod`) and run their own reading — wrappable, with
  hooks. `EntityList` and `RecordScreen` used marks instead, because web-ui reads their slots as
  data; nothing forced the _actions_ to be marks too.
- **The gesture is right.** `ActionButton`'s semantics — run on the press, a dry run shown as the
  confirmation for what destroys, the fields of `ask`, a refusal where it happened — is the part
  worth keeping; what was missing is a place to write it that is not a hook at the screen's top.
- **Five runners for one thing**: `useRowCommands`, `useActionGesture` + `useServiceBehind`,
  `useOperationCommand`, `useBatchCommand`, `useRunning`.
