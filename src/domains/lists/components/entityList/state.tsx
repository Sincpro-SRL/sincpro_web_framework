"use client";

import type { Entity } from "@sincpro/client-framework";
import type { Listing } from "@sincpro/client-framework/react";
import type { AnyRecord } from "@sincpro/criteria";
import { part } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import type { EntityListState } from "@sincpro/web-framework/domains/lists/components/entityList/useEntityList";
import { createContext, type ReactNode, useContext } from "react";

/** What a list holds, for its parts and for the blocks an application writes in it. */
export const ListContext = createContext<EntityListState | null>(null);

/** The list around a piece written inside it, which says so where there is none. */
export function useListState(piece: string): EntityListState {
  const state = useContext(ListContext);
  if (state === null) throw new Error(`${piece} is used inside an EntityList.`);
  return state;
}

/**
 * The listing on the list around it, for a block the application writes inside an
 * `EntityList` — a map of the same set, a summary over its page. The entity is only its type.
 *
 *     function InvoicesMap() {
 *       const invoices = useScreenListing(facturas);
 *       return <Map points={invoices.rows.map(pointOf)} />;
 *     }
 */
export function useScreenListing<T extends AnyRecord>(_entity?: Entity<T>): Listing<T> {
  return useListState("useScreenListing").listing as Listing<T>;
}

/** The kind of the parts a tree CONTRIBUTES: written alone, they add to the default tree. */
export const CONTRIBUTION = "contribution";

/** A part of the list, resolved against its state. */
export function listPart<Props>(
  name: string,
  resolve: (props: Props, state: EntityListState) => ReactNode,
  kind?: string,
) {
  return part<Props, EntityListState>(`EntityList.${name}`, resolve, kind);
}
