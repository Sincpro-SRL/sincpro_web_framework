import assert from "node:assert/strict";

import { firstQuestion } from "@sincpro/client-framework/collections";
import {
  archivedOfRef,
  listChooserRef,
  scopeOfRef,
  trashOf,
} from "@sincpro/client-framework/entities";
import { ListScopeProvider, useListScope } from "@sincpro/client-framework/screens";
import { defineList, EntityPicker, EntityTags } from "@sincpro/web-framework";
import { targetOf } from "@sincpro/web-framework/domains/entities/domain/target";
import { chooserScopeOf } from "@sincpro/web-framework/domains/relations/services/opening";
import type { ComponentProps, Dispatch, SetStateAction } from "react";
import { renderToString } from "react-dom/server";
import { test } from "vitest";

import { type Cliente, clientes, facturas } from "../../../../stories/support/ventas";

declare const setCustomer: Dispatch<SetStateAction<string>>;
declare const setCustomers: Dispatch<SetStateAction<string[]>>;
declare const setMaybe: Dispatch<SetStateAction<string | null>>;
declare const required: boolean;

/** An application's own picker, as every application writes one: the entity is said, the rest is the
 *  picker's. */
function CustomerPicker(props: Omit<ComponentProps<typeof EntityPicker<Cliente>>, "entity">) {
  return <EntityPicker entity={clientes} {...props} />;
}

/** What a picker of records hears, checked by the compiler: each `@ts-expect-error` fails the day the
 *  mistake compiles. It is never run. */
export const WHAT_COMPILES = () => (
  <>
    <EntityPicker entity={clientes} onChange={setCustomer} />
    <EntityPicker
      entity={clientes}
      onChange={(id, chosen) => setCustomer(chosen?.name ?? id)}
    />
    <EntityPicker entity={clientes} clearable onChange={setMaybe} />
    <EntityPicker entity={clientes} clearable={!required} onChange={(id) => setMaybe(id)} />
    {/* @ts-expect-error it says `null` to somebody who does not take it */}
    <EntityPicker entity={clientes} clearable onChange={setCustomer} />
    <CustomerPicker none="Sin cliente" onChange={(id) => setCustomer(id)} />
    <EntityTags entity={clientes} value={[]} onChange={setCustomers} />
    <EntityTags
      entity={clientes}
      value={[]}
      onChange={(keys, chosen) => setCustomers(keys.map((id) => chosen.get(id)?.name ?? id))}
    />
    <EntityTags
      entity={clientes}
      value={[]}
      // @ts-expect-error a record may not be in hand yet, and whoever reads it says what then
      onChange={(keys, chosen) => setCustomers(keys.map((id) => chosen.get(id).name))}
    />
  </>
);

const delCliente = { field: "customer_id", operator: "=", value: "C-004" } as const;

test("a chooser over a named list carries its archived beside its selection, as a criteria does", () => {
  // A trash's scope is `archived: "only"`, no condition: carried as the selection alone, the
  // chooser offered the live records.
  const { criteria: always } = trashOf(facturas).opening;
  assert.deepEqual(chooserScopeOf(always, undefined), { archived: "only" });
  assert.deepEqual(chooserScopeOf(always, { selection: delCliente }), {
    selection: delCliente,
    archived: "only",
  });
  // A bare entity says nothing of archived: the chooser's list keeps its own default.
  assert.deepEqual(chooserScopeOf(undefined, { selection: delCliente }), {
    selection: delCliente,
  });
  assert.deepEqual(chooserScopeOf(undefined, undefined), {});
});

test("the chooser's reference carries both parts, and reads each back", () => {
  const { criteria: always } = trashOf(facturas).opening;
  const offered = chooserScopeOf(always, { selection: delCliente });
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
  assert.equal(firstQuestion(facturas.collection, {}, cut).archived, "only");
  // A named list's own archived holds: the cut narrows it, never widens it.
  assert.equal(
    firstQuestion(trashOf(facturas), {}, { archived: "included" }).archived,
    "only",
  );
});

test("a named list is chosen in its own view: the list's kind, with what the entity's chooser carries", () => {
  const porCobrar = defineList(facturas, { id: "por-cobrar", title: "Por cobrar" });
  const ref = listChooserRef(porCobrar, "Glo", delCliente, "only");
  const own = facturas.chooserRef("Glo", delCliente, "only");
  assert.equal(ref.kind, porCobrar.ref().kind);
  assert.equal(ref.domain, facturas.boundedContext);
  assert.deepEqual(ref.params, own.params);
  assert.deepEqual(scopeOfRef(ref), delCliente);
  assert.equal(archivedOfRef(ref), "only");
});

test("a picker over a named list searches that list, and stores a new one as its entity does", () => {
  const porCobrar = defineList(facturas, { id: "por-cobrar", title: "Por cobrar" });
  const target = targetOf(porCobrar);
  assert.equal(target.collection?.key, porCobrar.key);
  assert.equal(target.record?.key, facturas.record.key);
  // Nobody draws that list: its chooser is the entity's own.
  assert.equal(target.whole?.key, facturas.key);
  assert.equal(targetOf(facturas), facturas);
});
