import assert from "node:assert/strict";

import {
  defineEntity,
  defineRecord,
  GlobalContext,
  useRecord,
  useWizardRecord,
  Wizard,
} from "@sincpro/web-framework";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

/** A part of a step reads the record the wizard fills, which is the one it asks for or none. */

type Order = { id: string; customer: string };
const ORDER: Order = { id: "O-1", customer: "Globex" };
const order = defineRecord<Order>({ get: async () => ORDER });
const orderEntity = defineEntity<Order>({
  name: "Order",
  boundedContext: "sales",
  record: order,
});
const payment = defineRecord<{ id: string }>({ get: async () => null });

function Ordering({ children }: { children: ReactNode }) {
  const initial = {
    key: orderEntity.key,
    id: ORDER.id,
    record: ORDER,
    meta: null,
    draft: null,
  };
  const filled = useRecord(orderEntity.record, ORDER.id, { initial });
  return (
    <Wizard record={filled}>
      <Wizard.Step id="summary" title="Summary">
        {children}
      </Wizard.Step>
    </Wizard>
  );
}
const drawn = (part: ReactNode) =>
  renderToString(
    <GlobalContext language="en">
      <Ordering>{part}</Ordering>
    </GlobalContext>,
  );

test("a part of a step asks for the record by its definition, or by the entity it was given to", () => {
  const ByRecord = () => <p>{useWizardRecord(order).edit.values.customer}</p>;
  const ByEntity = () => <p>{useWizardRecord(orderEntity).edit.values.customer}</p>;
  const Whichever = () => <p>{useWizardRecord<Order>().edit.values.customer}</p>;
  for (const Part of [ByRecord, ByEntity, Whichever])
    assert.match(drawn(<Part />), /<p>Globex<\/p>/);
});

test("asked for another one, it says which the wizard fills", () => {
  const Another = () => <p>{useWizardRecord(payment).id}</p>;
  assert.throws(
    () => drawn(<Another />),
    /is read inside the Wizard that fills it: the one around fills "sales:order"/,
  );
});
