# PRD_05 · Design: an action is a component; a list is extended without rewriting it

Status: implemented in #126 (web-framework, additive). Research: [`PRD_05_research.md`](PRD_05_research.md).

## 1. The problem, in one paragraph

A screen met five shapes of «something that is done» — `commands`, `rowActions`, `actions`,
`selectionActions`, `RecordScreen actions` — and three ways to compose: web-ui slots (marks read
as data), the framework's parts (marks resolved against the root's state) and arrays of objects or
functions returning arrays. An action with state could not live in an array, so it became a hook
at the screen's top returning `{ action, dialog }` that the screen had to remember to draw — and
only `RecordScreen` drew it for you. A row could not open a window, its refusal was never shown,
its busy was the whole list's. To add one thing to a list the whole tree had to be rewritten.

## 2. The rule

| What                                   | Written as         | Why                                    |
| -------------------------------------- | ------------------ | -------------------------------------- |
| A value (`title`, `columns`, `create`) | a prop             | it is read, not drawn                  |
| A region (`Bar`, `Table`, `Rail`)      | a part (a mark)    | web-ui reads its slots as data         |
| What acts or draws with state          | a component        | wrapped, with hooks, under a condition |
| A pure transform (`pivotOf`, `textOf`) | a `core/` function | tested in Node                         |

Functional style stays where it shines — pure transforms in `core/` — and leaves the UI boundary,
where functions returning arrays of objects were the hardest code to read.

## 3. `<Action>`

```tsx
<Action
  id="pagar"                      // unique in its scope
  label="Pagar…"                  // or (subject) => string
  icon={QrCode} primary danger tucked shortcut hint
  when={(pedido) => …}            // or a criteria Expression, read with the model
  disabled={(pedido) => …}        // or a boolean
  run={(pedido, asked) => tienda.execute(new CommandPagar(pedido.id))}
  command="confirmar" body={…} destructive   // instead of run: the scope entity's Command
  rehearse={(pedido, asked) => …}  // a dry run shown first
  ask={["motivo"]} dialog={{ subtitle }}
  onDone={(answer, pedido) => …}
>
  <PagarOrden />                   // optional: a window of its own (useActionSubject, useActionWindow)
</Action>
```

Its subject is its scope: `EntityList.RowActions` → the row, `.SelectionActions` → the
`ListSelection`, `.Actions` → nothing, `RecordScreen.Actions` → the record once stored.

### How it works

1. The root (`useActionScope`, one per scope) renders the scope's children in a hidden host under
   a context holding a registry.
2. Each `<Action>` registers its latest props in a layout effect, and leaves a hidden mark.
3. The root reads the registry in document order (`compareDocumentPosition` over the marks) and
   offers each action on a subject — `when`, `disabled`, `label` evaluated then — as web-ui's
   data: `RowAction` for a row, `DockAction` for a dock.
4. An action re-announces itself only when what it draws changed — label, look, or its
   `when`/`disabled` over the subjects on screen — so a context change around it never loops;
   its functions are read through a ref when they run.
5. One runner: busy, refusal and dry run per `action × subject` key; a Command keeps its
   idempotency key until answered; one window open at a time (`AskDialog`, `ConsequenceDialog`,
   or the action's children under a window context).

### Decided against

| Option                                    | Why not                                                                                                                          |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `<Action>` as a part (read from children) | loses wrapping and hooks — the point                                                                                             |
| A component per row (react-admin)         | N rows × M hooks, and web-ui still needs data to lay out «two + ⋯»                                                               |
| React Aria's double render                | correct SSR at the cost of rendering twice and patching `HTMLTemplateElement`; the data props cover what a server page must show |
| A global registry by string, `patch()`    | ARCHITECTURE §14                                                                                                                 |
| A `requires` permission prop              | permissions are business and the server's; `when={() => can(X)}` or `{can(X) && <Action/>}`                                      |

## 4. A list extended, not rewritten

- **Contributions add.** A root whose top-level children are all contributions draws its default
  tree with them; any region written means the tree written.
- **`EntityList.Metrics` / `EntityList.Metric`** — web-ui's `List.Metrics` slot with figures counted
  by the server over `listing.searched` AND `where`; pressed, `listing.pin(where)` ANDs it under
  the search. `pin`, `pinned`, `searched` are new and optional on `Listing`.
- **`EntityList.Column name cell={Component}`**, and `cells` kept stable by the framework.
- **`set.actionsOf(row)`** for a face of the screen's.
- **`EntityList actions` takes `DockedAction`s**, and `EntityListProps` take `| undefined`.

## 5. Before and after (quipu)

```tsx
// Before: six hooks, a ternary, six dialogs to place
const situacion = useAccionesDeSituacion(colegiado.record, colegiado.reload);
<Record.Dock actions={situacion.acciones} />;
{
  situacion.ventanas;
}

// After
function AccionesDeSituacion() {
  return (
    <>
      <Action<Colegiado>
        id="reincorporar"
        label="Reincorporar"
        icon={UserCheck}
        primary
        when={(c) => FUERA_DEL_REGISTRO.includes(c.situacion)}
        run={(c) => cambiar(c, "ACTIVO")}
      />
      <Action<Colegiado>
        id="observar"
        label="Observar…"
        icon={ShieldAlert}
        when={(c) => c.situacion === "ACTIVO" || c.situacion === "PASIVO"}
        ask={[
          {
            name: "motivo",
            label: "Qué tiene que regularizar",
            widget: "textarea",
            required: true,
          },
        ]}
        run={(c, { motivo }) => cambiar(c, "OBSERVADO", String(motivo))}
      />
      {/* … */}
    </>
  );
}
<RecordScreen entity={colegiados} {...props}>
  <RecordScreen.Actions>
    <AccionesDeSituacion />
  </RecordScreen.Actions>
</RecordScreen>;
```

```tsx
// Before: rowActions={(i) => i.recibo ? [{ …, disabled: recibo.busy, onSelect: async () => … }] : []}
// After
<EntityList.RowActions>
  <Action<Inscripcion>
    id="recibo"
    label="Recibo PDF"
    icon={FileDown}
    when={(i) => i.recibo !== null}
    run={(i) => cursos.execute(new CommandReciboInscripcion(i.id))}
    onDone={(archivo) => guardarDescarga(archivo as Download)}
  />
</EntityList.RowActions>
```

## 6. Left for later

- web-ui's rows face draws no row actions (its `RowActions` is a table cell) — a web-ui piece.
- An `<Action>` on a server-rendered page appears after hydration.
- The four older runners (`useRowCommands`, `useServiceBehind`, `useOperationCommand`,
  `useBatchCommand`) stay as they are, public; folding them into `useActionScope` is internal work
  for a later minor.
