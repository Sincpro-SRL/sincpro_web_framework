import assert from "node:assert/strict";

import {
  configureProcess,
  defineMeta,
  field,
  memoryTransport,
  restOperations,
} from "@sincpro/client-framework";
import { readRecordOnServer } from "@sincpro/client-framework/records";
import { memoryLogger } from "@sincpro/client-framework/testing";
import type { Condition } from "@sincpro/criteria";
import { createTestApi } from "@sincpro/web-composer";
import { GlobalContext, RecordScreen } from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

import { restEntity } from "../../../../stories/support/entidad";

const fromPacked = {
  field: "state",
  operator: "in",
  value: ["packed", "shipped"],
} satisfies Condition;

const lineMeta = defineMeta({
  aggregate: "ParcelLine",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    product: field.text({ label: "Product" }),
  },
});
const receiptMeta = defineMeta({
  aggregate: "Receipt",
  identity: "number",
  fields: { number: field.text({ label: "Receipt number" }) },
});
const parcelMeta = defineMeta({
  aggregate: "Parcel",
  identity: "id",
  fields: {
    id: field.text({ readonly: true }),
    code: field.text({ label: "Code" }),
    state: field.choice(["ordered", "packed", "shipped"], { label: "State", readonly: true }),
    lines: field.one2many(
      "ParcelLine",
      { identifiedBy: "parcel_id", definition: lineMeta },
      { label: "Contents", requiredWhen: fromPacked },
    ),
    receipt: field.embedded(receiptMeta, {
      label: "Receipt",
      nullable: true,
      requiredWhen: fromPacked,
    }),
  },
});

test("what the next stage asks for is drawn once, whatever kind of field it is", async () => {
  configureProcess({ logger: { engine: memoryLogger() } });
  const parcels = restEntity("warehouse:parcel", {
    list: "/parcels",
    edit: "PUT /parcels/{id}",
  });
  const row = { id: "P-1", code: "P-1", state: "ordered", lines: [], receipt: null };
  const operations = restOperations(
    memoryTransport({ "/parcels": { meta: parcelMeta, rows: [row] } }),
  );
  const initial = await readRecordOnServer(parcels.record, "P-1", {
    operations,
    meta: parcelMeta,
  });
  const { api } = createTestApi(parcels.ref("P-1"));
  const html = renderToString(
    <GlobalContext operations={operations} metas={{ "warehouse:parcel": parcelMeta }}>
      <RecordScreen api={api} resource={api.self} entity={parcels} initial={initial}>
        <RecordScreen.Stages />
      </RecordScreen>
    </GlobalContext>,
  );
  const drawn = (word: string) => html.split(`>${word}<`).length - 1;
  assert.match(html, /0 of 2/);
  assert.equal(drawn("Receipt number"), 1);
  assert.equal(drawn("Add a line"), 1);
  // A tab «Contents» under the form would be a second editor of the same lines.
  assert.doesNotMatch(html, /role="tab"/);
});
