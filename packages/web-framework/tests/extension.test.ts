import assert from "node:assert/strict";

import { BoundedContext } from "@sincpro/client-framework";
import { recordPoint } from "@sincpro/web-framework";
import {
  addedTo,
  type Addition,
  extensionPoint,
  joinedAdditions,
  type Piece,
  withoutNeighbour,
} from "@sincpro/web-framework/core/extension";
import { joinedModules } from "@sincpro/web-framework/web/workspace/applicationModules";
import { test, vi } from "vitest";

import { clienteMeta, clientes, facturaMeta, facturas } from "../stories/support/ventas";
import { numbersOf } from "./support/random";

type Tile = { label?: string };
const home = extensionPoint<Tile>("home");
const other = extensionPoint<Tile>("other");
const order = (additions: readonly Addition[]) =>
  addedTo(home, additions).map((one) => one.id);

test("what names no neighbour keeps the order it was given in", () => {
  assert.deepEqual(order([home.add({ id: "b" }), home.add({ id: "a" })]), ["b", "a"]);
});

test("a piece goes beside the one it names, whichever was given first", () => {
  const dues = home.add({ id: "dues" });
  const before = home.add({ id: "greeting", before: "dues" });
  const after = home.add({ id: "courses", after: "dues" });
  const alone = home.add({ id: "news" });
  for (const given of [
    [dues, before, after, alone],
    [after, before, dues, alone],
    [before, dues, alone, after],
  ])
    assert.deepEqual(
      order(given).filter((id) => id !== "news"),
      ["greeting", "dues", "courses"],
    );
});

test("several after the same one keep their own order, and a chain is followed", () => {
  assert.deepEqual(
    order([
      home.add({ id: "d", after: "b" }),
      home.add({ id: "c", after: "a" }),
      home.add({ id: "a" }),
      home.add({ id: "b", after: "a" }),
    ]),
    ["a", "c", "b", "d"],
  );
});

test("a neighbour that is not there changes nothing, and a circle is drawn once", () => {
  assert.deepEqual(order([home.add({ id: "a", after: "nobody" }), home.add({ id: "b" })]), [
    "a",
    "b",
  ]);
  assert.deepEqual(
    order([home.add({ id: "a", after: "b" }), home.add({ id: "b", after: "a" })]),
    ["a", "b"],
  );
  assert.deepEqual(order([home.add({ id: "a", after: "a" })]), ["a"]);
});

test("each place holds its own", () => {
  const given = [home.add({ id: "a" }), other.add({ id: "a" }), other.add({ id: "b" })];
  assert.deepEqual(order(given), ["a"]);
  assert.deepEqual(
    addedTo(other, given).map((one) => one.id),
    ["a", "b"],
  );
});

test("whatever is given, every piece is drawn once and on the side it asked for", () => {
  for (let seed = 0; seed < 300; seed += 1) {
    const random = numbersOf(seed);
    const size = 1 + Math.floor(random() * 7);
    const pieces = Array.from({ length: size }, (_, at): Piece<Tile> => {
      // Only of those given before it: no circle, which has no side to be on.
      const near = at > 0 && random() < 0.7 ? `p${Math.floor(random() * at)}` : undefined;
      if (near === undefined) return { id: `p${at}` };
      return random() < 0.5 ? { id: `p${at}`, before: near } : { id: `p${at}`, after: near };
    });
    const shuffled = [...pieces]
      .map((piece) => ({ piece, at: random() }))
      .sort((a, b) => a.at - b.at)
      .map(({ piece }) => home.add(piece));
    const drawn = order(shuffled);
    assert.deepEqual([...drawn].sort(), pieces.map((one) => one.id).sort(), `seed ${seed}`);
    for (const { id, before, after } of pieces) {
      if (before !== undefined)
        assert.ok(drawn.indexOf(id) < drawn.indexOf(before), `seed ${seed}: ${id}`);
      if (after !== undefined)
        assert.ok(drawn.indexOf(id) > drawn.indexOf(after), `seed ${seed}: ${id}`);
    }
  }
});

test("two pieces with one name in one place are an error; the same one twice is one", () => {
  const dues = home.add({ id: "dues" });
  assert.equal(joinedAdditions([dues], [dues]).length, 1);
  assert.throws(() => joinedAdditions([dues], [home.add({ id: "dues" })]), /"dues".*"home"/);
  assert.equal(joinedAdditions([dues], [other.add({ id: "dues" })]).length, 2);
});

test("a neighbour of an installed context that is not there is told; another's is not", () => {
  const given = [
    home.add({ id: "billing.dues", after: "members.greting" }),
    home.add({ id: "billing.debt", after: "courses.next" }),
  ];
  assert.deepEqual(withoutNeighbour(given, ["billing", "members"]), [
    { point: "home", id: "billing.dues", neighbour: "members.greting" },
  ]);
});

test("a module comes whole: who answers it, its views, entities, models and what it adds", () => {
  const block = recordPoint(clientes).add({ id: "sales.invoices", Block: () => null });
  const salesBoundedContext = new BoundedContext("sales");
  const sales = {
    name: "sales",
    boundedContexts: [salesBoundedContext],
    entities: [facturas],
    metas: { "ventas:factura": facturaMeta },
    additions: [block],
  };
  const customers = {
    name: "customers",
    boundedContexts: [salesBoundedContext, new BoundedContext("customers")],
    entities: [clientes],
    metas: { "ventas:cliente": clienteMeta },
  };
  const joined = joinedModules([customers, sales, customers]);
  assert.deepEqual(joined.entities, [clientes, facturas]);
  // Two modules may share one: it answers once.
  assert.deepEqual(
    joined.boundedContexts.map((one) => one.name),
    ["sales", "customers"],
  );
  assert.deepEqual(Object.keys(joined.metas).sort(), ["ventas:cliente", "ventas:factura"]);
  assert.deepEqual(joined.additions, [block]);
  assert.throws(() => joinedModules([sales, { ...sales }]), /named "sales"/);
});

test("a misspelt neighbour is said on the console", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
  joinedModules([
    { name: "members", views: [] },
    {
      name: "billing",
      views: [],
      additions: [home.add({ id: "billing.dues", after: "members.greting" })],
    },
  ]);
  assert.match(String(warn.mock.calls[0]?.[0]), /members\.greting/);
  warn.mockRestore();
});
