import assert from "node:assert/strict";

import { archivedOfRef, scopeOfRef } from "@sincpro/client-framework";
import {
  defineList,
  listChooserRef,
  listingAsk,
  namedListOf,
  trashOf,
} from "@sincpro/web-framework";
import { ListScopeProvider, useListScope } from "@sincpro/web-framework/react/scope";
import { chooserScopeOf } from "@sincpro/web-framework/web/record/opening";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

import { facturas } from "../stories/support/ventas";

const delCliente = { field: "customer_id", operator: "=", value: "C-004" } as const;

test("a chooser over a named list carries its archived beside its selection, as a criteria does", () => {
  // A trash's scope is `archived: "only"`, no condition: carried as the selection alone, the
  // chooser offered the live records.
  assert.deepEqual(chooserScopeOf(trashOf(facturas), undefined), { archived: "only" });
  assert.deepEqual(chooserScopeOf(trashOf(facturas), { selection: delCliente }), {
    selection: delCliente,
    archived: "only",
  });
  // A bare entity says nothing of archived: the chooser's list keeps its own default.
  assert.deepEqual(chooserScopeOf(facturas, { selection: delCliente }), {
    selection: delCliente,
  });
  assert.deepEqual(chooserScopeOf(facturas, undefined), {});
});

test("the chooser's reference carries both parts, and reads each back", () => {
  const offered = chooserScopeOf(trashOf(facturas), { selection: delCliente });
  const ref = facturas.chooserRef("Glo", offered.selection, offered.archived);
  assert.deepEqual(scopeOfRef(ref), delCliente);
  assert.equal(archivedOfRef(ref), "only");
});

test("the list a chooser opens asks the archived its reference carried", () => {
  function Asked() {
    return <>{JSON.stringify(useListScope(facturas.key) ?? null)}</>;
  }
  const html = renderToString(
    <ListScopeProvider value={{ key: facturas.key, archived: "only" }}>
      <Asked />
    </ListScopeProvider>,
  );
  assert.equal(html, JSON.stringify({ archived: "only" }).replaceAll('"', "&quot;"));
  // The first page's question: the cut's archived, ANDed like any scope.
  const cut = { archived: "only" as const, selection: delCliente };
  assert.equal(listingAsk(facturas, {}, cut).criteria.archived, "only");
  // A named list's own archived holds: the cut narrows it, never widens it.
  assert.equal(
    listingAsk(trashOf(facturas), {}, { archived: "included" }).criteria.archived,
    "only",
  );
});

test("a named list is chosen in its own view: the list's kind, with what the entity's chooser carries", () => {
  const porCobrar = defineList(facturas, { id: "por-cobrar", title: "Por cobrar" });
  const ref = listChooserRef(porCobrar, "Glo", delCliente, "only");
  const own = facturas.chooserRef("Glo", delCliente, "only");
  assert.equal(ref.kind, porCobrar.ref().kind);
  assert.equal(ref.domain, facturas.domain);
  assert.deepEqual(ref.params, own.params);
  assert.deepEqual(scopeOfRef(ref), delCliente);
  assert.equal(archivedOfRef(ref), "only");
});

test("a chooser hears of the named list a picker chooses from, and of none for a bare entity", () => {
  const porCobrar = defineList(facturas, { id: "por-cobrar", title: "Por cobrar" });
  assert.equal(namedListOf(porCobrar)?.key, porCobrar.key);
  assert.equal(namedListOf(facturas), undefined);
});
