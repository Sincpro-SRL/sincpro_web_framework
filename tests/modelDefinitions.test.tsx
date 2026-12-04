import assert from "node:assert/strict";

import {
  defineMeta,
  field,
  memoryTransport,
  restOperations,
} from "@sincpro/client-framework";
import {
  FrameworkProvider,
  ModelDefinitions,
  type People,
  useFramework,
} from "@sincpro/web-framework";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

import { restEntity } from "../stories/support/entidad";

const invoice = defineMeta({
  aggregate: "Invoice",
  identity: "number",
  name: { default: "Invoices" },
  fields: { number: field.text({ label: "Number" }) },
});
const paid = defineMeta({
  aggregate: "InvoicePaid",
  identity: "number",
  name: { default: "Invoice paid" },
  fields: { number: field.text({ label: "Number" }) },
});
const created = defineMeta({
  aggregate: "InvoiceCreated",
  identity: "number",
  name: { default: "Invoice created" },
  fields: { number: field.text({ label: "Number" }) },
});

/** What a screen at this place knows: the invoice's model, and the facts it can name. */
function Known({ id }: { id: string }) {
  const { metas, events } = useFramework();
  const model = metas.get("billing:invoice")?.name?.default ?? "—";
  return <p id={id}>{`${model} | ${Object.keys(events).sort().join(",")}`}</p>;
}

function render(node: React.ReactNode) {
  return renderToString(
    <FrameworkProvider operations={restOperations(memoryTransport({}))} events={{ created }}>
      {node}
    </FrameworkProvider>,
  );
}

test("a face brings its own definitions: the screens under it know them, the root carried none", () => {
  const html = render(
    <>
      <Known id="before" />
      <ModelDefinitions metas={{ "billing:invoice": invoice }}>
        <Known id="inside" />
      </ModelDefinitions>
    </>,
  );

  assert.match(html, /<p id="before">— \| created<\/p>/);
  assert.match(html, /<p id="inside">Invoices \| created<\/p>/);
});

test("its facts are added over the ones above, for the screens under it only", () => {
  const html = render(
    <>
      <ModelDefinitions events={{ paid }}>
        <Known id="inside" />
      </ModelDefinitions>
      <Known id="after" />
    </>,
  );

  assert.match(html, /<p id="inside">— \| created,paid<\/p>/);
  assert.match(html, /<p id="after">— \| created<\/p>/);
});

test("what the store already holds is kept: a snapshot never replaces a definition already known", () => {
  const known = { ...invoice, name: { default: "Invoices (known)" } };
  const html = renderToString(
    <FrameworkProvider
      operations={restOperations(memoryTransport({}))}
      metas={{ "billing:invoice": known }}
    >
      <ModelDefinitions metas={{ "billing:invoice": invoice }}>
        <Known id="inside" />
      </ModelDefinitions>
    </FrameworkProvider>,
  );

  assert.match(html, /<p id="inside">Invoices \(known\) \| <\/p>/);
});

test("its entities are added over the provider's, once each, for the screens under it only", () => {
  const invoices = restEntity("billing:invoice", { list: "/invoices" });
  const customers = restEntity("billing:customer", { list: "/customers" });
  function Entities({ id }: { id: string }) {
    const { entities } = useFramework();
    return <p id={id}>{entities.map((one) => one.key).join(",")}</p>;
  }
  const html = renderToString(
    <FrameworkProvider operations={restOperations(memoryTransport({}))} entities={[invoices]}>
      <ModelDefinitions entities={[invoices, customers]}>
        <Entities id="inside" />
      </ModelDefinitions>
      <Entities id="after" />
    </FrameworkProvider>,
  );

  assert.match(html, /<p id="inside">billing:invoice,billing:customer<\/p>/);
  assert.match(html, /<p id="after">billing:invoice<\/p>/);
});

test("a face brings who is who for its screens, when the provider around it does not", () => {
  const people: People = async () => ({ ana: "Ana Quispe" });
  function Names({ id }: { id: string }) {
    const framework = useFramework();
    return <p id={id}>{framework.people === people ? "named" : "usernames"}</p>;
  }
  const html = renderToString(
    <FrameworkProvider operations={restOperations(memoryTransport({}))}>
      <ModelDefinitions people={people}>
        <Names id="inside" />
      </ModelDefinitions>
      <Names id="after" />
    </FrameworkProvider>,
  );

  assert.match(html, /<p id="inside">named<\/p>/);
  assert.match(html, /<p id="after">usernames<\/p>/);
});
