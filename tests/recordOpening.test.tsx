import assert from "node:assert/strict";

import {
  configureProcess,
  defineMeta,
  field,
  memoryTransport,
  restOperations,
} from "@sincpro/client-framework";
import { memoryLogger } from "@sincpro/client-framework/testing";
import { FrameworkProvider, type RecordReading, useRecord } from "@sincpro/web-framework";
import { act } from "react";
import { test } from "vitest";

import { restEntity } from "../stories/support/entidad";
import { installDocument } from "./support/document";

type Parcel = { id: string; note: string };
const parcelMeta = defineMeta({
  aggregate: "Parcel",
  identity: "id",
  fields: { id: field.text({ readonly: true }), note: field.text({ label: "Note" }) },
});
const parcels = restEntity<Parcel>("warehouse:parcel", {
  list: "/parcels",
  edit: "PUT /parcels/{id}",
});

test("what a screen writes late, for the record of before, touches no other one", async () => {
  configureProcess({ logger: { engine: memoryLogger() } });
  const rows = [
    { id: "P-1", note: "first" },
    { id: "P-2", note: "second" },
  ];
  const operations = restOperations(
    memoryTransport({ "/parcels": { meta: parcelMeta, rows } }),
  );
  const { container } = installDocument();
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(container());
  let reading!: RecordReading<Parcel>;
  function Screen({ id }: { id: string }) {
    reading = useRecord(parcels, id);
    return null;
  }
  const show = async (id: string) => {
    await act(async () =>
      root.render(
        <FrameworkProvider operations={operations} metas={{ [parcels.key]: parcelMeta }}>
          <Screen id={id} />
        </FrameworkProvider>,
      ),
    );
    await act(() => new Promise((done) => setTimeout(done, 5)));
  };
  await show("P-1");
  // A spreadsheet's range still being read when the person moves on.
  const { set } = reading.edit;
  await show("P-2");
  await act(async () => set("note", "of the first one"));
  assert.equal(reading.edit.values["note"], "second");
  assert.equal(reading.edit.dirty, false);
  await act(async () => reading.edit.set("note", "its own"));
  assert.equal(reading.edit.values["note"], "its own");
  await act(() => root.unmount());
});
