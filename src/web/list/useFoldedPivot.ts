"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import type { GroupLevel } from "@sincpro/web-framework/core/list";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import {
  type PivotAxes,
  type PivotReading,
  usePivot,
} from "@sincpro/web-framework/react/usePivot";
import { useSameList } from "@sincpro/web-framework/react/useSameList";
import { pivotOf } from "@sincpro/web-framework/web/list/pivot";
import type { Pivot } from "@sincpro/web-ui";
import { useMemo } from "react";

/** How a crossing is being read, and what web-ui draws of it: `null` while none is asked for. */
export type FoldedPivotReading = Pick<
  PivotReading<AnyRecord>,
  "status" | "error" | "reload"
> & {
  pivot: Pivot | null;
};

/**
 * A list's set crossed by two fields — folded by the server over every row that matches — as the
 * `Pivot` web-ui draws: its grid (`PivotTable`), its list (`List.Pivot folded`) and, through
 * `chartFromPivot`, its `Chart`.
 *
 *     const { status, pivot } = useFoldedPivot(listing, {
 *       rows: { field: "invoice_date", grain: "month" },
 *       columns: { field: "state" },
 *       measures: ["amount_total"],
 *     });
 *
 * `null` axes ask for nothing: a face nobody looks at. While it is read again the last crossing
 * stays, as `usePivot`'s rows do — `status` says it is an old one.
 *
 * Context: it is the same `Pivot` while nothing it is read from changed. A chart draws every mark
 * again when it is handed another one, and each screen made a new one on every draw.
 */
export function useFoldedPivot<T extends AnyRecord, Operations extends EntityOperations>(
  listing: Listing<T, Operations>,
  axes: PivotAxes | null,
): FoldedPivotReading {
  const reading = usePivot(listing, axes);
  const { status, error, reload, crossed, columns: byColumn, measures } = reading;
  const { meta, locale } = listing;
  const measured = useSameList(measures);
  // Written inline they are new on every draw: what they say is what is compared.
  const crossing = axes === null ? null : JSON.stringify([axes.rows, axes.columns]);
  const pivot = useMemo(() => {
    if (crossing === null) return null;
    const [rows, columns] = JSON.parse(crossing) as [GroupLevel, GroupLevel];
    return pivotOf({ crossed, byColumn, rows, columns, measures: measured, meta, locale });
  }, [crossing, crossed, byColumn, measured, meta, locale]);
  return { status, error, reload, pivot };
}
