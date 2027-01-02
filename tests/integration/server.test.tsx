import assert from "node:assert/strict";

import {
  memoryTransport,
  operation,
  type OperationTransport,
  restOperations,
} from "@sincpro/client-framework";
import { firstQuestion, readFirstPage } from "@sincpro/client-framework/collections";
import type { Criteria } from "@sincpro/criteria";
import {
  type Collection,
  defineList,
  GlobalContext,
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
  useCollection,
} from "@sincpro/web-framework";
import { useListExport } from "@sincpro/web-framework/domains/collections/services/export";
import type { DockAction } from "@sincpro/web-ui";
import type { ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

import { type Cliente, clientes, VENTAS } from "../../stories/support/ventas";

installFrameworkCopy(SPANISH_FRAMEWORK_COPY);

/** Operations over VENTAS whose server writes down every page it is asked for. */
function spied(): {
  transport: OperationTransport;
  asked: { route: string; criteria: unknown }[];
} {
  const asked: { route: string; criteria: unknown }[] = [];
  const base = memoryTransport(VENTAS, {
    observe: (route, criteria) => void asked.push({ route, criteria }),
  });
  return { transport: restOperations(base), asked };
}

function onServer(transport: OperationTransport, children: ReactNode): string {
  return renderToString(
    <GlobalContext operations={transport} language="es">
      {children}
    </GlobalContext>,
  );
}

const exportsClientes = operation({
  identity: "ventas.QueryExportClientes",
  role: "export",
  query: true,
  entities: ["Cliente"],
  targets: {},
  streamed: true,
});

const activos = defineList(clientes, {
  id: "activos",
  title: "Activos",
  criteria: { selection: { field: "active", operator: "=", value: true } },
});

test("a tree's first page is read on a server as the screen asks it, and exports every level", async () => {
  const { transport, asked } = spied();
  const exported: unknown[] = [];
  const spying: OperationTransport = {
    ...transport,
    call: async (operation, input) => {
      if (operation !== exportsClientes) return transport.call(operation, input);
      exported.push((input as { criteria: Criteria }).criteria.selection);
      throw new Error("nothing to save here");
    },
  };
  const conExportar = { ...clientes.collection, export: exportsClientes };
  let collection: Collection<Cliente> | undefined;
  let exports: ReturnType<typeof useListExport> = null;
  function Arbol() {
    collection = useCollection(conExportar, { pageSize: 5, tree: "tax_id" });
    exports = useListExport(collection, true);
    return null;
  }
  onServer(spying, <Arbol />);
  await readFirstPage(
    clientes.collection,
    { pageSize: 5, tree: "tax_id" },
    { operations: transport },
  );
  (exports as DockAction | null)?.onSelect?.();

  assert.deepEqual(asked, [{ route: "/clientes", criteria: collection?.question }]);
  assert.deepEqual(collection?.question.selection, {
    field: "tax_id",
    operator: "is null",
    value: true,
  });
  assert.deepEqual(exported, [undefined]);
});

test("a tree that opens grouped is read flat on the server too", async () => {
  const { transport, asked } = spied();
  const named = defineList(clientes, {
    id: "by-city",
    title: "Clientes por ciudad",
    tree: "tax_id",
    groupBy: [{ field: "city" }],
  });
  let question: Collection<Cliente>["question"] | undefined;
  function Grouped() {
    question = useCollection(named).question;
    return null;
  }
  onServer(transport, <Grouped />);
  await readFirstPage(named, {}, { operations: transport });
  assert.deepEqual(asked[0]?.criteria, question);
  assert.equal(question?.selection, undefined);
});

test("a collection renders on the server the page read there, its rows in the HTML", async () => {
  const { transport, asked } = spied();
  const page = await readFirstPage(
    clientes.collection,
    { pageSize: 3 },
    { operations: transport },
  );

  function Clientes() {
    const collection = useCollection(clientes.collection, { pageSize: 3, page });
    return (
      <ul>
        {collection.rows.map((one) => (
          <li key={one.id}>{one.name}</li>
        ))}
      </ul>
    );
  }
  const html = onServer(transport, <Clientes />);

  assert.equal(page.rows.length, 3);
  for (const one of page.rows) assert.ok(html.includes(one.name), `${one.name} in the HTML`);
  assert.equal(asked.length, 1, "only the loader's read: rendering asked nothing");
});

test("without a page, a collection renders on the server as not yet read, instead of failing", () => {
  const { transport, asked } = spied();
  function Clientes() {
    const collection = useCollection(clientes.collection);
    return <p>{`${collection.status}:${collection.rows.length}`}</p>;
  }

  assert.equal(onServer(transport, <Clientes />), "<p>idle:0</p>");
  assert.equal(asked.length, 0);
});

test("the first page read on a server asks the very question of the screen: cut, criteria and page size", async () => {
  const { transport, asked } = spied();
  const own = {
    pageSize: 5,
    criteria: { selection: { field: "city", operator: "=", value: "La Paz" } },
  } as const;
  let question: Collection<Cliente>["question"] | undefined;
  function Activos() {
    question = useCollection(activos, own).question;
    return null;
  }
  onServer(transport, <Activos />);
  await readFirstPage(activos, own, { operations: transport });

  const criteria = firstQuestion(activos, own);
  assert.deepEqual(asked, [{ route: "/clientes", criteria }]);
  assert.deepEqual(question, criteria);
  assert.equal(criteria.pagination?.limit, 5);
  // Its own cut and the screen's, both.
  assert.equal((criteria.selection as { all?: unknown[] }).all?.length, 2);
});
