import assert from "node:assert/strict";

import type { ResourceRef, WorkspaceApi } from "@sincpro/web-composer";
import {
  type CollectionListProps,
  defineCollection,
  defineEntity,
  defineList,
  defineRecord,
  type EntityListProps,
  GlobalContext,
  useCollection,
  useEntityList,
} from "@sincpro/web-framework";
import { viewsOf } from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

/** What an entity says by itself of its list: each one is the screen's to say another way. */

type Due = { id: string; concept: string };
const DUE: Due = { id: "d-1", concept: "January" };

const dues = defineCollection<Due>({ rows: [DUE] });
const due = defineRecord<Due>({
  get: async () => DUE,
  create: async () => DUE,
  save: async () => DUE,
});
const dueEntity = defineEntity<Due>({
  name: "Due",
  boundedContext: "payments",
  collection: dues,
  record: due,
});
const openDues = defineList(dueEntity, {
  id: "open",
  title: "Open",
  views: ["board", "table"],
});

/** The workspace a list is a view of: what it asks for, and what it is told. */
function workspace(params: Record<string, string> = {}) {
  const heard: { answered: unknown[]; chosen: unknown[]; opened: ResourceRef[] } = {
    answered: [],
    chosen: [],
    opened: [],
  };
  const api = {
    self: { ...dueEntity.listRef({ all: [] }), params },
    choosing: null,
    over: null,
    crumbs: () => [],
    context: { subscribe: () => () => undefined },
    layout: { phone: () => false, subscribe: () => () => undefined },
    open: (ref: ResourceRef) => heard.opened.push(ref),
    answer: (given: unknown) => heard.answered.push(given),
    select: (refs: unknown) => heard.chosen.push(refs),
  } as unknown as WorkspaceApi;
  return { api, heard };
}

/** What its `CollectionList` is told. */
function told(asked: Partial<EntityListProps<Due>> = {}): CollectionListProps<Due> {
  let props: CollectionListProps<Due> | undefined;
  function Screen() {
    const { entity = dueEntity, ...list } = asked;
    const collection = useCollection(dueEntity.collection);
    props = useEntityList<Due>({ ...list, entity, collection });
    return null;
  }
  renderToString(
    <GlobalContext language="en">
      <Screen />
    </GlobalContext>,
  );
  assert.ok(props);
  return props;
}

/** Checked by the compiler: `EntityList` takes every property a `CollectionList` does. */
type Hidden = Exclude<keyof CollectionListProps<Due>, keyof EntityListProps<Due>>;
export const HIDES_NONE: [Hidden] extends [never] ? true : Hidden = true;

test("whatever the entity says by itself is the screen's when the screen says it", () => {
  const { api } = workspace();
  const mine: Partial<EntityListProps<Due>> = {
    record: due,
    title: "Mine",
    trash: true,
    searchText: "January",
    createLabel: "A due of mine",
    openTargets: ["peek"],
    nameCell: (_row, name) => name,
    onCreate: () => undefined,
    onOpen: () => undefined,
    onOpenIn: () => undefined,
    onOpenGroup: () => undefined,
    onChoose: () => undefined,
    onChooseMany: () => undefined,
  };
  for (const name of Object.keys(mine) as (keyof CollectionListProps<Due>)[]) {
    const said = mine[name];
    assert.notEqual(
      told({ api })[name],
      said,
      `${name} is the entity's until somebody says it`,
    );
    assert.equal(told({ api, [name]: said })[name], said, name);
  }
  assert.equal(told({ api, create: false, onCreate: mine.onCreate }).onCreate, undefined);
});

test("opened to choose, a press answers whoever asked, whatever it opens while browsing", () => {
  const { api, heard } = workspace({ pick: "1" });
  const list = told({ api, onOpen: () => assert.fail("it opened instead of answering") });
  list.onChoose?.(DUE);
  assert.deepEqual(heard.answered, [dueEntity.ref("d-1")]);
  assert.equal(list.onCreate, undefined, "and it starts nothing");
  assert.equal(list.savedViews, undefined);
});

test("what is chosen is told to the workspace and to the screen", () => {
  const { api, heard } = workspace();
  const seen: (readonly string[])[] = [];
  told({ api, onSelect: (keys) => seen.push(keys) }).onSelect?.(["d-1"]);
  assert.deepEqual(heard.chosen, [[dueEntity.ref("d-1")]]);
  assert.deepEqual(seen, [["d-1"]]);
});

test("the views a person keeps are under the key of what is listed", () => {
  const ofPurchases = defineEntity<Due>({
    name: "Due",
    boundedContext: "purchases",
    collection: dues,
  });
  assert.equal(told().savedViews, "payments:due");
  assert.equal(told({ entity: ofPurchases }).savedViews, "purchases:due");
  assert.equal(told({ entity: openDues, recent: true }).recent, "payments:due-open");
  assert.equal(told({ embedded: true }).savedViews, undefined, "inside a record, none");
  assert.equal(told({ embedded: true, savedViews: "lines" }).savedViews, "lines");
  assert.equal(told({ savedViews: false }).savedViews, undefined);
});

test("a named list offers its faces until the screen or its tree names others", () => {
  const { look } = told({ entity: openDues });
  assert.deepEqual(look?.views, ["board", "table"]);
  assert.deepEqual(told({ entity: openDues, look: { views: ["table"] } }).look?.views, [
    "table",
  ]);
  const faces = { looked: look?.views, asked: undefined, configured: [], embedded: false };
  assert.deepEqual(viewsOf({ ...faces, written: undefined }), ["board", "table"]);
  assert.deepEqual(viewsOf({ ...faces, written: ["sheet"] }), ["sheet"]);
  assert.deepEqual(viewsOf({ ...faces, written: ["sheet"], asked: ["rows"] }), ["rows"]);
});
