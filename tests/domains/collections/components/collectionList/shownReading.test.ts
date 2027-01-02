import assert from "node:assert/strict";

import type { AnyRecord } from "@sincpro/criteria";
import type { Collection, Groups } from "@sincpro/web-framework";
import {
  listStateOf,
  type ShownReading,
  shownReadingOf,
} from "@sincpro/web-framework/domains/collections/components/collectionList/shown";
import { pivotOf } from "@sincpro/web-framework/domains/collections/services/pivot";
import type { FoldedPivotReading } from "@sincpro/web-framework/domains/collections/services/useFoldedPivot";
import { test } from "vitest";

import { facturaMeta } from "../../../../../stories/support/ventas";

const reload = (what: string) => {
  const ask = () => undefined;
  return Object.defineProperty(ask, "name", { value: what });
};

const collection = (more: Partial<Collection<AnyRecord>> = {}) =>
  ({
    status: "ready",
    rows: [{ id: "F-1" }],
    viewport: undefined,
    error: null,
    meta: facturaMeta,
    reload: reload("collection"),
    ...more,
  }) as Collection<AnyRecord>;

const groups = (more: Partial<Groups<AnyRecord>> = {}) =>
  ({
    status: "ready",
    buckets: [{ value: "paid" }],
    error: null,
    reload: reload("groups"),
    ...more,
  }) as Groups<AnyRecord>;

const crossed = (values: readonly string[]) => {
  const rows = values.map((value) => {
    const total = { field: "state", value, count: 1, criteria: {} };
    return { key: value, path: [total], names: [value], total, isSubtotal: false };
  });
  const levels = { rows: [{ field: "state" }], columns: [{ field: "payment" }] };
  const answered = { rows, columns: [], levels, rowsCount: rows.length, figures: [] };
  const total = { field: "", value: null, count: rows.length, criteria: {} };
  return pivotOf(
    { ...answered, cellOf: () => undefined, total },
    { meta: facturaMeta, locale: "es" },
  ).pivot;
};

type Crossing = Pick<FoldedPivotReading, "status" | "error" | "reload" | "pivot">;
const crossing = (more: Partial<Crossing> = {}): Crossing => ({
  status: "ready",
  error: null,
  reload: reload("crossing"),
  pivot: crossed(["paid"]),
  ...more,
});

const asked = (reading: ShownReading) => reading.reload.name;

test("what is on screen is what is asked again: the crossing, the groups, the rows", () => {
  const all = { collection: collection(), groups: groups(), crossing: crossing() };
  assert.equal(asked(shownReadingOf(all)), "crossing");
  assert.equal(asked(shownReadingOf({ ...all, crossing: null })), "groups");
  assert.equal(asked(shownReadingOf({ ...all, crossing: null, groups: null })), "collection");
  // Without the model nothing can be crossed: what refused it is the collection's to say.
  const unread = collection({ meta: null, status: "failed", error: new Error("no") });
  assert.equal(
    asked(shownReadingOf({ ...all, collection: unread, groups: null })),
    "collection",
  );
});

test("a crossing not asked yet is one being read, never an empty one", () => {
  const first = shownReadingOf({
    collection: collection(),
    groups: null,
    crossing: crossing({ status: "idle", pivot: crossed([]) }),
  });
  assert.deepEqual(
    [listStateOf(first).loading, listStateOf(first).refreshing],
    [true, false],
  );
});

test("a collection nobody asked yet is one being read: a page drawn on a server does not say it is empty", () => {
  const unasked = shownReadingOf({
    collection: collection({ status: "idle", rows: [] }),
    groups: null,
    crossing: null,
  });
  assert.equal(listStateOf(unasked).loading, true);
});

test("the skeleton is of the first reading; what is in hand stays while it is asked again", () => {
  const stateOf = (reading: Partial<ShownReading>) =>
    listStateOf({
      status: "loading",
      isEmpty: true,
      error: null,
      reload: reload("rows"),
      ...reading,
    });
  assert.deepEqual(
    [stateOf({}), stateOf({ isEmpty: false })].map(({ loading, refreshing }) => [
      loading,
      refreshing,
    ]),
    [
      [true, false],
      [false, true],
    ],
  );
  // Its next page is not the set read again.
  assert.equal(stateOf({ status: "loadingMore", isEmpty: false }).refreshing, false);
  // Rows far down a windowed list are in hand though none of them is.
  const windowed = collection({ status: "loading", rows: [], viewport: {} as never });
  assert.equal(
    listStateOf(shownReadingOf({ collection: windowed, groups: null, crossing: null }))
      .loading,
    false,
  );
});
