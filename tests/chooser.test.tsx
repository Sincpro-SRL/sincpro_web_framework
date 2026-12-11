import assert from "node:assert/strict";

import { archivedOfRef, scopeOfRef } from "@sincpro/client-framework";
import { listingAsk, trashOf } from "@sincpro/web-framework";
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
