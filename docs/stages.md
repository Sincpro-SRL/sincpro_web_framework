# Stages: many records on the same way, and what each one waits for

`CollectionList.Stages` says how many records stand in each stage of their way, `NextStageTag` what
holds each one back, and `RecordScreen.Stages` guides one record through it: where it is, and what
the next stage asks for with its controls in place. The stages, their order, their words and their
requirements are the model's: no screen writes a list of them.

## The problem: ten imports and no answer to «where are we?»

A company has ten imports on their way: ordered, invoiced, packed, shipped, at customs, received.
The person in charge opens the list and reads ten rows to learn that four wait for a packing list.
They open each of the four to see what is missing, press «Next stage» and are told, by a refusal,
that the PDF was not there. An application that solves it by hand writes a figure per state, copies
the states of the backend into an array, and learns what is missing from the refusal.
The day the backend adds «inspected», the screen shows nothing between two stages, in silence.

## The engineering concept

- **State machine with guards** ([W3C, SCXML](https://www.w3.org/TR/scxml/)): a record is in one
  state, and a transition has a condition. The condition is the backend's; the screen reads it
  ahead of time.
- **Visualising the flow of work** ([The Kanban Guide](https://kanbanguides.org/english/)): how many
  items stand at each step is what shows where the work piles up. An empty step is part of it.
- **Progressive disclosure** ([Nielsen Norman Group](https://www.nngroup.com/articles/progressive-disclosure/)):
  what this step needs in sight, what comes later one press away.

## How the industry solves it, and the alternatives

| Approach                                  | How                                                | Trade-off                                                 |
| ----------------------------------------- | -------------------------------------------------- | --------------------------------------------------------- |
| A status bar on the record (Odoo)         | The view lists the states it shows                 | Says where one record is; not how many, nor what it lacks |
| A process flow (Microsoft Power Automate) | Stages with their required columns, declared apart | The fields are in place; a second object beside the table |
| A figure per state, written by hand       | `CollectionList.Metric` for each, a request each   | Any figure; the list of states is copied, N requests      |
| A workflow engine's task list (Camunda)   | The engine holds the process and its forms         | A whole process model; another system to run              |
| Sincpro `Stages`                          | The state's values, one grouped question, hints    | Nothing copied; the state has to be a choice of the model |

## How Sincpro does it, and why

- **The way is the state's values, in the model's order.** What the model does not say is which of
  them is a way OUT, so the application says that, once: `presented(entity, { exits: ["cancelled"] })`,
  and every place reads it. The stages are never listed: a list is the backend's enum copied again,
  and the stage it adds tomorrow would be missing between two others, with nothing failing.
- **A stretch of the way is said where it is drawn**: `<CollectionList.Stages only={["packed",
"shipped"]} />` in the warehouse's list. Another field's way, and what each stage adds up to, name fields of the record
  once it is told which: `<CollectionList.Stages<Shipment> field="customs" measures={["value"]} />`.
- **One question for all the counts.** The server groups the list's own search by the field and
  answers how many are in each, whatever the number of stages; a stage nobody is in reads 0. A
  count that could not be read is «—», never 0. `measures={["value"]}` works out each stage in that same
  question: how many, and how much.
- **A stage is a filter.** Pressed, the list is pinned to it under the search, and the other stages
  still say how many wait there: the count leaves the pin out.
- **A requirement is a hint read ahead** (`required_when`, [records](records.md#next-stage)): the
  record as it WOULD be in the next stage, against the record as it is. A rule added in the backend
  shows up on its own. A field the model hides until that stage is not asked ahead: nobody could
  fill it from here, and the Command that moves the record asks for it.
- **What the stage asks is drawn with its control.** The number is typed there and the PDF uploaded
  there; the form below does not repeat it. What later stages will ask waits folded.
- **It never moves the record.** That is the application's Command, an `<Action>`, and the server
  decides: a stage that looks ready may still be refused, with its reason.

```mermaid
flowchart LR
  meta["Meta: choices of state, required_when"] --> list["CollectionList.Stages: one grouped question"]
  meta --> tag["NextStageTag: what it lacks"]
  meta --> record["RecordScreen.Stages: the bar and the next stage"]
  record -->|"Edit"| server["the server keeps the values"]
  record -->|"the application's Command"| rule["the server moves it, or refuses"]
```

## What the backend says

Nothing here is written for the screen. The enum's order is the way, and `required_when` says from
which stage on a field is asked for:

```python
WAY = [state for state in ShipmentState if state is not ShipmentState.CANCELLED]

def since(state: ShipmentState) -> list[ShipmentState]:
    return WAY[WAY.index(state) :]

@dataclass
class Shipment(Entity):
    code: str
    state: ShipmentState = ShipmentState.ORDERED
    packages: int | None = None
    packing_list: StoredFile | None = None

    presentation = Presentation["Shipment"](
        readonly=lambda s: (s.code, s.state),
        required_when=lambda s: (
            When(
                Condition.on(s.state, Operator.IN, since(ShipmentState.PACKED)),
                s.packages,
                s.packing_list,
            ),
        ),
    )
```

The whole service is
[`imports_service.py`](../stories/support/imports-contract/imports_service.py): story 117 opens these
screens on it, over HTTP.

## Executable example

An import asks for its packing list to be packed, and for its bill of lading to be shipped:

```tsx runnable
import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import { stagesAhead, stagesOf } from "@sincpro/client-framework/records";
import type { Filter } from "@sincpro/criteria";

const from = (...stages: string[]): Filter => ["state", "in", stages];
const shipmentMeta = defineMeta({
  aggregate: "Shipment",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    state: field.choice(["invoiced", "packed", "shipped", "cancelled"], {
      labels: { invoiced: "Invoice", packed: "Packing list", shipped: "Shipped" },
    }),
    packages: field.integer({ requiredWhen: from("packed", "shipped") }),
    packing_list: field.text({ requiredWhen: from("packed", "shipped") }),
    bill_of_lading: field.text({ requiredWhen: from("shipped") }),
  },
});
const way = { exits: ["cancelled"] };

assert.deepEqual(
  stagesOf(shipmentMeta, "state", way).map((stage) => stage.label),
  ["Invoice", "Packing list", "Shipped"],
);

const shipment = { id: "IMP-1", state: "invoiced", packages: 12 };
const [next, later] = stagesAhead(shipmentMeta, shipment, "state", way);
assert.equal(next?.label, "Packing list");
assert.deepEqual(next?.missing, ["packing_list"]);
assert.deepEqual(later?.missing, ["bill_of_lading"]);

// Off the path there is nothing ahead: a cancelled one goes nowhere.
assert.deepEqual(
  stagesAhead(shipmentMeta, { ...shipment, state: "cancelled" }, "state", way),
  [],
);
```

The two screens, whole — story 116 runs them in memory:

```tsx
export const shipmentEntity = presented(generated.shipmentEntity, {
  exits: ["cancelled"],
  tones: { state: { received: "good", cancelled: "bad" } },
  card: (one) => ({ tags: <NextStageTag of={shipmentEntity} record={one} /> }),
});

function Shipments() {
  return (
    <ListScreen entity={shipmentEntity} views={["table", "board"]}>
      <ListScreen.Metrics>
        <ListScreen.Stages />
      </ListScreen.Metrics>
    </ListScreen>
  );
}

function ShipmentRecord() {
  return (
    <RecordScreen entity={shipmentEntity}>
      <RecordScreen.Stages />
      <RecordScreen.Actions>
        <Action
          id="advance"
          label="Next stage"
          primary
          command={shipments.operations.commands.advance}
        />
      </RecordScreen.Actions>
    </RecordScreen>
  );
}
```

## Reference

| Piece                                         | What it does                                                                                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `presented(entity, { exits })`                | Which values of the state are ways out. The rest are the way; without it, all of them                                                         |
| `CollectionList.Stages` / `ListScreen.Stages` | A figure per stage, alone or in `Metrics`; pressed, the list narrowed to it. `measures` works out its fields                                  |
| `NextStageTag of record`                      | «Missing: …» or «Ready for …», in a cell, a row or a card                                                                                     |
| `RecordScreen.Stages`                         | The bar in the rail. Written alone, it also puts `NextStage` at the top of the default paper                                                  |
| — in a screen written by parts                | At the top, as `Actions`: the bar goes to the rail, and a `Paper` left empty asks the same                                                    |
| `RecordScreen.NextStage`                      | The next stage's fields and «1 of 2», and the later ones folded; for a tree of your own                                                       |
| `useStages(collection, field, options)`       | `exits`, `only`, `measures` → `{ stages: [{ id, value, label, count, measures }], figures, status, error, reload }`, to draw them another way |
| `stagesOf`, `stagesAhead`                     | The logic with no React: the way, and what each stage ahead asks for                                                                          |

Every part takes `field`, for a way that is not the entity's state — a payment's, a delivery's —,
its own `exits`, and `only`: exactly those stages, in that order. Told whose the field is
(`<CollectionList.Stages<Shipment> only={["packed"]} />`), a stage it does not have does not compile. The colour of a stage
is its value's (`tones`); on the record, a stage toned `bad` is drawn as failed.

## What it does not do

- It does not know who may move a record, nor that it can be moved: the Command answers.
- It says what the model's hints say. A rule only the use case checks is its preview's (`Advice`).
- A way whose stages are not values of ONE field — a document per stage, each its own aggregate —
  is a trail between records, not this.
- A process several people build at once is an [interaction](interactions.md).
- It does not say since when: the backend does not publish when a record entered its stage.

Why it is this way, what others do and how it was tried:
[PRD_06 · Research](prd/PRD_06_research.md).
