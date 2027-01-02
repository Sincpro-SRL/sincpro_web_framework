import type { Collection, Groups } from "@sincpro/client-framework/react";
import { explain } from "@sincpro/client-framework/records";
import type { ReadingStatus } from "@sincpro/criteria";
import type { FoldedPivotReading } from "@sincpro/web-framework/domains/collections/services/useFoldedPivot";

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
 * Context: only the rows and the groups were looked at. A pivot that was refused was drawn as a
 * grid with nothing in it, which reads as «there is nothing», and one still being counted too.
 */
export function shownReadingOf<T extends object>({
  collection,
  groups,
  crossing,
}: {
  collection: Collection<T>;
  /** While the set is grouped. */
  groups: Groups<T> | null;
  /** While its pivot is the face on screen. */
  crossing: Pick<FoldedPivotReading, "status" | "error" | "reload" | "pivot"> | null;
}): ShownReading {
  // Without its model there is nothing to cross: what is missing is the collection's.
  if (crossing !== null && collection.meta !== null) {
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
    // Not asked yet — a page drawn on a server — is one being read, never one with nothing in it.
    status: collection.status === "idle" ? "loading" : collection.status,
    isEmpty: collection.rows.length === 0 && collection.viewport === undefined,
    error: collection.error,
    reload: collection.reload,
  };
}

/** web-ui `List`'s `state` of what is on screen. */
export function listStateOf({ status, isEmpty, error, reload }: ShownReading) {
  const refusal = status === "failed" ? explain(error) : null;
  return {
    // Only the FIRST reading shows the skeleton. Refining keeps what is on screen until the
    // answer comes — a row that vanished under the pointer lost a click — and `refreshing`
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
