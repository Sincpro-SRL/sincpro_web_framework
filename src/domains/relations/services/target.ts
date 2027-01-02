"use client";

import type { MetaStore } from "@sincpro/client-framework/contracts";
import { entityFor } from "@sincpro/client-framework/entities";
import { useEntityFor } from "@sincpro/client-framework/screens";
import type { RelationTarget } from "@sincpro/web-framework/domains/relations/domain/target";

/**
 * Who a name in a structure stands for — `"sales.Customer"`, what a relation says it points at —,
 * among what the application declared (`GlobalContext entities`).
 *
 * Context: it is the only place, of all that draws a field, a list or a form, where the
 * application's entities are looked at. What is found is handed on as what a field points at, so
 * the rest works the same over a collection that has no name.
 */

/** What the application declared, for whoever is not a hook. */
type Declared = {
  readonly entities: Parameters<typeof entityFor>[0];
  readonly metas: Pick<MetaStore, "get">;
};

/** What `name` stands for; `undefined` when the application declared nothing of it. */
export function targetFor(
  { entities, metas }: Declared,
  name: string,
): RelationTarget | undefined {
  return entityFor(entities, name, metas.get);
}

/** What `name` stands for, for a piece that draws it. */
export function useTarget(name: string | undefined): RelationTarget | undefined {
  return useEntityFor(name);
}
