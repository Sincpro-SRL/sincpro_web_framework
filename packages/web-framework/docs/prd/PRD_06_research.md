# PRD_06 · Research: where N records stand, and what each one waits for

Done on 2026-12-24 over two applications in production, the documentation of three products and a
service of sincpro_framework 3.66 running. The decisions are in [`PRD_06_design.md`](PRD_06_design.md);
how to use it, in [stages](../stages.md).

## The conclusion, before the detail

1. **Nothing was missing in the backend.** A state with its values in order, `required_when` and a
   grouped search already say which stages there are, what each one asks for and how many stand in it.
   Applications wrote it again because no screen read the three together.
2. **The industry draws the bar on ONE record** and leaves the count to a board or a report. The
   question of whoever runs ten imports — how many wait, and for what — takes both.
3. **What a stage asks for is worth more than its name.** A bar that says «Invoice» does not say that
   the PDF is missing: without it, that is learned by pressing and being refused.
4. **The screen guides and the server decides.** A stage that looks ready may still be refused, with
   its reason.
5. **An example that speaks to a server of our own agrees with us by construction.** The same screens
   over a real service found a defect that every story had passed (§4).

## 1. What applications write by hand

| Measured                                  | Application A                                   | Application B                     |
| ----------------------------------------- | ----------------------------------------------- | --------------------------------- |
| Where the list of states is written again | Each row of figures, one per entity             | One file beside the record screen |
| Code that only counts records by state    | 5 files, 89 lines, for 4 entities               | None: the list does not say it    |
| How it counts                             | One question: a pivot forced to have one column | —                                 |
| What it says beside the count             | How much they add up to                         | —                                 |
| A state added in the backend              | Missing from the figures, in silence            | Missing from the bar, in silence  |

Two things came out of reading it again before writing this page. The count was **not** a request per
state, as this repository had written: that application knew the cost and bent a pivot to avoid it.
And it adds up the amounts, which `EntityList.Stages` did not: `sums` is there because of it.

`Stages` does not replace all of that code. Figures that join two states («to pay or in review») or
write a sentence of their own under the number stay with `useStages` or `EntityList.Metric`.

## 2. What others do

| Product                             | On one record                                                   | On many                                       | What a stage asks for                                                                   |
| ----------------------------------- | --------------------------------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------- |
| [Odoo 18][odoo]                     | A status bar in the form's header; the view may list its states | A board, with a progress bar over each column | Written in the form's view or in the button's method                                    |
| [Business process flows][microsoft] | A bar of stages; each holds its steps, which are columns        | Not on the bar                                | A step may be required: it stops the next stage. Declared in the flow, beside the table |
| [State charts, SCXML][scxml]        | One active state; a transition carries its condition            | Not its subject                               | The guard of the transition                                                             |
| Sincpro `Stages`                    | The bar and the next stage's fields, with their controls        | A figure per stage, that narrows the list     | The model's `required_when`, read ahead                                                 |

- Microsoft's is the closest: stages with their fields in place. Its flow is an object of its own, with
  its limits — 30 stages in one, 10 active flows per table, 5 tables in one flow —, and a requirement
  lives there as well as in the table's rules. Here there is no second object: the stages are the
  values of a field.
- Showing how many items are in each step, and seeing where they pile up, is what the
  [Kanban Guide][kanban] asks of a workflow made visible.
- Leaving what later stages ask for folded is [progressive disclosure][nng]: what is needed now in
  sight, the rest one press away.

## 3. What was built, and what was not

| Built                                                                 | Why                                                                   |
| --------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `EntityList.Stages`, `useStages`, with `sums`                         | One grouped question for every count and amount                       |
| `NextStageTag`                                                        | «Missing: packing list» on the row: nobody opens four records to know |
| `RecordScreen.Stages`, `NextStage`                                    | Where it is, and the next stage's fields with their control           |
| In web-ui: figures in order, a bar that folds on a phone              | Drawn here first, by hand; the drawing is web-ui's                    |
| In web-ui: a drop zone that says the file it holds, and takes it back | A field that holds a file and offers another is one control           |

| Left out                                                                 | Why                                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Moving the record when its stage is complete                             | It is the application's Command: complete is not approved                            |
| A stage dragged on the board                                             | The board already moves a card when the entity allows it; the bar does not repeat it |
| Loading many records at once, signatures, a trail of documents, a matrix | No application read asks a screen for them; they enter when one does                 |
| Time in each stage                                                       | The backend does not publish when a record entered a stage                           |

## 4. How it was tried

**With a server in memory, on every change** (`make test`): story 116 — the counts, the search, the
amounts, a phone at 390 px, a record that left the way — and 76, a file given and taken back.

**With the real thing.** [`imports_service.py`](../../stories/support/imports-contract/imports_service.py)
is a service of sincpro_framework with eleven imports, always the same. Its contract is in the
repository, story 117 runs on the client generated from it, and a test compares what story 116's
model asks for in each stage with what that contract publishes.

| Asked of the running service                        | Answer                                              |
| --------------------------------------------------- | --------------------------------------------------- |
| Requests to count six stages and add up their value | 1                                                   |
| The counts, and after searching one import          | 2 · 4 · 2 · 0 · 1 · 1, then 0 · 1 · 0 · 0 · 0 · 0   |
| A picture where a PDF goes                          | Refused, with the type it takes                     |
| The PDF, then the number, save, next stage          | The import moves; the link downloads the same bytes |
| Next stage with a field missing                     | Refused by the server, which names the field        |

It found two defects that the stories in memory did not, both fixed here:

- **What was typed was lost.** Asking for an upload is a Command on the import, so the record is read
  again; the file landed in the field while that answer was on its way, and the answer erased it. Any
  field typed in that moment was lost, after any Command. Looked at from there, a person's own save
  did it too — and once the text was kept, a line just stored went back without its id and was
  stored twice. Stories 31 and 108 hold each answer back and type.
- **«Try another» on a connection that failed**, when the file was right. Now a refused file asks for
  another, and a failed sending offers the same one again (story 76).

To repeat it, from `stories/support/imports-contract/`:

```bash
pip install "sincpro-framework[fastapi]"
uvicorn imports_service:app --port 8765
```

and `make dev`: «117 · Con el servicio de verdad» starts from the same imports each time it opens.

[odoo]: https://www.odoo.com/documentation/18.0/developer/reference/user_interface/view_architectures.html
[microsoft]: https://learn.microsoft.com/en-us/power-automate/business-process-flows-overview
[scxml]: https://www.w3.org/TR/scxml/
[kanban]: https://kanbanguides.org/english/
[nng]: https://www.nngroup.com/articles/progressive-disclosure/
