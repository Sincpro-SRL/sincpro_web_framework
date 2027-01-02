import assert from "node:assert/strict";

import {
  memoryTransport,
  type OperationTransport,
  restOperations,
} from "@sincpro/client-framework";
import { scopeNameOf, scopeOfRef, trashOf } from "@sincpro/client-framework/entities";
import type { ViewProps } from "@sincpro/web-composer";
import { entityView } from "@sincpro/web-framework";
import { searchedIn } from "@sincpro/web-framework/domains/workspace/services/viewSearch";
import { test } from "vitest";

import { cuentas, inscripciones, servidorColegio } from "../../../../stories/support/colegio";
import { metasOfTables } from "../../../../stories/support/entidad";
import { facturaMeta, facturas } from "../../../../stories/support/ventas";

function asking() {
  const asked: { identity: string; input: unknown }[] = [];
  const operations: OperationTransport = {
    call: async (operation, input) => {
      asked.push({ identity: operation.identity, input });
      return { records: [] } as never;
    },
  };
  return { operations, asked };
}

test("⌘K searches the scope the view declares, not the bare list", async () => {
  const { operations, asked } = asking();
  const view = entityView(facturas, {
    operations,
    name: "Facturas",
    meta: facturaMeta,
    search: { input: { company: "acme" } },
  });
  await view.search?.("F-2026");
  assert.equal(asked.length, 1);
  assert.equal(asked[0]?.identity, facturas.collection.search.identity);
  assert.equal((asked[0]?.input as { company?: string }).company, "acme");
});

test("a view with nobody of its own is searched by whoever answers its workspace, each its own", async () => {
  const view = entityView(facturas, { name: "Facturas", meta: facturaMeta });
  await assert.rejects(
    async () => view.search?.("F-2026"),
    /Nobody answers ventas.QueryFacturas here: give GlobalContext its operations/,
  );
  // Two on one page, each over its server: one never searches the other's.
  const [bolivia, peru] = [asking(), asking()];
  const [enBolivia, enPeru] = [bolivia, peru].map(({ operations }) =>
    searchedIn(view, { metas: null, operations }),
  );
  await enBolivia?.search?.("F-1");
  assert.deepEqual([bolivia.asked.length, peru.asked.length], [1, 0]);
  await enPeru?.search?.("F-1");
  assert.deepEqual([bolivia.asked.length, peru.asked.length], [1, 1]);
  assert.equal(
    await enPeru?.load(),
    await view.load(),
    "the same screen: only its search is its",
  );
  // One that says who answers it asks nobody else.
  const own = asking();
  const alone = entityView(facturas, {
    operations: own.operations,
    name: "Facturas",
    meta: facturaMeta,
  });
  await searchedIn(alone, { metas: null, operations: bolivia.operations }).search?.("F-1");
  assert.deepEqual([own.asked.length, bolivia.asked.length], [1, 1]);
});

test("the screens arrive when the view first opens, once", async () => {
  const { operations } = asking();
  let loads = 0;
  const Screen = (_: ViewProps) => null;
  const view = entityView(facturas, {
    operations,
    name: "Facturas",
    load: async () => {
      loads += 1;
      return { list: Screen };
    },
  });
  assert.equal(loads, 0, "declaring the view loads nothing");
  const first = await view.load();
  const again = await view.load();
  assert.equal(loads, 1);
  assert.equal(first, again, "the same component: a second open does not remount it");
});

test("a chunk that failed to arrive is asked again", async () => {
  const { operations } = asking();
  let loads = 0;
  const view = entityView(facturas, {
    operations,
    name: "Facturas",
    load: async () => {
      loads += 1;
      if (loads === 1) throw new Error("offline");
      return {};
    },
  });
  await assert.rejects(view.load());
  await view.load();
  assert.equal(loads, 2);
});

test("what a reference reads as before its view names it", () => {
  const { operations } = asking();
  const view = entityView(facturas, { operations, name: "Facturas", meta: facturaMeta });
  const title = view.title!;
  // The list is the view's name; under a named cut, whose it is.
  assert.equal(title(facturas.ref()), "Facturas");
  const cut = { field: "customer_id", operator: "=", value: "C-004" } as const;
  assert.equal(title(facturas.listRef(cut, "Globex Bolivia")), "Facturas · Globex Bolivia");
  assert.equal(title(facturas.listRef(cut)), "Facturas");
  // A record: its key when a person reads it, the view's name when it is a machine's.
  assert.equal(title(facturas.ref("F-2026-0004")), "F-2026-0004");
  assert.equal(title(facturas.ref("0192f5e0a1b27c3d8e4f5a6b7c8d9e0f")), "Facturas");
});

test("a list opened under a cut carries the cut and its name", () => {
  const cut = { field: "customer_id", operator: "=", value: "C-004" } as const;
  const ref = facturas.listRef(cut, "Globex Bolivia");
  assert.equal(ref.id, undefined);
  assert.deepEqual(scopeOfRef(ref), cut);
  assert.equal(scopeNameOf(ref), "Globex Bolivia");
  assert.equal(scopeNameOf(facturas.listRef(cut)), undefined);
});

test("an entity's trash is its own list asking the archived records only, offering restore", () => {
  const trash = trashOf(facturas);
  assert.equal(trash.trash, true);
  assert.equal(trash.entity, facturas);
  assert.equal(trash.key, "ventas:factura-trash");
  assert.deepEqual(trash.opening.criteria, { archived: "only" });
  assert.equal(trashOf(facturas, { title: "Anuladas" }).title, "Anuladas");
});

test("⌘K says what each hit is, and beside it its description — never its key", async () => {
  const servidor = servidorColegio();
  const operations = restOperations(memoryTransport(servidor.tables));
  const meta = metasOfTables(servidor.tables)[inscripciones.key];
  const view = entityView(inscripciones, { operations, name: "Inscripciones", meta });
  const [hit] = (await view.search?.("María")) ?? [];
  assert.equal(hit?.label, "María Fernanda Apaza Quispe");
  assert.equal(hit?.detail, "Excel para contadores");
  // The model's own name, singular.
  assert.equal(view.noun, "Inscripción");
});

test("⌘K's noun is the view's when it declares one, and none without a model's name", async () => {
  const servidor = servidorColegio();
  const operations = restOperations(memoryTransport(servidor.tables));
  const meta = metasOfTables(servidor.tables)[cuentas.key];
  const declared = entityView(cuentas, { operations, name: "Cuentas", noun: "Cuenta", meta });
  assert.equal(declared.noun, "Cuenta");
  const unnamed = entityView(cuentas, { operations, name: "Cuentas", meta });
  const [hit] = (await unnamed.search?.("María")) ?? [];
  // Never the plural list name as one record's kind, never its key beside it.
  assert.equal(unnamed.noun, undefined);
  assert.equal(hit?.detail, undefined);
});
