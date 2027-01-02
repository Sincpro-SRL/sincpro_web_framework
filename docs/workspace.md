# The workspace: where a record opens, and the application around it

`@sincpro/web-composer` decides where things open — a page, a modal, a preview, a side panel, a
window — and holds the workspace's context: what the person is on, what is selected, ⌘K and the
shortcuts. This package connects entities to it. `entityView(entity, { operations, name })` makes
an entity a composer view (its list without an id, its record with one, its search in ⌘K);
`openIn` and `RelatedRecord` open a related record where it belongs; `<UserWorkspace>` mounts the
operations, the models, the language, the cache, the toasts and the workspace in one place.

## The problem: a modal over a modal over a modal

From an invoice, a person opens its customer; from the customer, an open order; from the order,
its product. Each screen chose its own way to open the next: a modal over a modal over a modal,
a page that loses the invoice, a link that ignores the phone. A reload forgets where they were,
because what was open lived in component state. The breadcrumb says «Record» instead of the
customer's name.

Choosing has the same problem. An order's customer is chosen from «active customers», with its
own columns (name, tax id, city), its filters and, sometimes, a screen of its own. «Search
more…» opened a generic list of every customer instead: the person saw the wrong columns, and
each screen that wanted the right ones wired its own chooser by hand.

## The engineering concept

- **Addressable views**: every record has a reference (`domain:kind/id`) that a URL, a breadcrumb
  and another bounded context can hold, as a REST resource is identified by its URI
  ([RFC 3986](https://www.rfc-editor.org/rfc/rfc3986)).
- **Workspace / window manager**: one component owns where views open and how they stack, as an
  IDE or an email client does; screens ask, they do not place.
- **Mediator** ([GoF](https://refactoring.guru/design-patterns/mediator)): views never import each
  other; they talk through the workspace by reference.
- **The chooser is a view of what is chosen from**: «Search more…» is the list the field chooses
  from, opened to answer — Odoo's «Search More»
  over a field's `domain` and its model's list view.

## How the industry solves it, and the alternatives

| Approach                        | How                                                     | Trade-off                                                   |
| ------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| Router pages only               | Every record is a route                                 | Addressable; no side-by-side work, the context is lost      |
| Modals per screen               | Each screen opens what it needs in a dialog             | Quick; stacks without rule, nothing survives a reload       |
| Odoo's action stack             | Server-side actions and a breadcrumb                    | Consistent; the server decides the client's layout          |
| Sincpro `entityView` + composer | References, opened where composer says, by a fixed rule | Many records on one screen; a reload restores the workspace |

To choose one record from many:

| Approach                       | How                                                       | Trade-off                                                 |
| ------------------------------ | --------------------------------------------------------- | --------------------------------------------------------- |
| A generic chooser per field    | A dialog with the model's list, filtered by the field     | Works everywhere; the same columns for every field        |
| Odoo «Search More»             | The model's list view, under the field's `domain`         | One view per model; a field cannot choose in another view |
| Django `autocomplete_fields`   | A select searched by the admin's `search_fields`          | Literal search; no list to browse, no columns             |
| Sincpro: the named list's view | The view of the list the picker chooses from (`listView`) | Each list chooses with its own columns, filters or screen |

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
- **Declared, both screens exist.** `entityView(invoiceEntity, { operations, name })` already draws
  `EntityList` and `EntityRecord` from the model; `list` and `record` replace either.
- **A picker chooses in the view of what it chooses from.** Over an entity, «Search more…» is
  the entity's list; over a named list (`defineList`) that the workspace holds as a view
  (`listView`), it is THAT view — its title, columns, filters, facets and faces, or the screen
  the application wrote for it —, searched on what was typed and under the picker's cut. Why:
  - **One declaration serves every place.** The same list is a page, an entry in ⌘K (or not,
    `goto: false`) and the chooser of every picker over it; its columns change once.
  - **The cut only narrows.** The list's scope, the picker's `criteria` and what it excludes
    travel in the reference and AND under the list; a chooser never offers more than the picker.
  - **Every level can be taken over** (below): the list's own screen, one picker's
    `onBrowseAll`, or a `RecordOpening` written by hand that receives the list.
  - **Nothing breaks.** Without the list's view, the entity's list chooses as before; a chooser
    written before receives one more argument and may ignore it.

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

import { defineEntity } from "@sincpro/client-framework";
import { createTestApi } from "@sincpro/web-composer";
import { openIn, RECORD_SIZE, targetsFor } from "@sincpro/web-framework";

const invoiceEntity = defineEntity({ name: "Invoice", boundedContext: "sales" });
const customerEntity = defineEntity({ name: "Customer", boundedContext: "sales" });

const fromInvoice = createTestApi(invoiceEntity.ref("F-4"));
openIn(fromInvoice.api, customerEntity.ref("C-4"));
assert.deepEqual(fromInvoice.callsTo("open")[0]?.args, [
  customerEntity.ref("C-4"),
  { to: "modal", size: RECORD_SIZE },
]);

assert.deepEqual(targetsFor({ over: null }), ["modal", "peek", "side", "page", "window"]);
assert.deepEqual(targetsFor({ over: invoiceEntity.ref("F-4") }), [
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
  entityView(invoiceEntity, { name: "Invoices" }), // both screens, from the model
];
```

```ts
const views = [
  entityView(invoiceEntity, {
    name: "Invoices",
    list: InvoiceList,
    record: InvoiceView,
  }),
  entityView(customerEntity, {
    name: "Customers",
    list: CustomerList,
    record: CustomerView,
  }),
];
```

Who answers is the workspace's: the bounded contexts of its modules. A view mounted with no
`UserWorkspace` says its own (`operations`). One record may be looked at in several ways, brought by any
module: [`defineView`](extension.md#a-view-of-anothers-record).

**⌘K acts on what is on screen.** Over a record it offers what the record's dock offers — the screen's
actions, what modules publish ([`defineAction`](extension.md#an-action-written-once)), «Delete» — and runs it
there, with the same window and the same refusal. While something is typed it offers none, as the dock.
What a view adds by itself goes in `entityView`'s `actions`. Story 139.

<a id="choose-in-a-named-list"></a>

### Choosing in a named list

A picker over a named list (`<EntityPicker entity={activeCustomers}>`, `EntityTags`) chooses,
with «Buscar más…», in **that list's view** when the workspace holds one (`listView`): its title,
columns, filters, facets and views — or the screen the application wrote for it —, searched on
what was typed and under the picker's cut. Registered with `goto: false`, it chooses without
being offered in ⌘K. Without that view, it chooses in the entity's list, under the same cut.

```ts
const activeCustomers = defineList(customerEntity, {
  id: "active",
  title: "Active customers",
  criteria: ["active", "=", true],
  columns: ["name", "tax_id", "city"],
});

const views = [
  entityView(customerEntity, { operations, name: "Customers" }),
  listView(activeCustomers, { goto: false }), // its columns choose
  // listView(activeCustomers, { goto: false, list: ChooseACustomer }) — a screen of its own
];
```

Every level can be taken over:

| Level       | What the application writes                                                                                                                                                                                                                          |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Declarative | `defineList` + `listView(list)` — or `listView(list, { list: OwnScreen })`                                                                                                                                                                           |
| One picker  | `onBrowseAll={chooserIn(api, activeCustomers, set)}`, or any function                                                                                                                                                                                |
| By hand     | its own `RecordOpeningProvider`: `choose(of, answer, q, scope, archived)` receives what the picker chooses from — a named list, with the entity it is of — and decides what opens; `listChooserRef(list, q, scope, archived)` is the reference to it |

Which lists have a view is what the workspace around knows: `UserWorkspace`'s, or the
`WorkspaceViewsProvider` of [a shell of your own](#a-shell-of-your-own).

<a id="create-from-a-field"></a>

### Creating who is not there

An invoice is being loaded and its customer is not in the system. The field says so and offers to
create it without leaving the invoice, as Odoo's `name_create` does. Story 133.

| The field offers        | What it does                                                          | When                                                                     |
| ----------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| «Create «Globex Sucre»» | stores it from its name and chooses it                                | the name is enough, and the server has answered that nobody is called so |
| «Create and edit…»      | opens its form with the name written, and chooses it once it is saved | inside a workspace that holds a view of it                               |

Both follow the rule of the «New» of the entity's list: somebody creates one (`record.create`), or the
framework's `Edit` does. Whether a name is enough is read off the hints a form reads: with a required
field that has no default, only the form is offered. A rule only the server knows is its refusal:
the person reads why, and the form opens to put it right. An answer that never came is not a
refusal: it may be stored, so no form opens — the person is told, and finds it by searching again.

What is chosen while it is being stored stands: the new one does not take its place.

The new record holds what narrows the field. A contact created in a picker under
`["customer_id", "=", "C-4"]` is that customer's.

A many2one offers it on its own. A many2many does where the application says so, because `Enter`
takes its first row:

```tsx
const currencies = presented(generated.currencies, { create: false }); // chosen, never added to
const labels = presented(generated.labels, { create: true }); // invented as they are needed

<EntityPicker entity={customerEntity} value={id} onChange={setId} create={false} />; // this field alone
```

Nothing is created from a line being written, a cell's popover or a window that asks
(`OwnChooser`): the server answers later, when that line may be another. A holder of its own says
how a form opens with `RecordOpeningProvider`: `create(of, values, created)`, and `created` is
told the key.

<a id="a-screen-of-your-own"></a>

### A screen of your own as a view: `screenView`

An assistant, a settings page or a board is not an entity's list nor its record: it is composer's
`ViewSpec`, written by hand. `screenView` gives it what `entityView` and `listView` give theirs:

```tsx
export const generateDues = screenView({
  domain: "billing",
  kind: "generate_dues",
  title: () => "Generate dues",
  load: () => import("./page").then((module) => module.GenerateDues),
});
```

| Inside it                        | With `screenView`                        | A bare `ViewSpec`            |
| -------------------------------- | ---------------------------------------- | ---------------------------- |
| `EntityPicker`'s «Search more…»  | the entity's list, in the workspace      | a window of the picker's own |
| `EntityTags`' «Search more…»     | the entity's list, to choose several     | not offered                  |
| A search bar's «Search more…»    | the same lists                           | not offered                  |
| The chosen record, a related one | opens where the workspace puts it        | a value                      |
| «Create and edit…» in a picker   | the new record's form                    | not offered                  |
| «Add» on a one2many              | the new record's form                    | not offered                  |
| A key pressed in it              | is the view's (web-ui's `ShortcutScope`) | is everybody's               |

What the workspace opens cannot be used from inside a web-ui `Dialog` the screen draws itself: the
dialog makes everything outside it inert. A picker in one goes in `<OwnChooser>`, which leaves it its
own window. Story 128.

### What is everybody's, where people work, and what each area brings

| Piece               | What it holds                                                                                                                                                         | Without it                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `GlobalContext`     | what is everybody's: the language, the currency, the time zone, who answers, the application's routes                                                                 | a use case and its hooks work alone; an entity's screens need it          |
| `UserWorkspace`     | where people work: the windows, ⌘K, the keys, over the modules it is given                                                                                            | the application's own routes, below                                       |
| `ApplicationModule` | what one area brings: its bounded contexts, its entities, its views, what may be done to a record and what it adds to the others' screens ([extension](extension.md)) | the application gives the workspace its `operations`, `views`, `entities` |

```tsx
export const payments: ApplicationModule = {
  name: "payments",
  boundedContexts: [paymentsBoundedContext], // its use cases answer its screens
  entities: [dues, receipts],
  views: [duesView, cashView],
  additions: [paymentsInSales],
};

<GlobalContext language="es" currency="BOB" timeZone="America/La_Paz">
  <UserWorkspace modules={[payments, sales, chat]} start={dues.ref()} />
</GlobalContext>;
```

Each area has its own server, and nobody writes a list of who answers what. Another application
mounts the same module as it is. The list may change while the application runs — another plan,
another role. Story 130.

A value of the application's own that everybody reads, and the backend with them — the active
company — goes in the process's context, `processContext.set({ company_id })`, read with
`useContextValues(processContext)`.

<a id="your-own-routes"></a>

### The application's own routes, with no workspace

A portal, a public page or an application with its own router draws the same lists and records on
its own pages. `GlobalContext` is told which page shows what, where the person is and how to go
somewhere; the screens are written alone:

```tsx
function Application() {
  const navigate = useNavigate(); // react-router's, or any other
  const { pathname, search } = useLocation();
  return (
    <GlobalContext
      operations={boundedContextOperations(paymentsBoundedContext)}
      routes={{
        pages: [
          { entity: dueEntity, name: "Dues", list: "/dues", record: "/dues/:id" },
          { entity: memberEntity, record: "/people/:id" },
        ],
        path: pathname + search,
        navigate,
      }}
    >
      <Routes>
        <Route path="/dues" element={<ListScreen entity={dueEntity} />} />
        <Route path="/dues/:id" element={<RecordScreen entity={dueEntity} />} />
        <Route path="/people/:id" element={<RecordScreen entity={memberEntity} />} />
      </Routes>
    </GlobalContext>
  );
}
```

| On a page                                         | What happens                                                                              |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| A row's name                                      | a link of the browser's to its page: another tab, copying its address                     |
| A related record, «New», a list under a cut       | goes to its page; **what has no page is not offered**: a many2one is then a value         |
| A new record, once stored                         | its page takes the place of the form's                                                    |
| «Cancel», or it was deleted                       | `back`, else its list                                                                     |
| Something typed is not stored                     | leaving asks first and the tab is held; with `onUnsaved` the application holds its router |
| Its name                                          | `onTitle`, for the document's title                                                       |
| An application under a `basename`, or with a hash | `hrefOf`: what a link in another tab points at                                            |
| «Search more…», «Create and edit…», a preview     | the workspace's: a page has no windows                                                    |

`pathOfReference(pages, dues.ref("c-7"))` is the path of a link written by hand, and
`referenceAtPath(pages, path)` what a path shows. A record of another entity drawn on a page is given
its `resource`. Story 136.

### The application in one place: `UserWorkspace`

Given its `operations`, it needs no `GlobalContext` around it: operations, models, language
(web-ui's, composer's and the framework's words), cache, toasts and the workspace. It takes
everything a `GlobalContext` does — the business's `timeZone` and `currency`, `people`,
`savedViews`, `notices`… —; `transport` is only where a file goes (`uploadTo`), when the app takes
files:

```tsx
<UserWorkspace
  operations={operations}
  transport={transport}
  views={views}
  entities={[invoices, customers]} // a relation of a model resolves to one of these, alone
  start={invoiceEntity.ref()}
  language="es"
/>
```

**Ctrl+P prints what the person is working on**: the view with the focus — the record in the panel
they touched last, not the list behind it —, whole, however far it scrolls, without the bars and the
buttons. A dialog over it prints itself. What a view leaves out of paper says so with web-ui's
`data-print="none"`. Story 122.

**A key is the view's where it was pressed.** With an invoice on the page and its customer in a panel,
Mod+S saves the one being written; pressed with the cursor nowhere, it saves the one the workspace has
the focus on; under a modal, nothing answers. Each `entityView`, `listView` and
`screenView` and the workspace's modal (`webUiSkin`) are a `ShortcutScope` of web-ui; a bare `ViewSpec`
goes in one of its own. Story 124.

**«?» says which keys work there** (`WorkspaceShortcuts`, mounted by `UserWorkspace`): the ones of the
screen — read from what is bound: an action's `keys`, a table's, a photo's —, the workspace's — ⌘K,
the way back, the panel that grows or closes, when there is one — and the application's own:

```tsx
<UserWorkspace
  shortcuts={[{ title: "Sales", shortcuts: [{ label: "Invoice the order", keys: "Alt+F" }] }]}
  …
/>
```

Listing a key binds nothing: web-ui's `Shortcut` does. While a field is typed in, «?» is a letter and
the list opens with Ctrl+/ (⌘/). `shortcuts={false}` leaves it out. Story 124.

### A shell of your own

`UserWorkspace` is made of public pieces. An application with another frame — its own menu, a workspace
beside something else — writes the ones it wants, and its screens do in it what they do in
`UserWorkspace`:

```tsx runnable
import type { OperationTransport } from "@sincpro/client-framework";
import { Composer, useWorkspace } from "@sincpro/web-composer";
import {
  entityView,
  GlobalContext,
  useWorkspaceViews,
  webUiSkin,
  WorkspaceShortcuts,
  WorkspaceViewsProvider,
} from "@sincpro/web-framework";
import { Button, ToastProvider } from "@sincpro/web-ui";
import { useEffect } from "react";

const views = [
  entityView(invoiceEntity, { name: "Invoices" }),
  entityView(customerEntity, { name: "Customers" }),
];

export function Shell({ operations }: { operations: OperationTransport }) {
  const workspace = useWorkspace(); // what is open, and where
  const registry = useWorkspaceViews(views); // what may be opened in it
  useEffect(() => workspace.start(invoiceEntity.ref()), [workspace]);
  return (
    <GlobalContext operations={operations} entities={[invoiceEntity, customerEntity]}>
      <ToastProvider>
        <nav>
          <Button onClick={() => workspace.push(customerEntity.ref())}>Customers</Button>
        </nav>
        <WorkspaceViewsProvider value={registry}>
          <Composer workspace={workspace} registry={registry} skin={webUiSkin} />
        </WorkspaceViewsProvider>
        <WorkspaceShortcuts workspace={workspace} />
      </ToastProvider>
    </GlobalContext>
  );
}
```

| Piece                    | What it gives to the screens                                                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useWorkspaceViews`      | ⌘K searches each view through the `GlobalContext` around, and offers what the record on screen offers; Ctrl+P prints what the person is on                     |
| `WorkspaceViewsProvider` | what the one above gives reaches the screens, and a field opens and chooses only in the views the workspace has                                                |
| `webUiSkin`              | the workspace drawn with web-ui: its windows, its palette, its question before something typed is lost                                                         |
| `WorkspaceShortcuts`     | «?» lists the keys that work there                                                                                                                             |
| `ToastProvider`          | a refusal or a notice is read where the person is                                                                                                              |
| The three copy tables    | the words in Spanish: `installCopy` of web-ui, `installComposerCopy` of composer and `installFrameworkCopy` of this package, called once before anything draws |

Composer's own `createRegistry` opens the same views, without what `useWorkspaceViews` gives. What the
modules of an application bring is one provider each: `PublishedActionsProvider` for its `actions`,
`AdditionsProvider` (client-framework) for its `additions`. Story 148.

### Where state lives

There is no store of ours to learn: each kind of state already has its owner.

| State                                        | Lives in                                                   | Read with                            |
| -------------------------------------------- | ---------------------------------------------------------- | ------------------------------------ |
| Who answers, language, known models          | `GlobalContext` (this package)                             | the hooks, through context           |
| What the backend sees on every request       | `processContext` (client-framework), as `sincpro-context`  | the backend's `use_context()`        |
| What an opening carries (company, a default) | composer: the reference's `params`                         | `api.self.params`, `api.setParams`   |
| The record a modal covers                    | composer: `api.over`                                       | `api.over`                           |
| What a chooser was asked                     | composer: `pick(…, { question })`                          | `api.choosing`                       |
| What the user is on, what is selected        | composer: `api.context`                                    | `useWorkspaceContext(api)`           |
| A screen's list, record, groups              | the hooks                                                  | `useCollection`, `useRecord`, …      |
| What anyone wrote                            | `processChanges` (client-framework): every write announced | `useWrites`, the hooks by themselves |

## What it does not do

- It does not route: URLs and history are composer's and the application's.
- A named list chooses in its own view only when the workspace registered it (`listView`);
  otherwise the entity's list chooses, under the same cut, without the list's columns.
- A picker inside a bare `ViewSpec` has no `RecordOpening`: it chooses in web-ui's `Dialog` with the
  list's columns and title. Declared with `screenView`, it chooses in the workspace.
- A list's own screen chooses only if it draws a list that answers (`ListScreen`, or
  `EntityList` with the view's `api`).
- It does not draw a record itself: web-ui draws, composer places, this package connects them.
