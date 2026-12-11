# The workspace: where a record opens, and the application around it

`@sincpro/web-composer` decides where things open — a page, a modal, a preview, a side panel, a
window — and holds the workspace's context: what the person is on, what is selected, ⌘K and the
shortcuts. This package connects entities to it. `entityView(entity, { operations, name })` makes
an entity a composer view (its list without an id, its record with one, its search in ⌘K);
`openIn` and `RelatedRecord` open a related record where it belongs; `<SincproApp>` mounts the
operations, the models, the language, the cache, the toasts and the workspace in one place.

## The problem: a modal over a modal over a modal

From an invoice, a person opens its customer; from the customer, an open order; from the order,
its product. Each screen chose its own way to open the next: a modal over a modal over a modal,
a page that loses the invoice, a link that ignores the phone. A reload forgets where they were,
because what was open lived in component state. The breadcrumb says «Record» instead of the
customer's name.

## The engineering concept

- **Addressable views**: every record has a reference (`domain:kind/id`) that a URL, a breadcrumb
  and another bounded context can hold, as a REST resource is identified by its URI
  ([RFC 3986](https://www.rfc-editor.org/rfc/rfc3986)).
- **Workspace / window manager**: one component owns where views open and how they stack, as an
  IDE or an email client does; screens ask, they do not place.
- **Mediator** ([GoF](https://refactoring.guru/design-patterns/mediator)): views never import each
  other; they talk through the workspace by reference.

## How the industry solves it, and the alternatives

| Approach                        | How                                                     | Trade-off                                                   |
| ------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| Router pages only               | Every record is a route                                 | Addressable; no side-by-side work, the context is lost      |
| Modals per screen               | Each screen opens what it needs in a dialog             | Quick; stacks without rule, nothing survives a reload       |
| Odoo's action stack             | Server-side actions and a breadcrumb                    | Consistent; the server decides the client's layout          |
| Sincpro `entityView` + composer | References, opened where composer says, by a fixed rule | Many records on one screen; a reload restores the workspace |

## How Sincpro does it, and why

- **A reference names any record.** Two bounded contexts talk by reference, never by import;
  whatever must survive a reload travels in it (`params`).
- **A related record opens in a modal** the size of a record, and «Open in…» offers preview, side
  and page. **From inside a modal**, beside or as a preview — never a modal over a modal. On a
  phone, neither a side panel nor a window. `openIn` and `targetsFor` decide it from what composer
  says about the view, so no screen writes the rule.
- **Each kind of state has its owner.** The provider holds who answers, the language and the
  models; `processContext` what the backend sees; composer what an opening carries, what a modal
  covers and what is selected; the hooks a screen's list and record.
- **Declared, both screens exist.** `entityView(invoices, { operations, name })` already draws
  `EntityList` and `EntityRecord` from the model; `list` and `record` replace either.

```mermaid
sequenceDiagram
  actor person as Person
  participant value as RelationValue<br/>(web-ui)
  participant related as RelatedRecord / openIn
  participant composer as Composer
  participant view as Customer view<br/>(entityView)
  participant server as Server

  person->>value: presses «Globex Bolivia»
  value->>related: onOpenIn("modal")
  related->>related: targetsFor(api): inside a modal? then beside, never a modal
  related->>composer: api.open(sales:customer/C-004, { to: "modal", size: 760×560 })
  composer->>view: mounts the registered view over the invoice
  view->>server: useRecord → the record (and its model, once)
  server-->>view: record + meta
  view->>composer: api.setTitle("Globex Bolivia")
```

## Executable example

From an invoice's page a customer opens in a modal the size of a record; from inside a modal, the
modal is never offered:

```tsx runnable
import assert from "node:assert/strict";

import { entity, operation } from "@sincpro/client-framework";
import { createTestApi } from "@sincpro/web-composer";
import { openIn, RECORD_SIZE, targetsFor } from "@sincpro/web-framework";

const listOf = (model: string) =>
  operation({
    identity: `sales.list_${model.toLowerCase()}`,
    role: "search",
    query: true,
    entities: [model],
    targets: {},
  });
const invoices = entity("sales:invoice", { model: "Invoice", search: listOf("Invoice") });
const customers = entity("sales:customer", { model: "Customer", search: listOf("Customer") });

const fromInvoice = createTestApi(invoices.ref("F-4"));
openIn(fromInvoice.api, customers.ref("C-4"));
assert.deepEqual(fromInvoice.callsTo("open")[0]?.args, [
  customers.ref("C-4"),
  { to: "modal", size: RECORD_SIZE },
]);

assert.deepEqual(targetsFor({ over: null }), ["modal", "peek", "side", "page", "window"]);
assert.deepEqual(targetsFor({ over: invoices.ref("F-4") }), [
  "side",
  "peek",
  "page",
  "window",
]);
```

## Reference

### Each entity as a view

Each entity becomes a composer view: its list without an id, its record with
one, its search in ⌘K. Declared and nothing more, it already has both screens, drawn from its
model: `EntityList` (literal search on Enter, pages, «New») and `EntityRecord` (its name, type and
state on top; its fields in the model's order, a many2one as a picker of its entity; each
one2many in a tab; «save / discard», the conflict, the restored draft, who made it, its history;
«3 / 64» and the arrows to its neighbours when it was opened from a list).

```ts
const views = [
  entityView(invoices, { operations, name: "Invoices" }), // both screens, from the model
];
```

```ts
const views = [
  entityView(invoices, {
    operations,
    name: "Invoices",
    list: InvoiceList,
    record: InvoiceView,
  }),
  entityView(customers, {
    operations,
    name: "Customers",
    list: CustomerList,
    record: CustomerView,
  }),
];
```

### The application in one place: `SincproApp`

Operations, models, language (web-ui's, composer's and the framework's
words), cache, toasts and the workspace, in one place. `transport` is only where a file goes
(`uploadTo`), when the app takes files:

```tsx
<SincproApp
  operations={operations}
  transport={transport}
  views={views}
  entities={[invoices, customers]} // a relation of a model resolves to one of these, alone
  start={invoices.ref()}
  language="es"
/>
```

An application with its own shell mounts the same pieces itself: `FrameworkProvider`, composer's
`Composer` with `webUiSkin`, and the three copy tables.

### Where state lives

There is no store of ours to learn: each kind of state already has its owner.

| State                                        | Lives in                                                   | Read with                            |
| -------------------------------------------- | ---------------------------------------------------------- | ------------------------------------ |
| Who answers, language, known models          | `FrameworkProvider` (this package)                         | the hooks, through context           |
| What the backend sees on every request       | `processContext` (client-framework), as `sincpro-context`  | the backend's `use_context()`        |
| What an opening carries (company, a default) | composer: the reference's `params`                         | `api.self.params`, `api.setParams`   |
| The record a modal covers                    | composer: `api.over`                                       | `api.over`                           |
| What a chooser was asked                     | composer: `pick(…, { question })`                          | `api.choosing`                       |
| What the user is on, what is selected        | composer: `api.context`                                    | `useWorkspaceContext(api)`           |
| A screen's list, record, groups              | the hooks                                                  | `useListing`, `useRecord`, …         |
| What anyone wrote                            | `processChanges` (client-framework): every write announced | `useWrites`, the hooks by themselves |

## What it does not do

- It does not route: URLs and history are composer's and the application's.
- It does not draw a record itself: web-ui draws, composer places, this package connects them.
