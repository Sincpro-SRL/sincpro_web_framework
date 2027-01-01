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
import type { AnyRecord, FieldMeta } from "@sincpro/criteria";
import { type Entity, GlobalContext, RecordField, useRecord } from "@sincpro/web-framework";
import { FormStyleProvider } from "@sincpro/web-ui";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "vitest";

import { restEntity } from "../../../../stories/support/entidad";

const parcels = restEntity("warehouse:parcel", {
  list: "/parcels",
  edit: "PUT /parcels/{id}",
});
const countries = restEntity("geo:country", { list: "/countries", aggregate: "Country" });

const countryMeta = defineMeta({
  aggregate: "Country",
  identity: "id",
  display: "name",
  fields: { id: field.text(), name: field.text() },
});

/** A form of `names`, drawn over one stored record of a model of `fields`. */
async function formOf(
  fields: Record<string, FieldMeta>,
  values: AnyRecord,
  names: readonly string[],
  { bare = false, entities = [] as readonly Entity[] } = {},
): Promise<string> {
  configureProcess({ logger: { engine: memoryLogger() } });
  const model = defineMeta({
    aggregate: "Parcel",
    identity: "id",
    fields: { id: field.text({ readonly: true }), ...fields },
  });
  const rows = [{ id: "P-1", ...values }];
  const operations = restOperations(
    memoryTransport({
      "/parcels": { meta: model, rows },
      "/countries": { meta: countryMeta, rows: [{ id: "BO", name: "Bolivia" }] },
    }),
  );
  const initial = await readRecordOnServer(parcels.record, "P-1", {
    operations,
    meta: model,
  });
  function Form() {
    const parcel = useRecord(parcels.record, "P-1", { initial });
    return names.map((name) => (
      <RecordField key={name} record={parcel} name={name} bare={bare} />
    ));
  }
  return renderToStaticMarkup(
    <GlobalContext
      operations={operations}
      entities={[parcels, ...entities]}
      metas={{ "warehouse:parcel": model }}
    >
      <FormStyleProvider value="settings">
        <Form />
      </FormStyleProvider>
    </GlobalContext>,
  );
}

const issuerMeta = defineMeta({
  aggregate: "Issuer",
  identity: "",
  fields: {
    tax_id: field.text({ label: "Tax id" }),
    country_id: { ...field.text({ label: "Country" }), relation: "Country" },
  },
});
const receiptMeta = defineMeta({
  aggregate: "Receipt",
  identity: "",
  fields: {
    number: field.text({ label: "Number" }),
    issuer: field.embedded(issuerMeta, { label: "Issuer" }),
  },
});
const receipt = { number: "0042", issuer: { tax_id: "1020", country_id: "BO" } };

test("a value inside a value of the record is written by its fields, never as «[object Object]»", async () => {
  const html = await formOf(
    { receipt: field.embedded(receiptMeta, { label: "Receipt" }) },
    { receipt },
    ["receipt"],
  );
  assert.doesNotMatch(html, /\[object Object\]/);
  assert.match(html, /value="0042"/);
  assert.match(html, /data-field-name="receipt\/issuer\/tax_id"/);
  assert.match(html, /value="1020"/);
});

test("a key inside an embedded value is chosen with the picker of its entity", async () => {
  const drawn = (entities: readonly Entity[]) =>
    formOf({ receipt: field.embedded(receiptMeta) }, { receipt }, ["receipt"], { entities });
  assert.match(await drawn([countries]), /role="combobox"[^>]*/);
  // Of an entity nobody declared, it is the text it is.
  assert.doesNotMatch(await drawn([]), /role="combobox"/);
});

test("what no control writes is read: typing over it would replace the records with a text", async () => {
  const html = await formOf(
    {
      followers: field.many2many(
        "Person",
        { identifiedBy: "parcel_id" },
        { label: "Followers" },
      ),
      country_id: field.text(),
      country: field.many2one(
        "Country",
        { identifiedBy: "country_id" },
        { label: "Country" },
      ),
      extra: { ...field.text({ label: "Extra" }), type: "unknown" },
    },
    {
      followers: [{ id: "A" }, { id: "B" }],
      country_id: "BO",
      country: { id: "BO", name: "Bolivia" },
      extra: { width: 3 },
    },
    ["followers", "country", "extra"],
  );
  assert.doesNotMatch(html, /\[object Object\]/);
  assert.doesNotMatch(html, /<input/);
  assert.match(html, /Bolivia/);
  assert.match(html, /\{&quot;width&quot;:3\}/);
});

test("a check is a row of its card as any other field: a box, never what is inside it", async () => {
  const html = await formOf(
    { urgent: field.boolean({ label: "Urgent" }) },
    { urgent: true },
    ["urgent"],
  );
  const place = /<div data-field-name="urgent" class="([^"]*)"/.exec(html);
  assert.ok(place);
  assert.doesNotMatch(place[1]!, /\bcontents\b/);
});

test("a control with no label around it says its own name", async () => {
  const html = await formOf(
    {
      note: field.text({ label: "Note", widget: "textarea" }),
      payment: field.choice(["cash", "card"], { label: "Payment", required: true }),
    },
    { note: "Fragile", payment: "cash" },
    ["note", "payment"],
    { bare: true },
  );
  assert.match(html, /<textarea[^>]*aria-label="Note"/);
  assert.match(
    html,
    /role="radiogroup"[^>]*aria-label="Payment"|aria-label="Payment"[^>]*role="radiogroup"/,
  );
});
