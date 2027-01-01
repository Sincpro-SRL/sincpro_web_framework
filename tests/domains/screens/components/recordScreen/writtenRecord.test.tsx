import assert from "node:assert/strict";

import { Action, RecordScreen } from "@sincpro/web-framework";
import { topOf } from "@sincpro/web-framework/domains/common/services/parts";
import { readRecordScreen } from "@sincpro/web-framework/domains/screens/components/recordScreen/written";
import type { ReactElement, ReactNode } from "react";
import { test } from "vitest";

const remind = <Action id="remind" label="Remind" run={() => Promise.resolve()} />;
const Totals = () => <p>Totals</p>;

const nameOf = ({ type }: ReactElement) =>
  (type as { displayName?: string }).displayName?.replace("RecordScreen.", "") ??
  (type as { name?: string }).name;
const childrenOf = (one: ReactElement) => (one.props as { children?: ReactNode }).children;

/** The parts at the top of what is drawn, by name. */
const drawn = (children: ReactNode) => topOf(readRecordScreen(children).tree).map(nameOf);

/** What the rail of the tree drawn holds, by name. */
const railOf = (children: ReactNode) => {
  const rail = topOf(readRecordScreen(children).tree).find((one) => nameOf(one) === "Rail");
  return rail === undefined ? undefined : topOf(childrenOf(rail)).map(nameOf);
};

const DEFAULT = ["Rail", "Paper", "Activity"];

test("a screen that writes nothing is the default", () => {
  assert.deepEqual(drawn(undefined), DEFAULT);
  assert.equal(readRecordScreen(undefined).drawsAdded, true);
  assert.equal(readRecordScreen(undefined).actions, null);
});

test("one whose only part is under a condition that does not hold is the default too", () => {
  assert.deepEqual(drawn(false), DEFAULT);
  assert.deepEqual(drawn([null, false]), DEFAULT);
});

test("actions, notices and the way written alone add to the default", () => {
  const written = readRecordScreen(
    <>
      <RecordScreen.Actions>{remind}</RecordScreen.Actions>
      <RecordScreen.Notice tone="warn">It is late</RecordScreen.Notice>
      <RecordScreen.Stages field="state" />
    </>,
  );
  assert.deepEqual(topOf(written.tree).map(nameOf), ["Notice", ...DEFAULT]);
  assert.deepEqual(written.staged, { field: "state" });
  assert.deepEqual(written.asked, { field: "state" });
  assert.equal(topOf(written.actions).length, 1);
});

test("anything else is the whole tree, and its actions are collected from it", () => {
  const written = readRecordScreen(
    <>
      <RecordScreen.Actions>{remind}</RecordScreen.Actions>
      <RecordScreen.Paper>
        <Totals />
      </RecordScreen.Paper>
    </>,
  );
  assert.deepEqual(topOf(written.tree).map(nameOf), ["Paper"]);
  assert.equal(topOf(written.actions).length, 1);
  assert.equal(written.drawsAdded, false, "nothing draws what other contexts add");
});

test("what other contexts add is drawn by a paper with its default content, or by `Added`", () => {
  assert.equal(readRecordScreen(<RecordScreen.Paper />).drawsAdded, true);
  assert.equal(
    readRecordScreen(
      <RecordScreen.Paper>
        <RecordScreen.Added />
      </RecordScreen.Paper>,
    ).drawsAdded,
    true,
  );
});

test("the way written at the top goes in the rail", () => {
  const way = <RecordScreen.Stages field="state" />;
  // No rail written: it brings one.
  assert.deepEqual(
    railOf(
      <>
        {way}
        <RecordScreen.Paper />
      </>,
    ),
    ["Stages"],
  );
  // A rail with its default content draws it already.
  assert.deepEqual(
    railOf(
      <>
        {way}
        <RecordScreen.Rail />
        <RecordScreen.Paper />
      </>,
    ),
    [],
  );
  // One written by hand gets it after what it wrote…
  assert.deepEqual(
    railOf(
      <>
        {way}
        <RecordScreen.Rail>
          <RecordScreen.Crumbs />
        </RecordScreen.Rail>
      </>,
    ),
    ["Crumbs", "Stages"],
  );
  // …unless it said where.
  assert.deepEqual(
    railOf(
      <>
        {way}
        <RecordScreen.Rail>
          <RecordScreen.Stages field="state" />
          <RecordScreen.Crumbs />
        </RecordScreen.Rail>
      </>,
    ),
    ["Stages", "Crumbs"],
  );
});

test("a paper written by hand asks for the next stage only where it writes it", () => {
  const way = <RecordScreen.Stages field="state" />;
  const byHand = (inside: ReactNode) =>
    readRecordScreen(
      <>
        {way}
        <RecordScreen.Paper>{inside}</RecordScreen.Paper>
      </>,
    ).asked;
  assert.equal(byHand(<RecordScreen.Fields />), undefined);
  assert.deepEqual(byHand(<RecordScreen.NextStage field="state" />), { field: "state" });
});
