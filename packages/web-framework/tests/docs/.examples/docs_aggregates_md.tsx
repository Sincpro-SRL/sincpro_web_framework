import assert from "node:assert/strict";

import {
  entity,
  memoryTransport,
  operation,
  restOperations,
} from "@sincpro/client-framework";
import {
  AggregatesProvider,
  dirtyOfAggregates,
  GlobalContext,
  useAggregate,
  useAggregates,
} from "@sincpro/web-framework";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";

type Sale = { id: string; customer: string; invoice_id: string | null };
type Invoice = { id: string; tax_number: string };

const searchOf = <T,>(model: string) =>
  operation<{ criteria?: unknown }, { items: T[] }>({
    identity: `${model}.search`,
    role: "search",
    query: true,
    entities: [model],
    targets: {},
  });
const sales = entity("sales:sale", { model: "Sale", search: searchOf<Sale>("Sale") });
const invoices = entity("billing:invoice", {
  model: "Invoice",
  search: searchOf<Invoice>("Invoice"),
});

// Written by whoever owns the invoice: it asks for its aggregate, and no screen hands it down.
function InvoiceSection() {
  const invoice = useAggregate(invoices);
  if (invoice.status === "absent") return <p>Not invoiced yet</p>;
  if (invoice.status !== "ready") return <p>Reading the invoice…</p>;
  return <p>Tax number {invoice.record.tax_number}</p>;
}

function SaleFollowUp({ id }: { id: string | null }) {
  const aggregates = useAggregates({
    sale: { entity: sales, resource: id },
    invoice: { entity: invoices, resource: ({ sale }) => sale.record?.invoice_id },
  });
  // One bar for all of them: nothing is typed, so there is nothing to save.
  assert.equal(dirtyOfAggregates(aggregates), undefined);
  return (
    <AggregatesProvider aggregates={aggregates}>
      <InvoiceSection />
    </AggregatesProvider>
  );
}

const operations = restOperations(memoryTransport({}));
const drawn = (screen: ReactNode) =>
  renderToString(<GlobalContext operations={operations}>{screen}</GlobalContext>);

// The sale is on its way, and which invoice it has is not known until it answers.
assert.equal(drawn(<SaleFollowUp id="S-42" />), "<p>Reading the invoice…</p>");
// There is none: it says so, and no form of a new one is drawn.
assert.equal(drawn(<SaleFollowUp id={null} />), "<p>Not invoiced yet</p>");

// Reading one that is written after it is a mistake of the declaration, said at once.
function Backwards() {
  useAggregates<{ invoice: Invoice; sale: Sale }>({
    invoice: { entity: invoices, resource: ({ sale }) => sale.record?.invoice_id },
    sale: { entity: sales, resource: "S-42" },
  });
  return null;
}
assert.throws(
  () => drawn(<Backwards />),
  /"invoice" reads "sale", which is not written before it/,
);
