"use client";

import type { Collection } from "@sincpro/client-framework/react";
import type { AnyRecord } from "@sincpro/criteria";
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

/**
 * The collection of the list around it, for a block the application writes inside a
 * `CollectionList` — a map of the same set, a summary over its page. What it is handed is only its
 * type: a collection, a record or an entity.
 *
 *     function InvoicesMap() {
 *       const shown = useScreenCollection(invoices);
 *       return <Map points={shown.rows.map(pointOf)} />;
 *     }
 */
export function useScreenCollection<T extends AnyRecord>(_of?: {
  readonly _record?: T;
}): Collection<T> {
  return useListState("useScreenCollection").collection as Collection<T>;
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
