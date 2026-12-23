# PRD_06 · Design: one, many, doing — the words and the shape of every screen

Status: phase 1 in this pull request; the rest in order below. The drawing is web-ui's
(`docs/STAGES.md` there).

## 1. The problem

The backend names what it has with precision: an aggregate, a page of them, an `Interaction`. The web
named the first two and left the third as a hook, so «process», «wizard», «assistant», «flow» and
«integration» came to mean the same thing in different screens. Applications wrote by hand what had
no name: a review with a proof shared by three contexts, an assistant several people answer at once.
And the rule of the process — what «delivered» needs, what may follow «open» — ended up typed once
in the backend and once more in TypeScript, until one of them changed.

## 2. Three subjects

Every screen is about one of three things. The question is what the person came for.

|                       | ONE                      | MANY                                  | DOING                                         |
| --------------------- | ------------------------ | ------------------------------------- | --------------------------------------------- |
| The person asks       | «How is this one?»       | «Which ones? How much?»               | «What do we do now?»                          |
| Backend               | an entity, its aggregate | a `Page` by criteria; groups, a pivot | an `Interaction`: state, `transitions`        |
| Where its state lives | the repository           | nowhere: it is a question             | the context store, until it ends              |
| Root                  | `RecordScreen`           | `ListScreen`, `EntityList`            | `InteractionScreen`                           |
| Its block hook        | `useScreenRecord`        | `useScreenListing`                    | `useScreenInteraction`                        |
| Hook below            | `useRecord`              | `useListing`, `useGroups`, `usePivot` | `useInteraction`                              |
| What may be done      | `<Action>` with `when`   | `<Action>` per row, per selection     | `Gesture`, from the server's `allowed`        |
| web-ui draws          | `Record`                 | `List` and its faces                  | web-ui's blocks: `Requirements`, `Signatures` |

There is no fourth. A dashboard is MANY folded into figures; a kiosk is DOING on a big screen.

### The words

| Word        | It is                                                             | It is not                                                                   |
| ----------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Interaction | a process on the server, several calls and people, with its rules | an integration with another system: that is an adapter of a bounded context |
| Process     | the RUNNING application (`configureProcess`)                      | a business process: say interaction                                         |
| Workflow    | use cases in order, with no person between them                   | a screen                                                                    |
| Stage       | where ONE record stands (`Record.Status`)                         | a step of a form                                                            |
| Step        | one page of a form done in one sitting (`StepFlow`, `Wizard`)     | a stage                                                                     |
| Wizard      | ONE record filled in steps; its draft is the record's             | a process several people share                                              |
| Selection   | which of MANY were chosen: keys, or every one a question matches  | the rows on the page                                                        |
| Batch       | one step per chosen item, each with its own outcome               | an import                                                                   |

They belong in the shared vocabulary (`UBIQUITOUS_LANGUAGE.md`, @sincpro/client-framework): stage,
step and wizard are asked for there.

### Wizard, StepFlow or Interaction?

1. Does it fill one record and end in saving it? → `Wizard`.
2. Does it end in one Command, and nothing is lost if the tab closes? → `StepFlow` in an `<Action>`.
3. Does it continue on another device, is it shared, or does the server say what follows? →
   an `Interaction` and `InteractionScreen`. Its steps may still be drawn with `StepFlow`.

## 3. One shape for the three

The rules are PATTERNS §1 to §4; what this adds is that they hold for the third subject too, so that
who learned one screen knows the others.

| Level               | ONE                     | MANY                   | DOING                                     |
| ------------------- | ----------------------- | ---------------------- | ----------------------------------------- |
| The default         | `<RecordScreen entity>` | `<EntityList listing>` | — its blocks are always the application's |
| Replace one region  | `RecordScreen.*`        | `EntityList.*`         | `InteractionScreen.*`                     |
| A block of your own | `useScreenRecord`       | `useScreenListing`     | `useScreenInteraction`                    |
| All of it yours     | `useRecord` + web-ui    | `useListing` + web-ui  | `useInteraction` + web-ui                 |

An interaction has no default tree on purpose: a record's fields can be drawn from its model, and
what a process asks is a decision. What IS common — opening, waiting, refusals, presence, steps,
«somebody was first» — is the root's.

**A button says whose it is by where it is** (PATTERNS §7): the dock acts on the record, a block's
heading on that block, a card on what the card says, a row on that row, the selection on the chosen,
and a gesture moves the process. The same thing never in two of them.

## 4. Screens that mix them

| Case                                                   | How                                                                       |
| ------------------------------------------------------ | ------------------------------------------------------------------------- |
| Two aggregates a person reads as one (member, account) | `RecordScreen` with a `RecordScreen.Aggregate` per aggregate              |
| N of another inside one                                | `EntityList embedded` in a block                                          |
| A process over ONE record (review a payment)           | `InteractionScreen` inside a block, its `id` the record's                 |
| A process over the CHOSEN (discount forty dues)        | an `<Action>` of `SelectionActions` whose window holds the interaction    |
| Choosing N for something else                          | composer's `api.pick`, `EntityTags`                                       |
| MANY to read or MANY to analyse                        | table, rows, board, sheet · pivot, chart, map: faces of the same question |

A record written by an interaction is read again by the lists and records on screen when the
operation names it (`entity_tags`), as with any Command.

## 5. What a record needs next

| Question                    | Who knows              | How the screen learns it              |
| --------------------------- | ---------------------- | ------------------------------------- |
| What may follow?            | the interaction        | `transitions` → `allowed` → `Gesture` |
| What does this stage need?  | the model              | `required_when` → `needsToReach`      |
| What else would refuse it?  | the use case           | its preview or dry run → `Advice`     |
| Whose turn is it?           | the approval aggregate | a field that is read, not a guess     |
| What came before and after? | each bounded context   | a read that answers references        |

## 6. In order

**Phase 1 — this pull request.** `InteractionScreen` and its parts, `needsToReach`, these words.

**Phase 2 — with web-ui's next release.**

| Piece                                  | What it does                                                                                                   |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `RecordScreen.Requirements`            | draws `needsToReach`; each missing field leads to its field                                                    |
| `bulkFieldsOf(meta)`, `EntityBulkLoad` | a sheet's fields from the model, one Command per row; a refused row stays with the server's reason on its cell |

**Phase 3 — with the backend.** The history of an interaction on screen; approvals and the document
trail, each over a read the backend publishes; a batch in one request (sincpro_framework#185) and
the tray that follows it after the screen is closed.

## 7. Open decisions

1. Whether `Gesture` asks for its input with the `ask` of `<Action>` instead of a field on screen.
2. Whether the document trail is one read of the application or one per bounded context.
3. Whether an interaction on a record offers its gestures in the record's dock.
