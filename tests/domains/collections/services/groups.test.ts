import assert from "node:assert/strict";

import { restTransport } from "@sincpro/client-framework";
import { textOf } from "@sincpro/client-framework/records";
import type { AnyRecord, Bucket, Criteria } from "@sincpro/criteria";
import {
  areGroups,
  explain,
  groupableOf,
  installFrameworkCopy,
  isGroupedAnswer,
  levelQuestion,
  nextGroups,
  NotGrouped,
  pilesOf,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework";
import { installCopy, SPANISH_COPY } from "@sincpro/web-ui";
import { test } from "vitest";

import { facturaMeta } from "../../../../stories/support/ventas";

installFrameworkCopy(SPANISH_FRAMEWORK_COPY);
installCopy(SPANISH_COPY);

/**
 * What sincpro_framework 3.37.1 answers to a Search whose criteria groups (#268): on the SAME
 * route, its groups first — value, count over the whole set, measures, the criteria that opens
 * each, the ids of its first page and the cursor inside it — and beside them the records the
 * store answered (on SQL, the first of every group). Written by hand as the backend writes it,
 * not through the fake: the stories passed against `memoryTransport` while the real backend
 * answered records where «group by» read buckets.
 */
const PAID = { field: "state", operator: "=", value: "paid" };
const DRAFT = { field: "state", operator: "=", value: "draft" };
const GROUPED_ANSWER = {
  groups: [
    {
      field: "state",
      value: "paid",
      count: 187,
      measures: { amount_total: "1204933.00" },
      criteria: { selection: PAID },
      ids: ["F-2026-0003"],
      cursor: "eyJudW1iZXIiOiJGLTIwMjYtMDAwMyJ9",
      groups: [],
    },
    {
      field: "state",
      value: "draft",
      count: 13,
      measures: { amount_total: "20.50" },
      criteria: { selection: DRAFT },
      ids: ["F-2026-0001"],
      cursor: null,
      groups: [],
    },
  ],
  facturas: [
    { number: "F-2026-0003", state: "paid", amount_total: "150.00" },
    { number: "F-2026-0001", state: "draft", amount_total: "20.50" },
  ],
  cursor: null,
  count: { value: 200, exact: true },
  model_version: "v1",
  dropped: [],
};

function backend(asked: string[]): typeof fetch {
  return (async (url: string) => {
    asked.push(decodeURIComponent(String(url)));
    return new Response(JSON.stringify(GROUPED_ANSWER), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

test("«group by» over REST reads the groups the backend answers beside the records", async () => {
  const asked: string[] = [];
  const transport = restTransport({ base: "/v1", fetch: backend(asked), document: null });
  // The question `useGroups` asks: the list's own, grouped, one id per group.
  const page = await transport.list<Bucket<AnyRecord>>("/facturas", {
    grouping: {
      group_by: [{ field: "state" }],
      measures: { amount_total: { function: "sum", field: "amount_total" } },
    },
    pagination: { limit: 1 },
  } as never);
  // The same route, the grouping in its criteria.
  assert.equal(asked.length, 1);
  assert.match(asked[0] ?? "", /^\/v1\/facturas\?criteria=.*"group_by"/);
  // The groups — never the records beside them read as if they were groups.
  assert.deepEqual(
    page.rows.map((bucket) => [bucket.value, bucket.count]),
    [
      ["paid", 187],
      ["draft", 13],
    ],
  );
  // As piles, in the model's words, counted over the whole set, each with what it adds up.
  const { piles } = pilesOf(page.rows, [{ field: "state" }], facturaMeta, "es", () => []);
  assert.deepEqual(
    piles.map((pile) => [pile.label, pile.count]),
    [
      ["Pagada", 187],
      ["Borrador", 13],
    ],
  );
  assert.match(piles[0]?.detail ?? "", /^Total 1\.204\.933,00$/);
  // What it adds up is also a figure, for its column (web-ui 2.9): the exact text as a number.
  assert.deepEqual(
    piles.map((pile) => pile.totals),
    [{ amount_total: 1204933 }, { amount_total: 20.5 }],
  );
  // With that column on screen the group's name does not say it again.
  const shownUnder = pilesOf(
    page.rows,
    [{ field: "state" }],
    facturaMeta,
    "es",
    () => [],
    undefined,
    new Set(["amount_total"]),
  );
  assert.equal(shownUnder.piles[0]?.detail, undefined);
  assert.deepEqual(shownUnder.piles[0]?.totals, { amount_total: 1204933 });
});

test("a to-one splits a set, and one level of its record does; a to-many does not", () => {
  const offered = groupableOf(facturaMeta, "es");
  const byField = Object.fromEntries(offered.map((one) => [one.field, one.label]));
  assert.equal(byField["customer"], "Cliente");
  assert.equal(byField["customer.city"], "Cliente › Ciudad");
  assert.equal(byField["lines"], undefined);
  assert.equal(byField["customer.id"], undefined);
  assert.equal(byField["version"], undefined);
  // The relation, then its paths, in the model's order.
  const customerAt = offered.findIndex((one) => one.field === "customer");
  assert.equal(offered[customerAt + 1]?.field, "customer.name");
  // The screen's own list still wins, a path only when it names it.
  assert.deepEqual(
    groupableOf(facturaMeta, "es", ["customer.city", "lines", "state"]).map(
      (one) => one.field,
    ),
    ["customer.city", "state"],
  );
});

test("a group's name is the one the server sent, and a hidden record is not its id", () => {
  const pile = (value: unknown, display: string | null | undefined, grain?: "month") =>
    pilesOf(
      [{ field: "customer", value, count: 4, display, groups: [] } as never],
      [
        {
          field: grain === undefined ? "customer" : "invoice_date",
          ...(grain ? { grain } : {}),
        },
      ],
      facturaMeta,
      "es",
      () => [],
    ).piles[0]?.label;
  assert.equal(pile("c1", "Globex Bolivia"), "Globex Bolivia");
  assert.equal(pile("c1", null), "Sin acceso");
  assert.equal(pile(null, "Globex Bolivia"), "Sin valor");
  assert.equal(pile("", "Globex Bolivia"), "Sin valor");
  // A period stays the period: a display never replaces the grain key.
  assert.equal(pile("2026-11", "no", "month"), "Noviembre de 2026");
});

test("records answered to a grouped question are not groups, and say so", () => {
  assert.equal(areGroups(GROUPED_ANSWER.groups), true);
  assert.equal(areGroups([]), true, "no groups is an answer: nothing matched");
  // What a backend that does not group answers: the records — no count, no criteria.
  assert.equal(areGroups(GROUPED_ANSWER.facturas), false);
  // A level below is checked too.
  assert.equal(areGroups([{ ...GROUPED_ANSWER.groups[0], groups: [{ value: "x" }] }]), false);
  // The list's failure, in the application's words — retrying asks the same again.
  assert.deepEqual(explain(new NotGrouped("/facturas")), {
    heading: "El servidor contestó otra cosa",
    sentence: "El servidor no contestó con grupos: esta lista no se puede agrupar ahí.",
    retryable: false,
  });
});

test("each level is the first level of its own question: a page of groups, no record beside", () => {
  // A bucket's criteria carries the question that made it: its empty grouping, its page of no
  // rows, its count. None of it reaches the level below.
  const opened = {
    selection: { field: "departamento", operator: "=", value: "lp" },
    grouping: {},
    pagination: { limit: 0 },
    count: "exact",
  } as const;
  assert.deepEqual(levelQuestion(opened, { field: "apellido_paterno" }, { limit: 80 }), {
    selection: opened.selection,
    count: "none",
    grouping: { group_by: [{ field: "apellido_paterno" }], pagination: { limit: 80 } },
    pagination: { limit: 0 },
  });
  // The next page starts past the groups in hand; the first level counts its records too.
  const next = levelQuestion(
    {},
    { field: "invoice_date", grain: "month" },
    { limit: 80, offset: 160 },
    { counted: true, measures: { amount_total: { function: "sum", field: "amount_total" } } },
  );
  assert.equal(next.count, "exact");
  assert.deepEqual(next.grouping, {
    group_by: [{ field: "invoice_date", grain: "month" }],
    measures: { amount_total: { function: "sum", field: "amount_total" } },
    pagination: { limit: 80, strategy: { rows: 160 } },
  });
});

test("what the next page of groups brings — and nothing when nobody counted", () => {
  assert.equal(nextGroups(80, 800, 80), 80);
  assert.equal(nextGroups(240, 259, 80), 19);
  assert.equal(nextGroups(259, 259, 80), false);
  assert.equal(nextGroups(80, null, 80), undefined);
});

test("no groups over a set that holds records is a server that does not group", () => {
  // Asked with no record beside the groups, such a server answers an empty page — but it
  // counted the records, and records always make a group.
  assert.equal(isGroupedAnswer({ rows: [], count: { value: 64 } }), false);
  assert.equal(isGroupedAnswer({ rows: [], count: { value: 0 } }), true);
  assert.equal(isGroupedAnswer({ rows: [], count: null }), true);
});

test("a level's groups come in the list's order, and only what orders that level is asked", () => {
  const asked = levelQuestion(
    { selection: { field: "estado", operator: "=", value: "activo" } } as Criteria,
    { field: "organo" },
    { limit: 80 },
    {
      measures: { cuotas: { function: "sum", field: "cuotas" } },
      order: [
        { field: "organo", descending: true },
        // Another level's field: the server refuses it in this level's question.
        { field: "cargo" },
        { field: "cuotas", descending: true },
        { field: "count" },
      ],
    },
  );
  assert.deepEqual(asked.grouping?.order, [
    { field: "organo", descending: true },
    { field: "cuotas", descending: true },
    { field: "count" },
  ]);
  // Without an order, none is asked: the groups come by their value.
  assert.equal(
    levelQuestion({}, { field: "organo" }, { limit: 80 }).grouping?.order,
    undefined,
  );
});

test("a group of a field of the row's own is named by its words, though the server sends display: null", () => {
  installCopy(SPANISH_COPY);
  const label = pilesOf(
    [{ field: "state", value: "paid", count: 2, display: null, groups: [] } as never],
    [{ field: "state" }],
    facturaMeta,
    "es",
    () => [],
  ).piles[0]?.label;
  assert.notEqual(label, "Sin acceso");
  assert.equal(label, textOf(facturaMeta, "state", "paid", "es"));
});
