import assert from "node:assert/strict";

import type { AnyRecord } from "@sincpro/criteria";
import { Action, EntityList, type EntityListProps } from "@sincpro/web-framework";
import { kindsIn, topOf } from "@sincpro/web-framework/domains/common/services/parts";
import {
  askedByFaces,
  readEntityList,
} from "@sincpro/web-framework/domains/lists/components/entityList/written";
import type { ReactNode } from "react";
import { test } from "vitest";

const remind = <Action id="remind" label="Remind" run={() => Promise.resolve()} />;

/** The parts at the top of what is drawn, by name. */
const drawn = (children: ReactNode, offered: readonly string[] = ["table", "board"]) =>
  topOf(readEntityList(children).treeOf(offered)).map((one) =>
    (one.type as { displayName?: string }).displayName?.replace("EntityList.", ""),
  );

const DEFAULT = ["Bar", "Table", "Rows", "Board", "Faces", "Notices"];

test("a list that writes nothing is the default, with every face it offers", () => {
  assert.deepEqual(drawn(undefined), DEFAULT);
  assert.equal(readEntityList(undefined).views, undefined);
});

test("one whose only part is under a condition that does not hold is the default too", () => {
  assert.deepEqual(drawn(false), DEFAULT);
  assert.deepEqual(drawn([null, false, undefined]), DEFAULT);
});

test("actions, columns and figures written alone add to the default", () => {
  assert.deepEqual(
    drawn(
      <>
        <EntityList.RowActions>{remind}</EntityList.RowActions>
        <EntityList.Column name="number" cell={() => null} />
      </>,
    ),
    DEFAULT,
  );
  const withFigure = <EntityList.Metric label="Late" />;
  assert.deepEqual(drawn(withFigure), [...DEFAULT, "Metrics"]);
  assert.deepEqual(drawn(<EntityList.Metrics>{withFigure}</EntityList.Metrics>), [
    ...DEFAULT,
    "Metrics",
  ]);
});

test("anything else is the whole tree: the faces offered are the ones written, and rows", () => {
  const written = (
    <>
      <EntityList.Bar />
      <EntityList.Board />
      <EntityList.Table />
      <EntityList.RowActions>{remind}</EntityList.RowActions>
    </>
  );
  assert.deepEqual(readEntityList(written).views, ["board", "table"]);
  assert.deepEqual(drawn(written), ["Bar", "Board", "Table", "RowActions", "Rows"]);
  assert.deepEqual(kindsIn(readEntityList(<EntityList.Rows />).treeOf([])), ["rows"]);
});

test("each action is collected where it acts from", () => {
  const { actions } = readEntityList(
    <>
      <EntityList.SelectionActions>{remind}</EntityList.SelectionActions>
      <EntityList.Bar>
        <EntityList.Actions>{remind}</EntityList.Actions>
      </EntityList.Bar>
    </>,
  );
  assert.equal(actions.rows, null);
  assert.equal(topOf(actions.selection).length, 1);
  assert.equal(topOf(actions.screen).length, 1);
});

/** What the list ends up asking of its faces. */
const asked = (props: Partial<EntityListProps<AnyRecord>>, children: ReactNode) =>
  askedByFaces(props as EntityListProps<AnyRecord>, children);

test("a face written as a part adds to what the root asked of it, and wins where both speak", () => {
  const { calendar, queue } = asked(
    { calendar: { start: "issued_on", end: "issued_on" }, queue: { category: "state" } },
    <>
      <EntityList.Calendar end="due_on" />
      <EntityList.Queue numbered />
    </>,
  );
  assert.deepEqual(calendar, { start: "issued_on", end: "due_on" });
  assert.deepEqual(queue, { category: "state", numbered: true });
});

test("what a part leaves undefined is not said", () => {
  const { gantt } = asked(
    { gantt: { start: "issued_on", end: "due_on" } },
    <EntityList.Gantt start={undefined} />,
  );
  assert.deepEqual(gantt, { start: "issued_on", end: "due_on" });
});

test("a face that says how it opens and not what places a record in it is not asked for", () => {
  assert.equal(asked({}, <EntityList.Timeline end="due_on" />).timeline, undefined);
  assert.deepEqual(asked({}, <EntityList.Calendar start="due_on" />).calendar, {
    start: "due_on",
  });
});

test("a face asked for with its defaults takes what its part says", () => {
  assert.deepEqual(asked({ review: true }, <EntityList.Review />).review, {});
  assert.equal(asked({ review: true }, <EntityList.Bar />).review, true);
});
