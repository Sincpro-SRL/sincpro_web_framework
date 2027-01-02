# One datum, drawn: read, edited and saved

`useRecord(…)` holds **one** datum: what was typed, what is missing, the hints of its form evaluated live, what a
change makes of the rest, its draft, the save with its version, and the refusal field by field. `RecordForm` draws
it as a form, and `RecordField` one of its fields by what its structure says it is; `RecordLines` and `LineItems`
edit what it holds in place; `Wizard` fills it in steps; `RecordLifecycle` deletes, archives and restores.

It asks for no entity: an object in hand, one a use case reads and stores, and one of a server are the same
record. What has a name has a whole screen too: `EntityRecord`, or `RecordScreen` with its parts (`Rail`, `Paper`,
`Fields`, `Pages`, `Notices`, `Audit`) when the screen is yours ([entities](entities.md)).

## The problem: a form that loses work and overwrites others

An invoice is opened by two people. One changes the due date and saves; the other, who opened it
earlier, saves the customer and silently puts the old due date back. A third closes the tab with
half the lines typed and loses them. A required field is enforced in the form but the server
requires another; a computed total is recomputed differently on screen than on the server.

And the form that solves it all belongs to what the server stores: the settings of a printer, or the filter of a
report, are two fields that start from nothing, with another «Save» and another «this is required».

## The engineering concept

- **[Presentation Model](https://martinfowler.com/eaaDev/PresentationModel.html)**: the state of a form and its
  gestures, apart from what draws it and from who reads and stores the datum.
- **Optimistic concurrency control** ([Fowler, Optimistic Offline Lock](https://martinfowler.com/eaaCatalog/optimisticOfflineLock.html)):
  a save carries the version it read; the server refuses a stale one with `409 Conflict`
  ([RFC 9110](https://www.rfc-editor.org/rfc/rfc9110#name-409-conflict)).
- **Server-side drafts**: unsaved work is kept per user on the server, so it survives a closed tab
  and another device.
- **Form hints as metadata**: `required`, `readonly` and `*_when` conditions are published with the
  model and evaluated on screen; the rule itself stays on the server.

## How the industry solves it, and the alternatives

| Approach                                 | How                                                                             | Trade-off                                                    |
| ---------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Form libraries (React Hook Form, Formik) | Client state and client validation                                              | Excellent UX; the rules are written twice, drafts are local  |
| Last write wins                          | `PUT` the whole record                                                          | Simple; silently overwrites concurrent work                  |
| Server-rendered forms (Odoo views)       | The server owns layout, onchange and save                                       | One source of truth; layout leaves the client                |
| Sincpro: a record                        | Hints from the structure; who reads, previews and stores it is said, one by one | Rules stay with who stores it; the screen stays the client's |

## How Sincpro does it, and why

- **It is handed a record.** `<RecordForm record={…} />` and `<RecordField record={…} name="…" />` draw the one they
  are given and never look for who has it. With nobody who stores it, it is read: every field says its value and
  there is no button.
- **One is not many.** A record has a draft, a conflict and what is missing; [many data](collections.md) have pages,
  a search and groups. Neither holds the other: when one is stored, what is called the same is read again.
- **The rule is the server's.** Hints are evaluated live to guide; a computed field the model
  publishes as a formula is computed on screen, over what the form shows, and anything it cannot
  answer asks the server's `Preview`: a field with no formula, or a total over lines the record did
  not bring. The save is judged by the server, and its refusal lands on the field it names.
- **«Today» in a hint is the day on the clock in use.** One that reads the server's context — who is
  asking, for which company — does not hold on screen until the preview says so.
- **Nothing is lost.** With `Edit` and drafts, what was typed is kept on the server per user and
  restored when the record opens again; «Save / Discard» show while something is unsaved.
- **Nobody waits for a save.** What is typed while it travels, or while the record is read back,
  stays over the answer; «Save» is busy until then, so the next one starts from the new version.
  A reading that fails gives the form back, as it was, when it is tried again. A save pressed while
  a file is still being sent, or a draft kept, goes after it (`edit.hold`); one that does not
  arrive stops it, and the screen says which field it was for.
- **An answer belongs to the record it was asked for.** One that arrives when another record is open
  — a save, a refusal, a draft, a preview — changes nothing there; and what was typed in one record
  never reaches another, not even one of another entity with the same id (story 118).
- **Nothing is overwritten.** The save carries the version it read; a `409` shows the conflict, and
  «Read it again», pressed there, is the one reading that drops what was typed: a Command or an
  upload that would read the record again waits for it. Somebody who writes between a save and its
  reading is met by the next save, not written over.
- **Without network, a reading is offered again and a write is not.** A request nobody answered may
  have run: a save says so and asks to read before repeating; a reading changes nothing, so it has
  its «Retry».
- **A form without writing it.** `RecordForm` and `EntityRecord` lay out the fields in the structure's order
  (`formOf(meta)`) — a many2one as a picker of what it points at, an embedded value object as a section, each
  one2many under them or in a tab. `RecordScreen` parts keep only what you name.
- **Read on the server first.** `readRecordOnServer` reads it where the page renders, and
  `useRecord(…, { initial })` starts `ready` from it (see [server rendering](server-rendering.md)).

```mermaid
sequenceDiagram
  actor person as Person
  participant record as useRecord
  participant server as sincpro_framework
  record->>server: get(id) — with the caller's draft
  server-->>record: record · version · draft
  person->>record: types the due date
  record->>record: hints evaluated live; a formula computed here
  record->>server: preview (only what it cannot answer)
  person->>record: Save
  record->>server: edit(SAVE, version)
  alt stale version
    server-->>record: 409 — the conflict is shown
  else refused
    server-->>record: problem — each error on its field
  else saved
    server-->>record: the record, its new version
  end
```

## Executable example

An object the screen has in its hand, and one that is read and stored by who says so — the same form:

```tsx runnable
import assert from "node:assert/strict";

import { defineMeta, defineRecord, field, type RecordOf } from "@sincpro/client-framework";
import { formOf, needsToReach, readRecordOnServer } from "@sincpro/client-framework/records";
import type { Filter } from "@sincpro/criteria";
import { GlobalContext, RecordForm, useRecord } from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

const invoiceMeta = defineMeta({
  identity: "number",
  display: "number",
  fields: {
    number: field.text({ label: "Number", readonly: true }),
    customer: field.text({ label: "Customer", required: true }),
    due: field.date({ label: "Due" }),
  },
});
type Invoice = RecordOf<typeof invoiceMeta>;
assert.deepEqual(formOf(invoiceMeta).fields, ["customer", "due"], "the number is its name");

// An object in hand: what storing it is, the screen says
function PrinterSettings() {
  const printer = useRecord(
    { name: "Counter", copies: 2 },
    { save: ({ values }) => console.log(values) },
  );
  return <RecordForm record={printer} />;
}
assert.match(renderToString(<PrinterSettings />), /Copies.*Save/s);

// One that somebody reads and stores
const stored = new Map<string, Invoice>([
  ["F-7", { number: "F-7", customer: "Globex", due: "2026-03-12" }],
]);
const invoice = defineRecord({
  meta: invoiceMeta,
  get: (id) => stored.get(id),
  save: ({ id, values }) => {
    const saved = { ...stored.get(id)!, ...values };
    stored.set(id, saved);
    return saved;
  },
});

// Read where the page renders, and drawn from it: no skeleton, and nothing asked on mount
const initial = await readRecordOnServer(invoice, "F-7");
function InvoicePage() {
  const one = useRecord(invoice, "F-7", { initial });
  return <RecordForm record={one} fields={["customer", "due"]} columns={2} />;
}
const html = renderToString(
  <GlobalContext language="en" timeZone="America/La_Paz">
    <InvoicePage />
  </GlobalContext>,
);
assert.match(html, /value="Globex"/);
```

<a id="next-stage"></a>

What the next stage asks for is read from the same hints, over the record as it WOULD be, so a
screen says it before the person presses and is refused:

```tsx runnable
const isDelivered: Filter = ["state", "=", "delivered"];
const saleMeta = defineMeta({
  aggregate: "Sale",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    state: field.text({ required: true }),
    delivery_date: field.date({ requiredWhen: isDelivered, readonlyWhen: isDelivered }),
    received_by: field.text({ requiredWhen: isDelivered }),
  },
});
const sale = { id: "S-1", state: "sent", delivery_date: "2026-11-02" };
assert.deepEqual(needsToReach(saleMeta, sale, { state: "delivered" }), [
  { name: "delivery_date", done: true },
  { name: "received_by", done: false },
]);
```

`RecordScreen.Stages` draws it on the record, and `CollectionList.Stages` says how many stand in each
stage: [stages](stages.md).

## Reference

### What a record is opened from

```tsx
useRecord({ name: "Counter", copies: 2 }, { save: ({ values }) => store(values) }); // an object in hand
useRecord(invoice, "F-7"); // defineRecord(…), by its key
useRecord(invoice, { new: { due: today } }); // one that does not exist yet
useRecord(invoiceEntity.record, "F-7"); // the one of an entity
```

Who reads it, who stores it, what a change previews and what else may be done with it is client-framework's page,
[One](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/records.md).

### The form

| Property              | What it says                                                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `record`              | what is drawn, with everything that can be done with it                                                                                            |
| `fields`, `columns`   | which fields and in what order, and how many stand side by side                                                                                    |
| `children`            | its fields written one by one: `RecordField`s, several in a `FormSection` of web-ui with its title, and blocks of one's own, where each is written |
| `saveLabel`           | what its button says                                                                                                                               |
| `onSaved`, `onCancel` | it was stored, as it was left; it was left without storing. It opens and closes nothing                                                            |

### A record screen of your own: the parts

They are defaults, not cages: give your own screens, or keep `EntityRecord` and choose what it
shows. A screen of your own is written with the framework's **parts** — what is not written is
not there, a part written empty is the framework's, and a block of yours reads the record with
`useScreenRecord` (the list: `CollectionList.*` and `useScreenCollection`; see [PATTERNS.md](PATTERNS.md)):

```tsx
function InvoiceView() {
  return (
    <RecordScreen entity={invoiceEntity}>
      <RecordScreen.Rail />
      <RecordScreen.Paper>
        <RecordScreen.Notices />
        <InvoiceTotals /> {/* useScreenRecord(invoiceEntity) */}
        <RecordScreen.Fields names={["customer_id", "due_date"]} />
        <RecordScreen.Added /> {/* what other bounded contexts add to it */}
        <RecordScreen.Audit />
      </RecordScreen.Paper>
    </RecordScreen>
  );
}
```

Another record beside it — an invoice's customer — is a `RecordScreen.Aggregate`. When no record is the
owner of the others, the screen is about all of them: [several aggregates](aggregates.md).

`RecordScreen.Added` is where the blocks of other bounded contexts go, without this screen
importing them: see [extension.md](extension.md). The framework's own screen has it already.

### Reading it again every so often

`<RecordScreen entity={invoiceEntity} autoReload />` reads the record, its related lists and its history
again, by hand or at the interval a person chooses. It waits while something typed is not saved. In
a rail written by hand the control is `<RecordScreen.Reload />`. See
[Live](LIVE.md#reading-again-every-so-often).

### A record written with web-ui's `Record`

A record keeps writing web-ui's `Record` tree. Its fields come from the model; a related record
is read with its summary and opened where it belongs; a many2one is chosen with a literal search
on the server, and «Buscar más…» opens the customers' own list to choose from:

```tsx
function InvoiceView({ api, resource }: ViewProps) {
  const invoice = useRecord(invoiceEntity.record, openedBy(resource));
  const crumbs = useCrumbs(api);
  useRecordInWorkspace(api, invoiceEntity, invoice); // its real name in the crumb, «unsaved» asks first
  const dirty = dirtyOf(invoice); // «Save / Discard» while something was typed
  if (invoice.status !== "ready") return <Skeleton rows={4} label="Loading" />;
  return (
    <Record
      identity={{ title: invoice.record.number }}
      {...(dirty === undefined ? {} : { dirty })}
    >
      <Record.Rail>
        <Record.Crumbs crumbs={crumbs} />
        {/* Always there on an edited record: without them web-ui remounts the paper on «dirty». */}
        <Record.Actions>
          <CommandButton command={invoice.commands.post} label="Post" />
        </Record.Actions>
      </Record.Rail>
      <Record.Paper>
        <Field label="Customer">
          <RelatedRecord entity={customerEntity} value={invoice.record.customer} />
        </Field>
        <RecordField
          record={invoice}
          name="customer_id"
          // Inside a workspace the picker opens the chosen and «see all…» there by itself.
          as={({ value, set }) => (
            <EntityPicker
              entity={customerEntity}
              value={typeof value === "string" ? value : null}
              onChange={set}
              clearable
            />
          )}
        />
        <RecordField record={invoice} name="notes" />
      </Record.Paper>
    </Record>
  );
}
```

### A field drawn by what the model says

A field is drawn by what the model says it is, with no `as`: money (`widget: "money"`) is typed
in its currency — «Bs 1.150,50» —; formatted text (`widget: "html"`, sincpro_framework#371) is
web-ui's editor written and its cleaned HTML read; a relation to a person (`summary.person`) is
their face and name; a file or a picture is given right there, its bytes sent where the
application says. What is the application's is said once, on the provider:

```tsx
<UserWorkspace
  // …
  currency="BOB"
  region="es-BO" // numbers and money as the business writes them; words stay in `language`
  uploads={{
    // sincpro_framework takes no file inside a Command (#364): the application's Command asks
    // for an upload id for this record's field; the framework sends the bytes there, with
    // progress, and the field holds `value` — the file as the record will hold it, which is what
    // the framework's `Edit` takes. A Command of your own may take the upload's id instead.
    publish: async (file, { entity, id, field }, signal) => {
      const { upload_id, key } = await mediaBoundedContext.execute(
        new CommandStartUpload({ entity, id, field, name: file.name }),
        { signal },
      );
      return {
        link: `/files/uploads/${upload_id}`,
        value: { key, name: file.name, content_type: file.type, size: file.size },
        src: `/media/${upload_id}`,
      };
    },
  }}
/>
```

How a rich text is written and read is said around the screens that have one, or around them all:

```tsx
// The whole toolbar, YouTube's players, and a backend that cleans what it stores
const RICH_TEXT: RichTextSettings = {
  toolbar: "full",
  embeds: ["youtube"],
  sanitized: true,
};

<RichTextSettingsProvider settings={RICH_TEXT}>
  <UserWorkspace modules={[news]} />
</RichTextSettingsProvider>;
```

A refusal is said by its reason in the copy's words (`FILE_TOO_LARGE` and its limit,
`FILE_TYPE_NOT_ALLOWED` and what it takes), or in the sentence of the application's Command, and
asks for another file; when what failed was the connection, or the server says to try again, the same
one is offered (`useUpload().retryable`), in a field of several too: the photo that was cut short is
sent again, the one nobody takes is not. A file sent and not saved yet may be taken back: the field
returns to what the record holds. `src` is where a picture inside a rich text is seen.
Without `uploads` a file field is only read. A field the model does not mark as formatted text
asks for it by reference — `<RecordField record={notice} name="body" as={richTextControl} />` —,
a screen of its own draws a choice's tag with `<ChoiceTag of={paymentEntity} field="state"
value={payment.state} />`, and `useTextOf().money(total)` reads a bare amount a use case answered.

How it is given is the screen's (`RecordField file`):

```tsx
<RecordField record={visit} name="photo" />                              {/* «Take a photo» */}
<RecordField record={visit} name="tour" file={{ camera: "video" }} />    {/* or "both" */}
<RecordField record={visit} name="note" file={{ microphone: { maxSeconds: 90 }, accept: "audio/*" }} />
```

The device's camera is offered beside the file dialog when what the field takes is a picture;
`camera: false` takes it off. The microphone is offered where the screen asks for it: a voice note is
heard before it is given, and from there it is a file like any other — its link, its progress, its
refusal. Neither is drawn where the device has none. `accept` is what the dialog offers first; what
the file may be is still the backend's.

What a field holds is looked at where it is: its name opens the document, the photo or the
recording over the record, and what was typed stays (`FileShown`, web-ui's `FilePreviewDialog`).
Stories 68 and 76.

<a id="a-control-for-a-kind-of-value"></a>

### A control for a kind of value, for the whole application

A shop that types amounts on a pad says it once, by what the value IS, and every amount has it: in a form
nobody wrote, in the cell and the window of a line, and in what an action asks.

```tsx
const CONTROLS: FieldControls = {
  money: (control, { currency }) => <AmountPad control={control} currency={currency} />,
  date: (control) => <BusinessDay control={control} />,
};

<FieldControlsProvider controls={CONTROLS}>
  <UserWorkspace modules={modules} />
</FieldControlsProvider>;
```

The kinds are a closed list the compiler reads (`ValueKind`, the client's): `text`, `textarea`, `number`, `money`, `date`,
`datetime`, `boolean`, `words`, `choice` and `choices`. A control receives what `as` does, and beside it what the
model says of the value (`valueKindOf` says which kind one is). A field with its own `as` keeps it, and a provider
inside another goes over it, kind by kind. `ValueControl` is the framework's own, for a control drawn outside a
record. Story 141.

### Several files in one field

The photos of a delivery, the papers of an import: sincpro_framework publishes `list[StoredFile]` as
the same field of a file, `many`, and it is given as one thing — a batch dropped, chosen or taken
with the camera:

```tsx
<RecordField record={delivery} name="photos" />
<RecordField record={delivery} name="papers" file={{ layout: "list", accept: ".pdf", max: 20 }} />
```

- **Three travel at a time**, each with its progress. One that is refused says why and does not stop
  the others; one that was cut is sent again. They stay in the order they were given, whichever
  arrives first.
- **Saved with the record**: the field holds the whole list — the ones it had and, for each new one,
  what the application answered (`Published.value`) —, so its Command receives both. A save pressed
  while they travel waits for them, except the ones the person takes out.
- **On a new record too**, and another tab of the record does not stop them.
- **One that did not arrive is not lost in silence.** It stays in sight, with its «Retry», after the
  record is saved — a new one too, and «Save and new» waits for it —; a record nobody could edit
  afterwards is not created without it. Leaving with one half way asks, as with something typed
  (`edit.unsaved`).
- **Taken away with a way back**, until the record is saved; «Discard» brings them back too, and
  stops the ones on their way.
- **Two lists are put together**: a photo given here and one somebody else put, or one given while
  the record was being saved, are all there after the next save.
- **Looked at one after another** without closing the window. In a list, the first and how many more.

Pictures are a grid and the rest a list, unless `layout` says otherwise. In a screen that names no
fields each is a page of its own, as any list inside a record. A page of a longer list is only read:
written back whole it would delete what it did not bring. Story 126.

`useUploads` is the same sending with a drawing of your own, and `attachmentOfSending` hands each one
to web-ui as it draws files — how far it is, or why it did not arrive and whether to offer it again:

```tsx
const uploads = useUploads({ entity: "gallery:album", id: album.id, field: "photos" });

<Attachments
  files={[...attachmentsOf(album.photos), ...uploads.files.map(attachmentOfSending)]}
  onAdd={(files) => files.forEach((file) => uploads.send(file))}
  onRetry={(file) => void uploads.retry(file.id)}
  onRemove={(file) => uploads.remove(file.id)}
/>;
```

### Where the cursor is when it opens

A new record is opened to be written: the cursor waits in the first field left to fill — what it was
opened with is filled already — with nothing to set. One that exists is opened to be looked at, and
the cursor does not enter it: a letter typed in passing would change it. On a phone neither has it,
for the keyboard would come over what there is to read. A window that asks —`ask`, «Change one
datum…», «Save this view…»— waits in the first answer left to give. Stories 57 and 125.

### A pile of them, one after another

Thirty receipts on the desk are thirty times «Save», back to the list, «New». `saveAndNew` puts
«Save and new» beside «Save» while the record does not exist yet:

```tsx
<EntityRecord {...props} entity={expenseEntity} saveAndNew />
<EntityRecord {...props} entity={expenseEntity}
  saveAndNew={(stored) => ({ supplier_id: stored.supplier_id, date: stored.date })} />
```

It stores this one, says which it was —«Saved · F-2026-0065», with the way to open it— and leaves the
next in its place: the model's defaults, what its reference carried (`newRef(values)`) and what the
function takes from the one stored. The cursor is in the first field left to fill, and ⌘⇧S (Ctrl+Shift+S)
does it without leaving the keyboard. What it brings from the one before was typed by nobody, so
there is nothing to save until something is.

- **Refused, nothing starts over**: what was typed stays, with the reason in its field.
- **Something typed while it was being stored** belongs to the one stored: the screen stays on it,
  with that still to save. So does a file that did not arrive.
- **The next one is another**: its identity, its version and what only the server writes are never
  carried, whatever the function answers.
- **A function that breaks does not store it twice**: this one is stored, and said so; the error goes
  to whoever reports them.
- **A record another field asked for** (`api.pick`) does not offer it: it is that one that is awaited.

A screen of its own asks `useRecordScreen(expenseEntity, { saveAndNew })` and gives its tree
`key={screen.stored}`, so nothing half written in a control passes to the next; below it,
`record.edit.saveAndNew(next?)` answers what was stored (`StoredRecord`), or `null` when it did not
go on. Story 125.

### What is missing before it can be saved

`edit.missing` names each field the model asks for and nobody wrote, once — a relation by its key —,
and «Save» waits for them, saying which. A value the record embeds is read by its parts: half a
receipt lacks «Receipt · Number», a receipt the record may do without lacks nothing while it is
empty, and one typed by mistake and erased is none again (`null`). A list nobody read — a stored
record that came without its lines — is not missing: the screen cannot know. `isEmptyField` is the
rule; a screen of its own puts the names in words with `placeLabelsOf(meta, edit.missing, …)`.

### In steps: `Wizard`

```tsx
const payment = useRecord(paymentEntity.record, { new: {} });
<Wizard record={payment} onDone={({ number }) => show(number)}>
  <Wizard.Step id="who" title="Who pays" fields={["member_id"]} />
  <Wizard.Step
    id="how"
    title="How"
    fields={["method", "receipt"]}
    nextLabel="Register the payment"
  />
</Wizard>;
```

`Wizard` fills ONE record in steps: «Next» waits for what is missing of the step's own fields, by any
of their names, and finishing is the record's save. What the server refuses takes the person to the
step that asks for it; what no step asks — the cash box is closed, a field of another screen — is said
over the step they are on. What the application writes inside a step reads the record with
`useWizardRecord(payment)`: that one, or an error that says which the wizard fills. Story 91.

An edit of the application's own with no record's frame around — a popover, a card with two fields —
says the same with the pieces the wizard uses: `<EditNotices reading={…} />`, a kept draft that came
back and a conflict; `<UnsaidNotices reading={…} drawn={["payment"]} />`, what was refused or warned
about that none of those fields says by itself.

### What a refused save has to correct, together

A long record refused for its date, its line 34 and a field in another tab is marked in three places
nobody is looking at. The screen says them together, at the top, by the name the person reads —
«Lines 34 · Quantity» —, and each one leads to its field: it opens the tab, unfolds the section and
leaves the cursor there. A tab nobody had opened is drawn for it, and a line far down a table of
hundreds, which draws only the ones in view, is brought to them. One field alone and in sight is not
said twice; one the screen does not draw is said without promising a way to it.

It is in the framework's screen. In a tree written by hand it is `<RecordScreen.Problems />`, inside
the paper. A control of the application's own is found by its name: web-ui's `Field name="due_date"`.
Story 121.

### A line, in the table and in its dialog

`RecordField name="lines"` draws the lines a record owns: a table where they are written, and the
whole line in a dialog, opened with its pencil. Both read the line's own model.

- **In the dialog every field is drawn by what it is**, as in the record's form (`fieldKindOf`): a
  value the line embeds — a discount — is a section of its fields, a formatted text has its editor,
  a file is looked at and never typed over. What is asked «only when it is a return» shows as it is
  chosen, before the line is accepted.
- **In the table a cell holds what fits a column**: a number, a date, a choice, a money, the picker
  of a declared entity. The rest is read there and written in the dialog.
- **Where a line is added is one decision** (`addingOf`): in the table, unless a column cannot be
  written in it or something the line requires has no column. What nobody types — a computed total,
  a photo — takes no part.

```tsx
<RecordField
  record={order}
  name="lines"
  lines={{ columns: ["product", "quantity", "price", "discount.percent"] }}
/>
```

`columns` names them in order: a relation by its name or by its key — `product` and `product_code`
are one column —, and a part of an embedded value by its path. `cells`, `tones` and `controls` take
the same names, all of them of a line of that field (`LineOf<Order, "lines">`): another does not
compile. Story 132.

### Lines pasted from a spreadsheet

A supplier's order of forty lines is copied in the spreadsheet and pasted on the lines: from the one
in hand down, and new ones after the last. With the titles copied too, each column goes to its field
whatever their order, and a title that names no column here is said and left out; without them, they
fall on the ones on screen from the cell they were pasted on.

Each cell is read by what the model says it is: a number as the person's language writes it, an
instant with the hour of its AM or PM, a choice by its label, a product by its name or its code —
asked once per different text, and taken only when ONE record says exactly that, however many say
something like it. What could not be read is left out and **said**, with its value; nothing is
guessed. So is a column the screen adds (`LinesLook.extra`) and a relation to several records, which a
cell of text cannot write, and an amount in another currency: «US$ 20» over a price in bolivianos is
not twenty bolivianos. A blank row between others leaves its line as it was.

«Undo» takes back the whole paste, and goes away with the edit it was made in: once saved or
discarded there is nothing to take back, and a paste still being read then is dropped. Ctrl+D fills a
cell with the one above. The server decides about each line, as if it had been typed. Story 120.

## What it does not do

- It does not enforce business rules: hints guide, the server decides. `needsToReach` says what the
  hints say; a rule the server only checks when it saves is said by its preview (`Advice`).
- What a preview proposes for a field a person writes — a product's price — stays on the form and
  goes with the next question; a value typed over it is the person's.
- It does not keep drafts in the browser: who keeps one is said with the record (`drafts`), and a record nobody
  stores (`save`) is drawn read only.
