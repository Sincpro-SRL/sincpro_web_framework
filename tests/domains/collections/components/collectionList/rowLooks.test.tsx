import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { type Collection, lookOf, presented } from "@sincpro/web-framework";
import { rowLooksOf } from "@sincpro/web-framework/domains/collections/components/collectionList/rowLooks";
import { columnsOf } from "@sincpro/web-framework/domains/collections/components/columns";
import type { ReactElement } from "react";
import { test } from "vitest";

import { restEntity } from "../../../../../stories/support/entidad";

const receipt = defineMeta({
  aggregate: "Receipt",
  identity: "",
  fields: { number: field.text({ label: "Número" }), issued_on: field.date() },
});
const payment = defineMeta({
  aggregate: "Payment",
  identity: "id",
  display: "concept",
  fields: {
    id: field.text(),
    concept: field.text(),
    state: field.choice(["draft", "paid"], { labels: { draft: "Borrador", paid: "Pagado" } }),
    amount: field.number({ exact: true }),
    receipt: field.embedded(receipt),
  },
});
const payments = restEntity<AnyRecord>("treasury:payment", { list: "/payments" });
const row = {
  id: "P-1",
  concept: "Cuota de marzo",
  state: "paid",
  amount: "150.50",
  receipt: { number: "0042", issued_on: "2026-03-12" },
};

/** What a row of a list with these columns says. */
function said(names: readonly string[], definition = payments.collection) {
  const columns = columnsOf<AnyRecord>(payment, names, { locale: "es" });
  const collection = {
    definition,
    meta: payment,
    locale: "es",
  } as unknown as Collection<AnyRecord>;
  return rowLooksOf({
    collection,
    look: lookOf(definition),
    columns,
    naming: names.includes("id") ? "id" : (names[0] ?? "id"),
    openInOf: () => null,
  });
}

test("a row says its first fields, and a part of a value it holds as any other", () => {
  const look = said(["concept", "receipt.number", "receipt.issued_on", "amount"]);
  assert.equal(look.rowOf(row).name, "Cuota de marzo");
  assert.equal(look.rowOf(row).meta, "0042 · 12/03/2026 · 150,50");
});

test("the key is said where the list reads it, and nowhere else", () => {
  assert.equal(said(["id", "concept", "amount"]).rowOf(row).meta, "P-1 · 150,50");
  assert.equal(said(["concept", "amount"]).rowOf(row).meta, "150,50");
});

test("a state with colours is the row's tag, and not again among its facts", () => {
  const plain = said(["concept", "state", "amount"]);
  assert.equal(plain.rowOf(row).meta, "Pagado · 150,50");
  assert.equal(plain.rowOf(row).tags, undefined);

  const toned = said(
    ["concept", "state", "amount"],
    presented(payments.collection, {
      tones: { state: { paid: "good" } },
    }),
  );
  assert.equal(toned.rowOf(row).meta, "150,50");
  const tag = toned.rowOf(row).tags as ReactElement<{ tone: string; children: string }>;
  assert.deepEqual([tag.props.tone, tag.props.children], ["good", "Pagado"]);
});

test("the entity's own card goes over the row, and only when it has one", () => {
  assert.equal(said(["concept"]).cardOf, undefined);
  const own = said(
    ["concept", "amount"],
    presented(payments.collection, {
      card: () => ({ title: "Cuota" }),
      tile: () => ({ figure: "150,50" }),
    }),
  );
  const press = () => undefined;
  const card = own.cardOf?.(row, { press } as never) as ReactElement<AnyRecord>;
  assert.deepEqual(
    [card.props["title"], card.props["meta"], card.props["layout"], card.props["onOpen"]],
    ["Cuota", "150,50", undefined, press],
  );
  const tile = own.tileOf?.(row, { press } as never) as ReactElement<AnyRecord>;
  assert.deepEqual(
    [tile.props["title"], tile.props["figure"], tile.props["layout"]],
    ["Cuota de marzo", "150,50", "tile"],
  );
});
