import assert from "node:assert/strict";

import {
  CollectionList,
  defineCollection,
  defineEntity,
  defineMeta,
  EntityList,
  field,
  GlobalContext,
  type RecordOf,
  useCollection,
  useScreenCollection,
} from "@sincpro/web-framework";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

/** A block reads the list around it, which is the one it asks for or none. */

const dueMeta = defineMeta({
  aggregate: "Due",
  identity: "id",
  fields: { id: field.text({ label: "Number" }), concept: field.text({ label: "Concept" }) },
});
type Due = RecordOf<typeof dueMeta>;

const DUES: readonly Due[] = [{ id: "C-09", concept: "September" }];
const dues = defineCollection({ meta: dueMeta, rows: DUES });
const dueEntity = defineEntity({ name: "Due", boundedContext: "payments", collection: dues });
const refunds = defineCollection<{ id: string; reason: string }>({
  name: "Refund",
  rows: [],
});

const drawn = (list: ReactNode) =>
  renderToString(<GlobalContext language="en">{list}</GlobalContext>);

const Dues = ({ children }: { children: ReactNode }) => (
  <CollectionList collection={useCollection(dues)}>{children}</CollectionList>
);

test("a block written for a collection works where an entity gave it a name, and the other way round", () => {
  const ByCollection = () => <p>{useScreenCollection(dues).rows[0]?.concept}</p>;
  const ByEntity = () => <p>{useScreenCollection(dueEntity).rows[0]?.concept}</p>;
  for (const Block of [ByCollection, ByEntity]) {
    assert.match(drawn(<Dues children={<Block />} />), /<p>September<\/p>/);
    assert.match(
      drawn(
        <EntityList entity={dueEntity}>
          <Block />
        </EntityList>,
      ),
      /<p>September<\/p>/,
    );
  }
});

test("asked for another one, it says which is around instead of handing its rows", () => {
  const Refunds = () => <p>{useScreenCollection(refunds).rows.length}</p>;
  assert.throws(
    () =>
      drawn(
        <EntityList entity={dueEntity}>
          <Refunds />
        </EntityList>,
      ),
    /useScreenCollection\("collection:\d+"\) is read inside its list: the one around is of "payments:due"/,
  );
});

test("rows in hand, which nobody defined, are asked by their type", () => {
  const Concepts = () => <p>{useScreenCollection<Due>().rows[0]?.concept}</p>;
  const InHand = () => (
    <CollectionList collection={useCollection(DUES)}>
      <Concepts />
    </CollectionList>
  );
  assert.match(drawn(<InHand />), /<p>September<\/p>/);
});
