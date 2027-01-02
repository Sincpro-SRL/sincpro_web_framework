import type { RecordReading } from "@sincpro/client-framework/react";
import {
  Action,
  type CollectionDefinition,
  CollectionList,
  CollectionSearchBar,
  CommandButton,
  defineCollection,
  defineEntity,
  defineList,
  defineRecord,
  EntityList,
  type FieldDrawn,
  type LineControl,
  type LinesLook,
  ListScreen,
  NextStageTag,
  presented,
  RecordField,
  RecordLinesEditor,
  RecordScreen,
  useChangeMany,
  useCollection,
  useRecord,
  useSelection,
  Wizard,
} from "@sincpro/web-framework";
import { Check } from "lucide-react";
import { test } from "vitest";

/**
 * The faces of a list, the parts written inside a screen, what a command asks a person for and the lines
 * of a record: each names fields, and one that is not there does not compile. Held by the compiler, never
 * run.
 *
 * Context: a part is written inside a screen and cannot see whose records it holds, so it is told —
 * `<CollectionList.Queue<Due> …>` —; what takes the collection, the record or the command knows by itself.
 */
type Line = { id: string; sku: string; quantity: number };
type Due = {
  id: string;
  concept: string;
  state: "open" | "paid";
  priority: "low" | "high" | null;
  amount: number;
  due_on: string;
  paid_on: string | null;
  latitude: number;
  longitude: number;
  receipt: { number: string } | null;
  lines: readonly Line[];
  payments: { items: readonly { id: string; method: string }[]; count: number };
};
const due = defineRecord({
  get: (): Due | undefined => undefined,
  commands: {
    settle: (_due: Due, _asked: { method: string; amount?: number }) => undefined,
    close: (_due: Due) => undefined,
  },
});
const dues = defineCollection({
  rows: [] as Due[],
  commands: { remind: (_chosen: unknown, _asked: { text: string }) => undefined },
});
const dueEntity = defineEntity({
  boundedContext: "collections",
  name: "Due",
  collection: dues,
  record: due,
});
const nothing = () => null;
/** A control several records share: it reads nothing of one. */
const year: FieldDrawn = (control) => String(control.value);

export function Faces() {
  const shown = useCollection(dues);
  const chosen = useSelection(shown);
  useChangeMany(shown, due, chosen, ["concept", "receipt.number", { name: "amount" }]);
  // @ts-expect-error — no due has it
  useChangeMany(shown, due, chosen, ["conept"]);
  return (
    <>
      <CollectionList collection={shown} queue={{ category: "state" }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} queue={{ category: "stat" }} />
      <CollectionList
        collection={shown}
        compare={{ fields: ["amount"], best: { amount: "min" } }}
      />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} compare={{ fields: ["amuont"] }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} compare={{ best: { amuont: "min" } }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} compare={{ delta: ["amuont"] }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} compare={{ widgets: { amuont: { label: "" } } }} />
      <CollectionList collection={shown} review={{ fields: ["concept", "receipt.number"] }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} review={{ fields: ["conept"] }} />
      <CollectionList collection={shown} calendar={{ start: "due_on", end: "paid_on" }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} calendar={{ start: "due_date" }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} calendar={{ start: "due_on", end: "paid" }} />
      <CollectionList collection={shown} gantt={{ start: "due_on", end: "paid_on" }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} gantt={{ start: "due_on", end: "paid" }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList.Gantt<Due> detail="conept" />
      <CollectionList collection={shown} timeline={{ start: "due_on", row: "concept" }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} timeline={{ start: "due_on", row: "customer" }} />
      <CollectionList collection={shown} map={{ lat: "latitude", lng: "longitude" }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} map={{ lat: "lat", lng: "longitude" }} />
      <CollectionList collection={shown} plan={{ image: "", label: "", x: "latitude" }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} plan={{ image: "", label: "", x: "left" }} />
      <CollectionList collection={shown} yesNo={{ state: { look: "word" } }} />
      {/* @ts-expect-error — no due has it */}
      <CollectionList collection={shown} yesNo={{ stat: { look: "word" } }} />
      <EntityList entity={dueEntity} changeMany={["concept", { name: "amount", hint: "" }]} />
      {/* @ts-expect-error — no due has it */}
      <EntityList entity={dueEntity} changeMany={["conept"]} />
      {/* @ts-expect-error — no due has it */}
      <EntityList entity={dueEntity} changeMany={[{ name: "conept" }]} />
      <CollectionSearchBar collection={shown} groupable={["state"]} facets={["concept"]} />
      {/* @ts-expect-error — no due has it */}
      <CollectionSearchBar collection={shown} groupable={["stat"]} />
      {/* @ts-expect-error — no due has it */}
      <CollectionSearchBar collection={shown} facets={["conept"]} />
    </>
  );
}

/** Told whose the fields are, a part refuses one they do not have; not told, it takes any. */
export const parts = (
  <>
    <CollectionList.Queue category="whatever" />
    <CollectionList.Compare fields={["whatever"]} best={{ another: "min" }} />
    <CollectionList.Queue<Due> category="state" />
    {/* @ts-expect-error — no due has it */}
    <CollectionList.Queue<Due> category="stat" />
    {/* @ts-expect-error — no due has it */}
    <CollectionList.Compare<Due> fields={["amuont"]} />
    {/* @ts-expect-error — no due has it */}
    <CollectionList.Review<Due> fields={["amuont"]} />
    {/* @ts-expect-error — no due has it */}
    <CollectionList.Calendar<Due> start="due_date" />
    {/* @ts-expect-error — no due has it */}
    <CollectionList.Gantt<Due> start="due_date" />
    {/* @ts-expect-error — no due has it */}
    <CollectionList.Timeline<Due> row="customer" />
    {/* @ts-expect-error — no due has it */}
    <CollectionList.Map<Due> lat="lat" />
    {/* @ts-expect-error — no due has it */}
    <CollectionList.Plan<Due> x="left" />
    <EntityList.Stages<Due> field="state" measures={["amount"]} />
    {/* @ts-expect-error — no due has it */}
    <EntityList.Stages<Due> field="stat" />
    {/* @ts-expect-error — no due has it */}
    <ListScreen.Stages<Due> measures={["amuont"]} />
    {/* @ts-expect-error — no due has it */}
    <ListScreen.Metric<Due> label="" where={["stat", "=", "open"]} />
    {/* A column learns it from its cell. */}
    <ListScreen.Column name="amount" cell={({ row }: { row: Due }) => row.amount} />
    {/* @ts-expect-error — no due has it */}
    <ListScreen.Column name="amuont" cell={({ row }: { row: Due }) => row.amount} />
    <RecordScreen.Fields names={["whatever"]} controls={{ another: year }} />
    <RecordScreen.Fields<Due> controls={{ amount: year }} />
    <RecordScreen.Fields<Due>
      names={["concept", "receipt.number"]}
      controls={{ amount: (_control, { record }) => record.amount.toFixed(2) }}
    />
    {/* @ts-expect-error — no due has it */}
    <RecordScreen.Fields<Due> names={["conept"]} />
    {/* @ts-expect-error — no due has it */}
    <RecordScreen.Fields<Due> controls={{ amuont: nothing }} />
    {/* @ts-expect-error — no due has it */}
    <RecordScreen.Disclosure<Due> id="" title="" names={["conept"]} />
    <RecordScreen.Pages<Due> names={["lines"]} />
    {/* @ts-expect-error — no due has it */}
    <RecordScreen.Pages<Due> names={["line"]} />
    {/* @ts-expect-error — no due has it */}
    <RecordScreen.Stages<Due> field="stat" />
    {/* @ts-expect-error — no due has it */}
    <RecordScreen.NextStage<Due> field="stat" />
    <Wizard.Step<Due> id="" title="" fields={["concept"]} />
    {/* @ts-expect-error — no due has it */}
    <Wizard.Step<Due> id="" title="" fields={["conept"]} />
  </>
);

export function Ways({ one }: { one: Due }) {
  return (
    <>
      <NextStageTag of={dues} record={one} field="state" />
      {/* @ts-expect-error — no due has it */}
      <NextStageTag of={dues} record={one} field="stat" />
    </>
  );
}

/** What is said of each value of a choice — its colour, whether it is a stage — names one it has. */
presented(dues, {
  tones: { state: { paid: "good" }, priority: { high: "bad" } },
  exits: ["paid"],
});
// @ts-expect-error — no state of a due
presented(dues, { tones: { state: { piad: "good" } } });
// @ts-expect-error — no priority of a due
presented(dues, { tones: { priority: { paid: "good" } } });
// @ts-expect-error — no state of a due
presented(dues, { exits: ["piad"] });

export function Choices({ one }: { one: Due }) {
  return (
    <>
      <CollectionList.Stages only={["whatever"]} />
      <CollectionList.Stages<Due> only={["open"]} />
      {/* @ts-expect-error — no state of a due */}
      <CollectionList.Stages<Due> only={["opne"]} />
      <CollectionList.Stages<Due> field="priority" exits={["low"]} />
      {/* @ts-expect-error — no priority of a due */}
      <CollectionList.Stages<Due> field="priority" exits={["open"]} />
      {/* @ts-expect-error — no state of a due */}
      <RecordScreen.Stages<Due> exits={["piad"]} />
      {/* @ts-expect-error — no state of a due */}
      <RecordScreen.NextStage<Due> only={["opne"]} />
      <NextStageTag of={dues} record={one} only={["open"]} />
      {/* @ts-expect-error — no state of a due */}
      <NextStageTag of={dues} record={one} only={["opne"]} />
      <Action<Due> id="" label="" when={["state", "=", "open"]} run={nothing} />
      {/* @ts-expect-error — no due has it */}
      <Action<Due> id="" label="" when={["stat", "=", "open"]} run={nothing} />
    </>
  );
}

/** Over any record with a state, nobody knows yet which ones there are. */
export function Staged<T extends { id: string; state: string }>({
  of,
  one,
}: {
  of: CollectionDefinition<T>;
  one: T;
}) {
  return (
    <>
      <CollectionList.Stages<T> field="state" only={["open"]} />
      {/* @ts-expect-error — not every one of them has it */}
      <CollectionList.Stages<T> field="amount" />
      <NextStageTag of={of} record={one} exits={["cancelled"]} />
    </>
  );
}

/** What is asked before a command runs is something it takes. */
export function Asks({ id }: { id: string }) {
  const { commands } = useRecord(due, id);
  const shown = useCollection(dues);
  const chosen = useSelection(shown).selection;
  const { remind } = shown.commands;
  const { settle, close } = due.commands;
  const methods = [{ value: "cash", label: "Cash" }];
  return (
    <>
      <CommandButton command={commands.settle} label="" ask={["method", "amount"]} />
      <CommandButton
        command={commands.settle}
        label=""
        ask={[{ name: "method", choices: methods }]}
      />
      {/* @ts-expect-error — it takes no such thing */}
      <CommandButton command={commands.settle} label="" ask={["methodd"]} />
      {/* @ts-expect-error — it takes no such thing */}
      <CommandButton command={commands.settle} label="" ask={[{ name: "methodd" }]} />
      {/* @ts-expect-error — it takes no such thing */}
      <CommandButton command={settle} id={id} definition={due} label="" ask={["amuont"]} />
      <CommandButton command={remind} chosen={chosen} label="" ask={["text"]} />
      {/* @ts-expect-error — it takes no such thing */}
      <CommandButton command={remind} chosen={chosen} label="" ask={["texto"]} />
      <CommandButton definition={due} command={settle} id={id} label="" ask={["method"]} />
      {/* @ts-expect-error — it takes no such thing */}
      <CommandButton definition={due} command={settle} id={id} label="" ask={["methodd"]} />
      <Action id="" label="" command={settle} ask={["method"]} />
      {/* @ts-expect-error — it takes no such thing */}
      <Action id="" label="" command={settle} ask={["methodd"]} />
      {/* @ts-expect-error — it takes no such thing */}
      <Action id="" label="" command={settle} ask={[{ name: "methodd" }]} />
      <Action id="" label="" command={settle} body={{ method: "cash" }} />
      <Action
        id=""
        label=""
        command={settle}
        body={({ state }: Due) => ({ method: state })}
      />
      <Action id="" label="" command={settle} body={{ amount: 50 }} ask={["method"]} />
      <Action id="" label="" command={close} />
      {/* @ts-expect-error — by what method is neither said nor asked */}
      <Action id="" label="" command={settle} />
      {/* @ts-expect-error — by what method is neither said nor asked */}
      <Action id="" label="" command={settle} body={{ amount: 50 }} />
      {/* @ts-expect-error — it takes no such thing */}
      <Action id="" label="" command={settle} body={{ methodd: "cash" }} />
      {/* @ts-expect-error — it takes no such thing */}
      <Action id="" label="" command={settle} body={() => ({ methodd: "cash" })} />
      {/* @ts-expect-error — by what method is neither said nor asked */}
      <CommandButton definition={due} command={settle} id={id} label="" />
      <CollectionList
        collection={shown}
        record={due}
        commands={[
          { command: settle, label: "", icon: Check, body: { method: "cash" } },
          {
            command: settle,
            label: "",
            icon: Check,
            body: ({ state }) => ({ method: state }),
          },
          { command: close, label: "", icon: Check },
          // @ts-expect-error — by what method is not said
          { command: settle, label: "", icon: Check },
        ]}
      />
    </>
  );
}

/** What is said of the lines names what a line holds: its columns, its cells, what it is chosen from. */
function Stepper({ line, setLine }: LineControl<Line>) {
  const quantity = (line.quantity ?? 0) + 1;
  return <button type="button" onClick={() => setLine({ ...line, quantity })} />;
}
export const byHand: LinesLook<Line> = {
  columns: ["sku", "quantity"],
  controls: { quantity: Stepper },
  extra: [{ id: "delivery", header: "", cell: (line) => line.sku ?? "" }],
};
export function Lines({ shown }: { shown: RecordReading<Due> }) {
  return (
    <>
      <RecordField record={shown} name="lines" lines={byHand} />
      <RecordField
        record={shown}
        name="lines"
        lines={{ cells: { sku: (line) => line.sku } }}
      />
      {/* @ts-expect-error — no line has it */}
      <RecordField record={shown} name="lines" lines={{ columns: ["skuu"] }} />
      {/* @ts-expect-error — no line has it */}
      <RecordField record={shown} name="lines" lines={{ cells: { skuu: nothing } }} />
      {/* @ts-expect-error — no line has it */}
      <RecordField record={shown} name="lines" lines={{ controls: { amount: nothing } }} />
      {/* @ts-expect-error — no line has it */}
      <RecordField record={shown} name="lines" lines={{ from: { skuu: dues } }} />
      {/* @ts-expect-error — no line has it */}
      <RecordField record={shown} name="lines" lines={{ addMany: "product" }} />
      <RecordField record={shown} name="payments" list={{ columns: ["method"] }} />
      {/* @ts-expect-error — no payment has it */}
      <RecordField record={shown} name="payments" list={{ columns: ["methodd"] }} />
      <RecordLinesEditor record={shown} name="lines" lines={[]} look={byHand} />
      {/* @ts-expect-error — no due has it */}
      <RecordLinesEditor record={shown} name="line" lines={[]} look={byHand} />
    </>
  );
}

/** And a list with a name of its own, in what it lets be grouped by. */
defineList(dueEntity, { id: "open", title: "Open", groupable: ["state"] });
// @ts-expect-error — no due has it
defineList(dueEntity, { id: "lost", title: "Lost", groupable: ["stat"] });

test("the faces, the parts, what a command asks for and the lines name their fields", () =>
  undefined);
