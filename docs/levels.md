# The levels, from a button to a product

A screen is built from below: a datum, a component, a use case, many data or one, how they are drawn, a name,
a module, a product. **Each level is made with pieces of any level below it, and is used by itself**: an
application starts at the highest one that solves its screen and, in the part that asks for it, goes down to the
one it needs, with no need to go through those in between.
What each level adds and which architecture it follows is client-framework's page,
[The levels](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/levels.md); this one is how
they are built on the web. New here? [One level at a time, from zero](one-level-at-a-time.md).

## The problem

A shop lists the lines of a journal entry. In one screen they are three rows it already has; in another, two
thousand a server answers by pages; in a third they belong to an entity with a menu, a search and a record's
screen. Taken from a platform that draws screens from a model, the third is quick and the first is impossible:
there is no model of three rows. Written by hand, the first is quick and the third is written again every time.

## The engineering concept

Composition in two directions:

- **Vertical**: a piece is made of pieces of the levels below it, whichever it needs. The list of an entity is the
  list of a collection, told what the entity knows of itself; a button of it that charges a due is a component
  and a use case, with nothing in between.
- **Horizontal**: a screen is made of what several areas give — the payment's own data, the dues it covers, its
  journal entry — and none of them imports the other.

And one rule that holds both up, [dependency inversion](https://en.wikipedia.org/wiki/Dependency_inversion_principle):
what draws data is **handed** them, with everything that can be asked of them. It never goes and finds who has
them.

## How the industry solves it, and the alternatives

| Approach                              | How                                                 | Trade-off                                                                       |
| ------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| A component library                   | Everything about data is the application's          | Free to draw; drafts, conflicts and refusals are written per screen             |
| Screens declared over a model         | The platform draws the form and the list            | Fast while it foresees the screen; data with no model have no screen            |
| A headless library per concern        | A query, a form and a table, each its own           | Free to draw; the application joins three ideas of what a record is             |
| Sincpro: levels made of public pieces | Take the whole screen, one part of it, or its state | Each piece has to be made openable, and each level is checked to work by itself |

## How Sincpro does it, and why

| Level                       | Here                                                                                                                                | It is given                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 0 · Structure               | `defineMeta`, `RecordOf`, `presented`: what a datum is, and how it looks                                                            | fields — or nothing: it is read off the data  |
| 1 · Components              | [`@sincpro/web-ui`](https://github.com/Sincpro-SRL/sincpro_web_ui): `Button`, `Field`, `List`, `Record`                             | properties                                    |
| 2 · Use cases               | `useServiceCommand`, `useServiceQuery`                                                                                              | a method of the client, or one's own          |
| 3 · Collections and records | `useCollection`, `useRecord`: **many** data, or **one**, with everything that can be done with them                                 | rows, an object, a file, a use case, a server |
| 4 · Data components         | [`CollectionList`](collections.md), [`RecordForm`, `RecordField`](records.md), `RecordPicker`, `RecordLines`, `Wizard`, `Dashboard` | a collection or a record                      |
| 5 · Entities                | [`EntityList`, `EntityPicker`, `RecordScreen`, `AggregatesScreen`](entities.md): what has a name, drawn with nothing written        | an entity                                     |
| 6 · Modules                 | `ApplicationModule`, `defineView`, `defineAction`, `recordPoint`, `extensionPoint`; `UserWorkspace`: windows, menu, search          | views, entities, what it adds to others       |
| 7 · Product                 | `GlobalContext`, the modules it mounts, and the application's own router when it has one                                            | modules                                       |

- **A collection is not a record.** Many data have pages, a search, groups and the ones chosen; one datum has
  what was typed, what is missing and how it is stored. Each has its own state and its own gestures, and
  neither holds the other.
- **No level asks where the data come from.** `useCollection(rows)`, `useCollection(defineCollection({ search }))`
  and `useCollection(dueEntity.collection)` are the same `Collection`, and the same `CollectionList` draws the
  three.
- **Data components know no entity and no workspace.** They are handed what they draw and they say what
  happened (`onOpen`, `onSaved`): `tests/architecture.test.ts` refuses one that looks for a name or a window.
- **An entity adds a name, never another way of reading.** `EntityList` is `CollectionList` told who answers
  for one row, how one looks and where each opens, as the props it already takes: whatever it says by itself
  the screen may say.
- **The highest level that solves it, first.** `<RecordScreen entity={dueEntity} />` is the whole screen. One of
  its parts written replaces that part; the rest stays.
- **Going down keeps what there was.** `useRecord` is the state `RecordScreen` and `RecordForm` draw, so a record
  drawn by hand has the same draft, the same conflict and the same use cases.
- **A view needs no entity.** A calculator, a till, a board or the settings of a printer is a `screenView`: it
  opens, is searched and is composed as any other.
- **A name that is not there does not compile.** A field is one of the record's (`FieldName<Due>`), a command is
  the value itself and asks for what it takes, and what a screen asks by itself only reads. A part written inside a
  screen is told whose its fields are: `<CollectionList.Queue<Due> category="state" />`.
- **Horizontal composition goes one way.** Who adds knows the place; the place knows nobody: a block, an action
  or a whole view of another module's record ([extension](extension.md)). When several areas take part in one
  process, an `ApplicationService` coordinates it, never the screen.

```mermaid
flowchart BT
  subgraph data [what there is]
    R["rows in hand"]
    F["a file"]
    U["a use case · 2"]
    S["a server's operation"]
  end
  R & F & U & S --> C["a collection · 3"]
  R & F & U & S --> O["a record · 3"]
  C --> L["CollectionList · 4"]
  O --> G["RecordForm · 4"]
  C & O -- "with a name" --> E["an entity · 5"]
  L --> EL["EntityList · 5"]
  G --> RS["RecordScreen · 5"]
  E --> EL & RS
  EL & RS --> M["a module · 6"] --> P["the product · 7"]
```

## Executable example

The same dues at each level. Every piece uses the one before it, unchanged:

```tsx runnable
import assert from "node:assert/strict";
import {
  BoundedContext,
  Command,
  defineCollection,
  defineEntity,
  defineMeta,
  defineRecord,
  field,
  Query,
  type RecordOf,
  servicesWith,
} from "@sincpro/client-framework";
import type { RowsAnswer } from "@sincpro/client-framework/contracts";
import type { Criteria } from "@sincpro/criteria";
import { answer } from "@sincpro/criteria/engine";
import { Block, Button } from "@sincpro/web-ui";
import {
  type ApplicationModule,
  type Collection,
  CollectionList,
  EntityList,
  entityView,
  RecordField,
  RecordScreen,
  useCollection,
  useRecord,
  useScreenRecord,
  useServiceCommand,
} from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";

// Level 0 · what a due is. Its type is read off it
const dueMeta = defineMeta({
  identity: "id",
  display: "concept",
  name: "Dues",
  search: ["concept"],
  fields: {
    id: field.text({ readonly: true }),
    concept: field.text({ label: "Concept", required: true }),
    pending: field.number({ label: "Pending", readonly: true, total: "sum" }),
    due_date: field.date({ label: "Due" }),
  },
});
type Due = RecordOf<typeof dueMeta>;
const DUES: readonly Due[] = [
  { id: "C-09", concept: "September", pending: 0, due_date: "2026-11-30" },
  { id: "C-10", concept: "October", pending: 60, due_date: "2026-12-31" },
];

// Level 1 · components: properties and nothing else
function DueSummary(props: {
  concept: string;
  pending: number;
  isCharging: boolean;
  onCharge: () => void;
}) {
  return (
    <Block title={props.concept}>
      Owes {props.pending}
      <Button disabled={props.isCharging} onClick={props.onCharge}>
        Charge
      </Button>
    </Block>
  );
}

// Level 2 · use cases: what is done with them, by the area that knows how
class QueryDues extends Query<RowsAnswer<Due>> {
  constructor(readonly asked: Criteria<Due>) {
    super();
  }
}
class QueryDue extends Query<Due | null> {
  constructor(readonly id: string) {
    super();
  }
}
class CommandChargeDue extends Command<Due> {
  constructor(readonly id: string) {
    super();
  }
}
type Dependencies = { dues: Map<string, Due> };
const { Feature } = servicesWith<Dependencies>();
class SearchDues extends Feature<QueryDues, RowsAnswer<Due>> {
  async execute({ asked }: QueryDues) {
    return answer([...this.dues.values()], asked, dueMeta);
  }
}
class ReadDue extends Feature<QueryDue, Due | null> {
  async execute({ id }: QueryDue) {
    return this.dues.get(id) ?? null;
  }
}
class ChargeDue extends Feature<CommandChargeDue, Due> {
  async execute({ id }: CommandChargeDue) {
    const charged = { ...this.dues.get(id)!, pending: 0 };
    this.dues.set(id, charged);
    return charged;
  }
}
const paymentsBoundedContext = new BoundedContext<Dependencies>("payments")
  .addDependency("dues", new Map(DUES.map((due) => [due.id, due])))
  .feature(QueryDues, SearchDues)
  .feature(QueryDue, ReadDue)
  .feature(CommandChargeDue, ChargeDue);

function ChargeButton({ due }: { due: Due }) {
  const charge = useServiceCommand(paymentsBoundedContext, CommandChargeDue);
  return (
    <DueSummary
      concept={due.concept}
      pending={due.pending}
      isCharging={charge.isRunning}
      onCharge={() => void charge.run(new CommandChargeDue(due.id))}
    />
  );
}

// Level 3 · many dues, and one: who answers for each thing of them
const dues = defineCollection({
  meta: dueMeta,
  search: (asked, call) => paymentsBoundedContext.execute(new QueryDues(asked), call),
});
const due = defineRecord({
  meta: dueMeta,
  get: (id, call) => paymentsBoundedContext.execute(new QueryDue(id), call),
  commands: {
    charge: ({ id }, _asked, call) =>
      paymentsBoundedContext.execute(new CommandChargeDue(id), call),
  },
});

// Level 4 · a component of the application, handed a collection: it does not know who has it
function DuesOwed({ collection }: { collection: Collection<Due> }) {
  return <CollectionList collection={collection} columns={["concept", "pending"]} embedded />;
}
const InHand = () => <DuesOwed collection={useCollection(DUES, { meta: dueMeta })} />;
const Answered = () => <DuesOwed collection={useCollection(dues, { pageSize: 20 })} />;
function DueDate({ id }: { id: string }) {
  const one = useRecord(due, id);
  return <RecordField record={one} name="due_date" />;
}

// Level 5 · the two with a name: its screens are drawn with nothing written, or one part of them is
const dueEntity = defineEntity({
  name: "Due",
  boundedContext: paymentsBoundedContext,
  collection: dues,
  record: due,
});
function ChargeOnScreen() {
  const { record } = useScreenRecord(dueEntity);
  return <ChargeButton due={record} />;
}
const DueScreen = () => (
  <RecordScreen entity={dueEntity}>
    <RecordScreen.Rail />
    <RecordScreen.Paper>
      <ChargeOnScreen />
      <RecordScreen.Fields />
    </RecordScreen.Paper>
  </RecordScreen>
);

// Level 6 · a module: where it is found. Level 7 mounts it: <UserWorkspace modules={[payments]} />
const duesView = entityView(dueEntity, {
  name: "Dues",
  list: ({ api }) => <EntityList entity={dueEntity} api={api} />,
  record: DueScreen,
});
const payments: ApplicationModule = {
  name: "payments",
  entities: [dueEntity],
  views: [duesView],
};

// Levels 0 to 4 need nothing around them: no provider, no workspace, no name
assert.match(renderToString(<ChargeButton due={DUES[1]!} />), /October.*Owes.*60.*Charge/s);
assert.match(renderToString(<InHand />), /September.*October/s);
assert.equal(duesView.kind, "due");
void [Answered, DueDate, payments];
```

Story `144 · Un nivel a la vez` runs them in a browser, and `137 · La misma cuota, nivel por nivel` proves that
going up changes nothing: one test — the area's rule refuses the charge, then lets it through — passes at each
of them.

## Reference

### What to touch to change something

| To change…                                | Touch                                                                                            |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
| which fields are shown, and in what order | `columns` of a list, `fields` of a form                                                          |
| one field's control                       | `as` of `RecordField`, or `controls` of `RecordScreen.Fields`                                    |
| every amount, or every date, of it all    | [`FieldControlsProvider`](records.md#a-control-for-a-kind-of-value), once around the application |
| who has the rows                          | what the collection is defined from; what draws it does not change                               |
| a section, the bar, the actions           | that part of the screen: what is not written stays                                               |
| what happens on a save or a command       | the use case: a service of one's own for its operation                                           |
| the whole drawing                         | `useRecord` or `useCollection`, and one's own components                                         |
| a screen of one's own, opened by others   | its parts: [`part` and `resolveParts`](PATTERNS.md#a-screen-of-your-own-by-parts)                |
| windows, menu and search                  | one's own router: `GlobalContext routes`                                                         |

### From where each level is imported

| Level | Door                                                                                             | It never brings                 |
| ----- | ------------------------------------------------------------------------------------------------ | ------------------------------- |
| 0, 3  | `@sincpro/client-framework`, its `/react`, and a door for each part: `/collections`, `/records`… | anything drawn                  |
| 4     | `@sincpro/web-framework/records`                                                                 | an entity's screen, a workspace |
| 5     | `@sincpro/web-framework/views`                                                                   | a workspace                     |
| 6     | `@sincpro/web-framework/workspace`                                                               | —                               |
| all   | `@sincpro/web-framework`                                                                         | —                               |

What a built-in screen does, an application does with public pieces: a test holds it, and each name that is
closed says which public one does the same (`tests/entrypoints/closed.test.ts`).

### What the compiler refuses

```tsx
useServiceQuery(paymentsClient.due.charge, { due_id });       // it writes
<RecordField record={due} name="due_dat" />                   // the record has no such field
<RecordField record={sale} name="lines" lines={{ columns: ["skuu"] }} />   // nor has a line of it
<CollectionList collection={dues} gantt={{ start: "sold_on", end: "due_dat" }} />
<CommandButton command={due.commands.settle} ask={["methodd"]} label="Settle" /> // it takes no such thing
<Action id="charge" label="Charge" command="charge" />        // a command is the value, not its name
```

`FieldName<Due>` is the type of a field's name: the record's own fields, and the parts of a value it
embeds by their path (`receipt.number`). A template drawn over any record that is a fact
(`<T extends Fact>`) names what every fact has. A record nobody typed takes any text.

What is handed the collection, the record or the command reads the names from it. **A part written inside a
screen cannot see what that screen holds: it is told.**

```tsx
<CollectionList collection={dues}>
  <CollectionList.Queue<Due> category="state" />
</CollectionList>

<RecordScreen entity={dueEntity}>
  <RecordScreen.Paper>
    <RecordScreen.Fields<Due> names={["concept", "due_date"]} />
  </RecordScreen.Paper>
</RecordScreen>
```

Not told, it takes any text. A column needs no telling: it reads them from its cell, `({ row }: { row: Due }) => …`.

**A value is checked too, when its field says which ones there are.** With a state that is `"open" | "paid"`, neither
`["state", "=", "opne"]` nor `only={["opne"]}` nor `tones: { state: { piad: "good" } }` compiles, and the editor offers
the two. What the compiler takes as it is, is little, and
[listed with what a datum is](https://github.com/Sincpro-SRL/sincpro_client_framework/blob/main/docs/records/structures.md#what-it-does-not-do).

## What it does not do

- It does not choose the level for the application, nor require one: several live in one screen.
- It does not hold the business's rules: they are the use case's and the backend's.
