"use client";

import type { CollectionDefinition } from "@sincpro/client-framework";
import type { CollectionCommands } from "@sincpro/client-framework/collections";
import { type Definition, isDefinedBy } from "@sincpro/client-framework/contracts";
import type { Collection } from "@sincpro/client-framework/react";
import type { CollectionListState } from "@sincpro/web-framework/domains/collections/components/collectionList/useCollectionList";
import { part } from "@sincpro/web-framework/domains/common/entrypoints";
import { createContext, type ReactNode, useContext } from "react";

/** What a list holds, for its parts and for the blocks an application writes in it. */
export const ListContext = createContext<CollectionListState | null>(null);

/** The list around a piece written inside it, which says so where there is none. */
export function useListState(piece: string): CollectionListState {
  const state = useContext(ListContext);
  if (state === null) throw new Error(`${piece} is used inside a CollectionList.`);
  return state;
}

/** What has a collection: an entity is one, and a list does not know it. */
type HasCollection<T extends object, Commands> = {
  readonly key: string;
  readonly collection: CollectionDefinition<T, Commands>;
};

/**
 * The collection of the list around it, for a block the application writes inside a
 * `CollectionList` — a map of the same set, a summary over its page.
 *
 *     function InvoicesMap() {
 *       const shown = useScreenCollection(invoices);
 *       return <Map points={shown.rows.map(pointOf)} />;
 *     }
 *
 * Asked for by a collection, a named list or an entity, it is the list of that one, or an error:
 * never the rows of another read as if they were its own. Of rows that nobody defined — an array in
 * hand — it is asked by their type, `useScreenCollection<Invoice>()`, and is whichever is around.
 */
export function useScreenCollection<T extends object, Commands = CollectionCommands>(
  of: CollectionDefinition<T, Commands> | HasCollection<T, Commands>,
): Collection<T, Commands>;
export function useScreenCollection<T extends object>(of?: Definition<T>): Collection<T>;
export function useScreenCollection<T extends object>(of?: Definition<T>): Collection<T> {
  const { collection } = useListState("useScreenCollection");
  const { definition } = collection;
  if (of !== undefined && !isDefinedBy(definition, of))
    throw new Error(
      `useScreenCollection("${of.key}") is read inside its list: the one around is of ` +
        `"${definition.key}".`,
    );
  return collection as Collection<T>;
}

/** The kind of the parts a tree CONTRIBUTES: written alone, they add to the default tree. */
export const CONTRIBUTION = "contribution";

/** A part of the list, resolved against its state. */
export function listPart<Props>(
  name: string,
  resolve: (props: Props, state: CollectionListState) => ReactNode,
  kind?: string,
) {
  return part<Props, CollectionListState>(`CollectionList.${name}`, resolve, kind);
}
