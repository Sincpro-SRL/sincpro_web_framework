import assert from "node:assert/strict";

import {
  defineMeta,
  entity,
  field,
  memoryTransport,
  metaStore,
  operation,
  restOperations,
} from "@sincpro/client-framework";
import {
  FrameworkProvider,
  knownModelOf,
  ModelDefinitions,
  modelsOf,
  type People,
  useFramework,
} from "@sincpro/web-framework";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

import { restEntity } from "../stories/support/entidad";
import { issues } from "../stories/support/forge-contract/project/adapters/generated/entities";
import { installDocument } from "./support/document";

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

/** An entity as a generated one is: its operations, and the model it carries. */
const carried = (meta = invoice) =>
  entity("billing:invoice", {
    model: "Invoice",
    search: operation({
      identity: "billing.QueryListInvoices",
      role: "search",
      query: true,
      entities: ["Invoice"],
      targets: {},
    }),
    meta,
  });

test("the provider knows the model each of its entities carries, with nothing else declared", () => {
  const html = renderToString(
    <FrameworkProvider
      operations={restOperations(memoryTransport({}))}
      entities={[carried()]}
    >
      <Known id="root" />
    </FrameworkProvider>,
  );
  assert.match(html, /id="root">Invoices \|/);
});

test("a model the app gives wins over the one its entity carries", () => {
  const renamed = { ...invoice, name: { default: "Facturas" } };
  const html = renderToString(
    <FrameworkProvider
      operations={restOperations(memoryTransport({}))}
      entities={[carried()]}
      metas={{ "billing:invoice": renamed }}
    >
      <Known id="root" />
    </FrameworkProvider>,
  );
  assert.match(html, /id="root">Facturas \|/);
});

test("a face's entities bring their models too, for every screen once it is mounted", () => {
  const html = render(
    <>
      <Known id="before" />
      <ModelDefinitions entities={[carried()]}>
        <Known id="inside" />
      </ModelDefinitions>
    </>,
  );
  assert.match(html, /id="before">— \|/);
  assert.match(html, /id="inside">Invoices \|/);
});

test("an entity's model as the screens know it: the store's, else the one it carries", () => {
  const store = metaStore();
  assert.equal(knownModelOf(store, carried()), invoice);
  const renamed = { ...invoice, name: { default: "Facturas" } };
  store.set("billing:invoice", renamed);
  assert.equal(knownModelOf(store, carried()), renamed);
  assert.deepEqual(modelsOf([carried(), restEntity("billing:note", { list: "/notes" })]), {
    "billing:invoice": invoice,
  });
});

test("a generated entity carries the model of its contract", () => {
  assert.equal(issues.meta?.aggregate, "Issue");
});

test("what a running application is given later is known too, and nothing it knew is forgotten", async () => {
  let known: (key: string) => string | undefined = () => undefined;
  function Learns() {
    const { metas } = useFramework();
    known = (key) => metas.get(key)?.name?.default;
    return null;
  }
  const operations = restOperations(memoryTransport({}));
  const { container } = installDocument();
  const root = createRoot(container());
  const draw = (props: Partial<React.ComponentProps<typeof FrameworkProvider>>) =>
    act(async () =>
      root.render(
        <FrameworkProvider operations={operations} {...props}>
          <Learns />
        </FrameworkProvider>,
      ),
    );

  await draw({ metas: { "billing:invoice": invoice } });
  assert.equal(known("billing:invoice"), "Invoices");
  assert.equal(known(issues.key), undefined);

  // Another bounded context: its model beside it, and one its entity carries.
  await draw({ metas: { "billing:paid": paid }, entities: [issues] });
  assert.equal(known("billing:paid"), "Invoice paid");
  assert.equal(known(issues.key), issues.meta?.name?.default);
  assert.equal(known("billing:invoice"), "Invoices");
  await act(async () => root.unmount());
});
