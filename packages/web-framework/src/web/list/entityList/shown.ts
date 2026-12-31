import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord, ReadingStatus } from "@sincpro/criteria";
import { explain } from "@sincpro/web-framework/core/explain";
import type { Groups } from "@sincpro/web-framework/react/useGroups";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import type { FoldedPivotReading } from "@sincpro/web-framework/web/list/useFoldedPivot";

/** What a list has on screen, whatever it is: how it is being read, whether any of it is in hand,
 *  and how to ask for it again. */
export type ShownReading = {
  status: ReadingStatus | "idle";
  isEmpty: boolean;
  error: unknown;
  reload: () => void;
};

/**
 * What a list has on screen: the crossing of its pivot, its groups, or its rows. It is what the
 * list waits for, what it says was refused, and what «Reintentar» asks again.
 *
 * Context: only the rows and the groups were looked at. A pivot the server refused was drawn as a
 * grid with nothing in it, which reads as «there is nothing», and one still being counted too.
 */
export function shownReadingOf<T extends AnyRecord, Operations extends EntityOperations>({
  listing,
  groups,
  crossing,
}: {
  listing: Listing<T, Operations>;
  /** While the set is grouped. */
  groups: Groups<T> | null;
  /** While its pivot is the face on screen. */
  crossing: FoldedPivotReading | null;
}): ShownReading {
  // Without its model there is nothing to cross: what is missing is the listing's.
  if (crossing !== null && listing.meta !== null) {
    const { status, error, reload, pivot } = crossing;
    return {
      status: status === "idle" ? "loading" : status,
      isEmpty: pivot === null || pivot.rows.keys.length === 0,
      error,
      reload,
    };
  }
  if (groups !== null)
    return {
      status: groups.status,
      isEmpty: groups.buckets.length === 0,
      error: groups.error,
      reload: groups.reload,
    };
  return {
    status: listing.status,
    isEmpty: listing.rows.length === 0 && listing.viewport === undefined,
    error: listing.error,
    reload: listing.reload,
  };
}

/** web-ui `List`'s `state` of what is on screen. */
export function listStateOf({ status, isEmpty, error, reload }: ShownReading) {
  const refusal = status === "failed" ? explain(error) : null;
  return {
    // Only the FIRST reading shows the skeleton. Refining keeps what is on screen until the
    // server answers — a row that vanished under the pointer lost a click — and `refreshing`
    // draws a quiet bar over it: asking, not gone.
    loading: status === "loading" && isEmpty,
    refreshing: status === "loading" && !isEmpty,
    error:
      refusal === null
        ? null
        : [refusal.heading, refusal.sentence].filter(Boolean).join(". "),
    // Offered only when asking again can help: «you have no access» does not change.
    onRetry: refusal?.retryable === true ? reload : undefined,
  };
}
