import assert from "node:assert/strict";

import { entity, operation } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { defineList, type FieldName, type GroupLevel } from "@sincpro/web-framework";
import { test } from "vitest";

type Sale = {
  id: string;
  receipt: {
    number: string;
    /** A receipt has its lines too: it is still a value, with fields of its own. */
    items: readonly { sku: string }[];
    issuer: { name: string; address: { zip: string; city: string } };
  } | null;
  lines: {
    items: readonly { sku: string }[];
    count: { value: number };
    cursor: string | null;
  };
  tags: readonly string[];
  /** A type that holds itself. */
  parent?: Sale;
};

/** Each name written here is one a screen may write; the ones marked do not compile. */
const names: readonly FieldName<Sale>[] = [
  "id",
  "receipt",
  "receipt.number",
  "receipt.issuer.name",
  "receipt.issuer.address.zip",
  "lines",
  "tags",
  "parent.id",
  // @ts-expect-error — the record has no such field
  "ide",
  // @ts-expect-error — nor the value it embeds
  "receipt.numbr",
  // @ts-expect-error — a page of records: its items are records of their own
  "lines.items",
];
const byField: GroupLevel<Sale> = { field: "receipt.number", grain: "month" };
// @ts-expect-error — a level names a field of the record too
const byNothing: GroupLevel<Sale> = { field: "recipt" };
// A record nobody typed takes any name.
const anything: FieldName<AnyRecord> = "whatever";

test("a field is named by the record's own, and a list that names one it does not have does not compile", () => {
  const sales = entity("sales:sale", {
    model: "Sale",
    search: operation<{ criteria?: unknown }, { sales: Sale[] }>({
      identity: "sales.QuerySales",
      role: "search",
      query: true,
      entities: ["Sale"],
      targets: {},
    }),
  });
  const list = defineList(sales, {
    id: "by-receipt",
    title: "By receipt",
    columns: ["id", "receipt.number"],
    groupBy: [byField],
  });
  assert.deepEqual(list.columns, ["id", "receipt.number"]);
  // @ts-expect-error — a column no sale has
  defineList(sales, { id: "wrong", title: "Wrong", columns: ["amount"] });
  assert.equal([...names, anything, byNothing.field].length, 13);
});
