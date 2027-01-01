import assert from "node:assert/strict";

import {
  memoryTransport,
  operation,
  type OperationTransport,
  restOperations,
} from "@sincpro/client-framework";
import type { Criteria } from "@sincpro/criteria";
import {
  defineList,
  GlobalContext,
  installFrameworkCopy,
  type Listing,
  listingAsk,
  readListing,
  SPANISH_FRAMEWORK_COPY,
  useListing,
} from "@sincpro/web-framework";
import { useListExport } from "@sincpro/web-framework/domains/lists/services/export";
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
  scope: { selection: { field: "active", operator: "=", value: true } },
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
  const conExportar = {
    ...clientes,
    operations: { ...clientes.operations, export: exportsClientes },
  };
  let listing: Listing<Cliente> | undefined;
  let exports: ReturnType<typeof useListExport> = null;
  function Arbol() {
    listing = useListing(conExportar, { pageSize: 5, tree: "parent_id" });
    exports = useListExport(listing, true);
    return null;
  }
  onServer(spying, <Arbol />);
  await readListing(transport, clientes, { pageSize: 5, tree: "parent_id" });
  (exports as DockAction | null)?.onSelect?.();

  assert.deepEqual(asked, [{ route: "/clientes", criteria: listing?.question }]);
  assert.deepEqual(listing?.question.selection, {
    field: "parent_id",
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
    tree: "parent_id",
    groupBy: [{ field: "city" }],
  });
  let question: Listing<Cliente>["question"] | undefined;
  function Grouped() {
    question = useListing(named).question;
    return null;
  }
  onServer(transport, <Grouped />);
  await readListing(transport, named);
  assert.deepEqual(asked[0]?.criteria, question);
  assert.equal(question?.selection, undefined);
});

test("a listing renders on the server the page read there, its rows in the HTML", async () => {
  const { transport, asked } = spied();
  const page = await readListing(transport, clientes, { pageSize: 3 });

  function Clientes() {
    const listing = useListing(clientes, { pageSize: 3, page });
    return (
      <ul>
        {listing.rows.map((one) => (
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

test("without a page, a listing renders on the server as not yet read, instead of failing", () => {
  const { transport, asked } = spied();
  function Clientes() {
    const listing = useListing(clientes);
    return <p>{`${listing.status}:${listing.rows.length}`}</p>;
  }

  assert.equal(onServer(transport, <Clientes />), "<p>idle:0</p>");
  assert.equal(asked.length, 0);
});

test("readListing asks the very question useListing asks: scope, criteria and page size", async () => {
  const { transport, asked } = spied();
  const own = {
    pageSize: 5,
    criteria: { selection: { field: "city", operator: "=", value: "La Paz" } },
  } as const;
  let question: Listing<Cliente>["question"] | undefined;
  function Activos() {
    question = useListing(activos, own).question;
    return null;
  }
  onServer(transport, <Activos />);
  await readListing(transport, activos, own);

  const { entity, input, criteria } = listingAsk(activos, own);
  assert.equal(entity, clientes);
  assert.deepEqual(input, {});
  assert.deepEqual(asked, [{ route: "/clientes", criteria }]);
  assert.deepEqual(question, criteria);
  assert.equal(criteria.pagination?.limit, 5);
});
