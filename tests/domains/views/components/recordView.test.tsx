import assert from "node:assert/strict";

import { defineEntity, operation } from "@sincpro/client-framework";
import { joinedModules } from "@sincpro/client-framework/composition";
import { AdditionsProvider } from "@sincpro/client-framework/screens";
import {
  type ApplicationModule,
  defineList,
  defineView,
  RecordInView,
  recordPoint,
  type RecordView,
  useRecordViews,
} from "@sincpro/web-framework";
import { inSameView } from "@sincpro/web-framework/domains/views/components/recordView";
import { workspaceViewsOf } from "@sincpro/web-framework/domains/workspace/domain/applicationModules";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

type Payment = { id: string; state: "draft" | "posted"; method: string; amount: number };
const search = operation<{ criteria?: unknown }, { payments: Payment[] }>({
  identity: "payments.QueryPayments",
  role: "search",
  query: true,
  entities: ["Payment"],
  targets: {},
});
const payments = defineEntity<Payment>({
  name: "Payment",
  boundedContext: "payments",
  collection: { search },
  record: {},
});

const Receipt = () => <p>its receipt</p>;
const receipt = defineView(payments, {
  id: "payments.receipt",
  title: "Receipt",
  record: Receipt,
});
const atTheRegister = defineView(payments, {
  id: "payments.register",
  title: "Cash register",
  starting: { method: "cash" },
  record: () => <p>the form of the register</p>,
});
const journalEntry = defineView(payments, {
  id: "accounting.journal-entry",
  title: "Journal entry",
  before: "payments.receipt",
  when: (payment) => payment.state === "posted",
  record: () => <p>its journal entry</p>,
});

test("a view is a reference to the same record: its key, and which way of looking at it", () => {
  assert.deepEqual(receipt.ref("P-0001"), {
    domain: "payments",
    kind: "payment",
    id: "P-0001",
    params: { view: "payments.receipt" },
  });
  // The next record of the list, and the one just created, stay in the view.
  assert.deepEqual(
    inSameView(payments.ref("P-0002"), receipt.ref("P-0001")),
    receipt.ref("P-0002"),
  );
  assert.deepEqual(
    inSameView(payments.ref("P-0002"), payments.ref("P-0001")),
    payments.ref("P-0002"),
  );
});

test("a new record starts with what its view says, under what whoever opens it does", () => {
  const { params } = atTheRegister.newRef({ amount: 60 });
  assert.equal(params?.["view"], "payments.register");
  assert.deepEqual(JSON.parse(params?.["with"] ?? ""), { method: "cash", amount: 60 });
  assert.deepEqual(
    JSON.parse(atTheRegister.newRef({ method: "card" }).params?.["with"] ?? ""),
    {
      method: "card",
    },
  );
  assert.equal(
    receipt.newRef().params?.["with"],
    undefined,
    "a view that starts with nothing",
  );
});

/** The names of the views an application with these modules has, as a screen reads them. */
function viewsWith(modules: readonly ApplicationModule[]): string {
  const Names = () => (
    <>
      {useRecordViews(payments)
        .map(({ title }) => title)
        .join(", ")}
    </>
  );
  return renderToString(
    <AdditionsProvider additions={joinedModules(modules).additions}>
      <Names />
    </AdditionsProvider>,
  );
}

test("any module brings a view of another's record, in its place among the others", () => {
  const own = { name: "payments", views: [receipt, atTheRegister] };
  const accounting = { name: "accounting", views: [journalEntry] };
  assert.equal(viewsWith([own, accounting]), "Journal entry, Receipt, Cash register");
  assert.equal(viewsWith([own]), "Receipt, Cash register", "a module that is not there");

  // A view is not a composer's: the workspace is given the others, and both are written together.
  assert.deepEqual(workspaceViewsOf(joinedModules([own, accounting]).views), []);
  assert.throws(
    () =>
      joinedModules([
        own,
        {
          name: "sales",
          views: [
            {
              ...receipt,
              addition: { ...receipt.addition, piece: { ...receipt.addition.piece } },
            },
          ],
        },
      ]),
    /payments\.receipt/,
    "two views with one name",
  );
  // What another module adds to the record itself is beside them, in its own place.
  const block = recordPoint(payments).add({ id: "sales.block", Block: () => null });
  assert.equal(joinedModules([{ name: "sales", additions: [block] }]).additions.length, 1);
});

test("a record is drawn in the view its reference names, else in its own", () => {
  const drawn = (ref: ReturnType<RecordView["ref"]>, ...views: readonly RecordView[]) => {
    const Around = ({ children }: { children: ReactNode }) => (
      <AdditionsProvider additions={views.map((one) => one.addition)}>
        {children}
      </AdditionsProvider>
    );
    return renderToString(
      <Around>
        <RecordInView
          entity={payments}
          record={() => <p>the payment</p>}
          api={{} as never}
          resource={ref}
        />
      </Around>,
    );
  };
  assert.match(drawn(payments.ref("P-0001"), receipt), /the payment/);
  assert.match(drawn(receipt.ref("P-0001"), receipt), /its receipt/);
  // Its module was taken out: a link of another day still names the payment.
  assert.match(drawn(receipt.ref("P-0001")), /the payment/);
});

test("a named list says the view its records open in", () => {
  const toPost = defineList(payments, {
    id: "to-post",
    title: "To post",
    columns: ["amount", "state"],
    opens: journalEntry,
  });
  assert.deepEqual(toPost.opens?.ref("P-0001"), journalEntry.ref("P-0001"));
});

/** Nothing here runs: it is what the compiler refuses. */
function mistakes() {
  const spec = { id: "sales.view", title: "A view", record: Receipt };
  // @ts-expect-error — the field takes a text
  defineView(payments, { ...spec, starting: { method: 1 } });
  // @ts-expect-error — the record has no such field
  defineView(payments, { ...spec, when: (one) => one.stat === "posted" });
  // @ts-expect-error — it draws nothing
  defineView(payments, { id: "sales.view", title: "A view" });
}
void mistakes;
