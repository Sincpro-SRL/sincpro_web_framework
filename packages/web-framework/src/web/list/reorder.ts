"use client";

import { targeted } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { withTargetsOf } from "@sincpro/web-framework/core/edit";
import {
  movesFor,
  placed,
  type Reordering,
  reorderingOf,
} from "@sincpro/web-framework/core/reorder";
import { useGlobalContext } from "@sincpro/web-framework/react/globalContext";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { useEffect, useMemo, useState } from "react";

/**
 * A list put in order by hand, as its table follows it: where rows may move, the move, and why
 * it was refused.
 */
export type Reorder<T> = {
  /** Where the rows may move — `undefined`: they may not, here and now. */
  reordering: Reordering | undefined;
  /** The listing's rows, with a move still travelling already in its place. */
  rows: readonly T[];
  /** Puts `id` in front of `before` (`null`: the end). Absent while the rows cannot move. */
  move?: (id: string, before: string | null) => void;
  /** The last refusal of a write, until `dismiss`. */
  error: unknown;
  /** The last drop landed outside the row's group, and nothing was written. */
  elsewhere: boolean;
  dismiss: () => void;
};

/**
 * A listing's rows put in their order by hand: when they may be dragged (`reorderingOf`), the
 * rows as the screen shows them while a move travels, and the move itself — one `Edit` of the
 * record moved through its entity's `edit` operation, or one per row when its group is respaced.
 *
 *     const reorder = useReorder(listing, idOf);
 *     <List.Table onReorder={reorder.move} />   // absent: no grip
 *
 * Context: the rule is `core/reorder.ts`; this only sends it. The row moves on screen at once;
 * the list is read again when the writes are done — and also when one is refused (someone else
 * moved it: `StaleAggregate`), so the screen goes back to what is stored and says why.
 */
export function useReorder<T extends AnyRecord>(
  listing: Listing<T>,
  keyOf: (row: T) => string,
  /** `false` while the screen does not allow it (grouped, choosing). */
  allowed = true,
): Reorder<T> {
  const { operations } = useGlobalContext();
  const { entity, meta, order, rows: read } = listing;
  const editing = entity.operations.edit;
  const reordering = useMemo(
    () => (allowed && editing !== undefined ? reorderingOf(meta, order) : undefined),
    [allowed, editing, meta, order],
  );
  const [shown, setShown] = useState<readonly T[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [elsewhere, setElsewhere] = useState(false);
  // A new reading is what is stored: it replaces the order a move showed ahead of it.
  useEffect(() => setShown(null), [read]);
  const rows = shown ?? read;

  const move =
    reordering === undefined || editing === undefined
      ? undefined
      : (id: string, before: string | null) => {
          const moves = movesFor(rows, keyOf, reordering, id, before);
          if (moves === "elsewhere") {
            setElsewhere(true);
            return;
          }
          if (moves.length === 0) return;
          setElsewhere(false);
          setError(null);
          setShown(placed(rows, keyOf, id, before));
          void (async () => {
            try {
              for (const one of moves) {
                const row: AnyRecord =
                  rows.find((candidate) => keyOf(candidate) === one.id) ?? {};
                const edit = targeted(entity, editing, one.id, {
                  id: one.id,
                  values: { [reordering.handle]: one.value },
                  changed: [reordering.handle],
                  version: 0,
                  ...(typeof row["version"] === "number"
                    ? { origin_version: row["version"] }
                    : {}),
                  action: "save",
                });
                await operations.call(editing, withTargetsOf(editing, row, edit));
              }
            } catch (failure) {
              setError(failure);
            } finally {
              listing.reload();
            }
          })();
        };

  return {
    reordering,
    rows,
    move,
    error,
    elsewhere,
    dismiss: () => {
      setError(null);
      setElsewhere(false);
    },
  };
}
