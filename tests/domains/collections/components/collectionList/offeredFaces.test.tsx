import assert from "node:assert/strict";

import { type CollectionFace, CollectionList, useCollection } from "@sincpro/web-framework";
import {
  configuredFaces,
  offeredFaces,
} from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { LayoutGrid } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

/** Which ways of looking at the set a list offers, in which order, and which one it opens on. */

type Due = { concept: string };

const gallery: CollectionFace<Due> = {
  id: "gallery",
  label: "Gallery",
  icon: LayoutGrid,
  render: ({ items }) => items.map(({ concept }) => <p key={concept}>«gallery» {concept}</p>),
};

/** What nobody said, but for what a test says. */
const offered = (said: Partial<Parameters<typeof offeredFaces<Due>>[0]> = {}) => {
  const { ids, first } = offeredFaces<Due>({
    asked: undefined,
    written: undefined,
    looked: undefined,
    configured: [],
    embedded: false,
    ...said,
  });
  return { ids, first };
};

test("with nobody saying which, the ones the columns make and the ones configured", () => {
  const configured = configuredFaces({ calendar: { start: "due_on" }, pivot: undefined });
  assert.deepEqual(configured, ["calendar"]);
  assert.deepEqual(offered({ configured }), {
    ids: ["table", "rows", "sheet", "board", "calendar"],
    first: "table",
  });
  assert.deepEqual(offered({ configured, embedded: true }), {
    ids: ["table"],
    first: "table",
  });
});

test("the ones the screen asks for, in its order, its own among the built-in ones", () => {
  assert.deepEqual(offered({ looked: ["board"] }), { ids: ["board"], first: "board" });
  assert.deepEqual(offered({ looked: ["board"], asked: [gallery, "table"] }), {
    ids: ["gallery", "table"],
    first: "gallery",
  });
});

test("a tree offers the ones it writes, and where it says `Faces` the ones asked for", () => {
  const written = ["table", "board"];
  assert.deepEqual(offered({ looked: ["sheet"], written }), { ids: written, first: "table" });
  assert.deepEqual(offered({ asked: ["board", "sheet"], written }), {
    ids: written,
    first: "board",
  });
  const withTheRest = ["table", "every-face"];
  assert.deepEqual(offered({ asked: [gallery, "table"], written: withTheRest }), {
    ids: ["table", "gallery"],
    first: "gallery",
  });
  assert.deepEqual(offered({ written: [] }), { ids: [], first: "rows" });
});

/** What is drawn of it, in the order it is read. */
function orderOf(
  faces: ComponentProps<typeof CollectionList<Due>>["faces"],
  tree?: ReactNode,
): string[] {
  const Dues = () => (
    <CollectionList collection={useCollection<Due>([{ concept: "January" }])} faces={faces}>
      {tree}
    </CollectionList>
  );
  return [...renderToString(<Dues />).matchAll(/«[a-z]+»|<table/g)].map(([one]) => one);
}

test("one of the screen's own is drawn from the same set, alone or where the tree says", () => {
  assert.deepEqual(orderOf([gallery, "table"]), ["«gallery»"]);
  assert.deepEqual(orderOf(["table", gallery]), ["<table"]);
  assert.deepEqual(
    orderOf(
      [gallery, "table"],
      <>
        <CollectionList.Bar />
        <p>«over»</p>
        <CollectionList.Faces />
        <p>«under»</p>
      </>,
    ),
    ["«over»", "«gallery»", "«under»"],
  );
});
