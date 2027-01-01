"use client";

import type { Collection } from "@sincpro/client-framework/react";
import { useGlobalContext } from "@sincpro/client-framework/react";
import { keyFieldOf, trailKeyOf } from "@sincpro/client-framework/records";
import type { AnyRecord, Criteria } from "@sincpro/criteria";
import type { WorkspaceApi } from "@sincpro/web-composer";
import { useEffect, useId } from "react";

/** How many lists' trails are kept: the records opened from the last fifty lists page on. */
const TRAILS = 50;

/**
 * The trail a record opened from this list walks on: «3 / 64» and its neighbours.
 *
 * Kept current with the page on screen, so the row and its name (`RecordLink`) open the same
 * reference and the record finds where it came from. Never forgotten when the list unmounts —
 * the record it opened replaced it and still walks on it — so the oldest go past a ceiling
 * instead: one per list ever shown, fifty at most.
 */
export function useListTrail<T extends AnyRecord>(
  collection: Collection<T>,
  api: WorkspaceApi | undefined,
  idOf: (row: T) => string,
): string {
  const { trails } = useGlobalContext();
  const trailKey = trailKeyOf(useId());
  useEffect(() => {
    if (api === undefined) return;
    const pages = collection.paging === "pages";
    trails.set(trailKey, {
      collection: collection.definition,
      params: collection.params,
      question: collection.question as Criteria,
      key: keyFieldOf(collection.meta ?? collection.definition),
      ids: collection.rows.map(idOf),
      offset: pages ? Math.max(0, collection.page.from - 1) : 0,
      size: collection.page.size,
      cursors: pages ? collection.page.cursors : [null],
      after: pages ? collection.page.after : null,
      total: pages ? (collection.count?.value ?? null) : collection.rows.length,
    });
    for (const old of trails.keys()) {
      if (trails.size <= TRAILS) break;
      if (old !== trailKey) trails.delete(old);
    }
    // The page on screen is what the trail is: its rows, its cursors, its count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    api,
    trails,
    trailKey,
    collection.rows,
    collection.count,
    collection.page.from,
    collection.page.after,
  ]);
  return trailKey;
}
