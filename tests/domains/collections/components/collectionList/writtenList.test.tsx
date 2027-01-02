import assert from "node:assert/strict";

import type { AnyRecord } from "@sincpro/criteria";
import {
  Action,
  CollectionList,
  type CollectionListProps,
  useCollection,
} from "@sincpro/web-framework";
import {
  askedByFaces,
  readCollectionList,
} from "@sincpro/web-framework/domains/collections/components/collectionList/written";
import { kindsIn, topOf } from "@sincpro/web-framework/domains/common/services/parts";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

const remind = <Action id="remind" label="Remind" run={() => Promise.resolve()} />;

/** The parts at the top of what is drawn, by name. */
const drawn = (children: ReactNode, offered: readonly string[] = []) =>
  topOf(readCollectionList(children).treeOf(offered)).map((one) =>
    (one.type as { displayName?: string }).displayName?.replace("CollectionList.", ""),
  );

const DEFAULT = ["Bar", "Faces", "Rows", "Notices"];

test("a list that writes nothing is the default: the bar, the faces it offers, the notices", () => {
  assert.deepEqual(drawn(undefined), DEFAULT);
  // A narrow one is drawn as rows, asked for or not.
  assert.deepEqual(drawn(undefined, ["table", "rows"]), ["Bar", "Faces", "Notices"]);
  assert.equal(readCollectionList(undefined).faces, undefined);
});

test("one whose only part is under a condition that does not hold is the default too", () => {
  assert.deepEqual(drawn(false), DEFAULT);
  assert.deepEqual(drawn([null, false, undefined]), DEFAULT);
});

test("actions, columns and figures written alone add to the default", () => {
  assert.deepEqual(
    drawn(
      <>
        <CollectionList.RowActions>{remind}</CollectionList.RowActions>
        <CollectionList.Column name="number" cell={() => null} />
      </>,
    ),
    DEFAULT,
  );
  const withFigure = <CollectionList.Metric label="Late" />;
  assert.deepEqual(drawn(withFigure), [...DEFAULT, "Metrics"]);
  assert.deepEqual(drawn(<CollectionList.Metrics>{withFigure}</CollectionList.Metrics>), [
    ...DEFAULT,
    "Metrics",
  ]);
});

test("anything else is the whole tree: the faces offered are the ones written, and rows", () => {
  const written = (
    <>
      <CollectionList.Bar />
      <CollectionList.Board />
      <CollectionList.Table />
      <CollectionList.RowActions>{remind}</CollectionList.RowActions>
    </>
  );
  assert.deepEqual(readCollectionList(written).faces, ["board", "table"]);
  assert.deepEqual(drawn(written), ["Bar", "Board", "Table", "RowActions", "Rows"]);
  const alone = readCollectionList(<CollectionList.Rows />);
  assert.deepEqual(kindsIn(alone.treeOf(["rows"])), ["rows"]);
});

/** What is drawn of a list, in the order it is read: its blocks, its figures and its row. */
function orderOf(tree: ReactNode): string[] {
  const Dues = () => (
    <CollectionList collection={useCollection([{ concept: "«row»" }])}>{tree}</CollectionList>
  );
  const said = [...renderToString(<Dues />).matchAll(/«[a-z]+»/g)].map(([one]) => one);
  return [...new Set(said)];
}

test("a block of one's own is drawn where it is written: over the rows, or under them", () => {
  const order = orderOf(
    <>
      <CollectionList.Bar />
      <p>«first»</p>
      <CollectionList.Metrics>«figures»</CollectionList.Metrics>
      <>
        <p>«second»</p>
      </>
      <CollectionList.Table />
      <p>«last»</p>
      <CollectionList.Rows />
    </>,
  );
  assert.deepEqual(order, ["«first»", "«figures»", "«second»", "«row»", "«last»"]);
});

test("with no face written, what is written goes over the rows", () => {
  assert.deepEqual(orderOf(<p>«mine»</p>), ["«mine»", "«row»"]);
});

test("each action is collected where it acts from", () => {
  const { actions } = readCollectionList(
    <>
      <CollectionList.SelectionActions>{remind}</CollectionList.SelectionActions>
      <CollectionList.Bar>
        <CollectionList.Actions>{remind}</CollectionList.Actions>
      </CollectionList.Bar>
    </>,
  );
  assert.equal(actions.rows, null);
  assert.equal(topOf(actions.selection).length, 1);
  assert.equal(topOf(actions.screen).length, 1);
});

/** What the list ends up asking of its faces. */
const asked = (props: Partial<CollectionListProps<AnyRecord>>, children: ReactNode) =>
  askedByFaces(props as CollectionListProps<AnyRecord>, children);

test("a face written as a part adds to what the root asked of it, and wins where both speak", () => {
  const { calendar, queue } = asked(
    { calendar: { start: "issued_on", end: "issued_on" }, queue: { category: "state" } },
    <>
      <CollectionList.Calendar end="due_on" />
      <CollectionList.Queue numbered />
    </>,
  );
  assert.deepEqual(calendar, { start: "issued_on", end: "due_on" });
  assert.deepEqual(queue, { category: "state", numbered: true });
});

test("what a part leaves undefined is not said", () => {
  const { gantt } = asked(
    { gantt: { start: "issued_on", end: "due_on" } },
    <CollectionList.Gantt start={undefined} />,
  );
  assert.deepEqual(gantt, { start: "issued_on", end: "due_on" });
});

test("a face that says how it opens and not what places a record in it is not asked for", () => {
  assert.equal(asked({}, <CollectionList.Timeline end="due_on" />).timeline, undefined);
  assert.deepEqual(asked({}, <CollectionList.Calendar start="due_on" />).calendar, {
    start: "due_on",
  });
});

test("a face asked for with its defaults takes what its part says", () => {
  assert.deepEqual(asked({ review: true }, <CollectionList.Review />).review, {});
  assert.equal(asked({ review: true }, <CollectionList.Bar />).review, true);
});
