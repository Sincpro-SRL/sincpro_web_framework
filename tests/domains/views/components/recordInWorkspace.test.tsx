import assert from "node:assert/strict";

import { defineMeta, field } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import type { WorkspaceApi } from "@sincpro/web-composer";
import { type RecordReading, useRecordInWorkspace } from "@sincpro/web-framework";
import { act } from "react";
import { test } from "vitest";

import { restEntity } from "../../../../stories/support/entidad";
import { installDocument } from "../../../support/document";

const ID = "0192f3a0c0de7000a000000000000001";
const invoices = restEntity("sales:invoice", { list: "/invoices" });
const fields = { id: field.text(), number: field.text(), name: field.text() };
const invoiceMeta = defineMeta({
  aggregate: "Invoice",
  identity: "id",
  display: "number",
  fields,
});
const unnamedMeta = defineMeta({ aggregate: "Invoice", identity: "id", fields });

/** The name a stored record gives its tab; `null` leaves the one of its view. */
async function tabOf(
  meta: Meta,
  record: AnyRecord,
  title?: (record: AnyRecord, standard: string | undefined) => string | null,
): Promise<string | null> {
  let said: string | null = null;
  const api = {
    self: invoices.ref(ID),
    choosing: null,
    setTitle: (next: string | null) => (said = next),
    setDirty: () => undefined,
  } as unknown as WorkspaceApi;
  const reading = {
    status: "ready",
    isNew: false,
    id: ID,
    record: { id: ID, ...record },
    meta,
    locale: "en",
    definition: invoices.record,
    edit: { unsaved: false },
  } as unknown as RecordReading<AnyRecord>;
  function Screen() {
    useRecordInWorkspace(api, invoices, reading, { title });
    return null;
  }
  const { container } = installDocument();
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(container());
  await act(async () => root.render(<Screen />));
  await act(async () => root.unmount());
  return said;
}

test("a tab says the record's name, and its key only when its model displays nothing", async () => {
  assert.equal(await tabOf(invoiceMeta, { number: "F-0004" }), "F-0004");
  assert.equal(await tabOf(unnamedMeta, { name: "First quarter" }), "First quarter");
  // A draft has no number yet: the view's own name says more than thirty-two letters.
  assert.equal(await tabOf(invoiceMeta, { number: null }), null);
  assert.equal(await tabOf(unnamedMeta, {}), ID);
});

test("a screen that names the tab is told when the record has no name", async () => {
  const title = (_record: AnyRecord, standard: string | undefined) => standard ?? "Draft";
  assert.equal(await tabOf(invoiceMeta, { number: null }, title), "Draft");
  assert.equal(await tabOf(invoiceMeta, { number: "F-0004" }, title), "F-0004");
});
