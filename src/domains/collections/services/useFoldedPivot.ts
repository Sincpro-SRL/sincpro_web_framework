"use client";

import type { Collection } from "@sincpro/client-framework/react";
import { type PivotAxes, type PivotReading, usePivot } from "@sincpro/client-framework/react";
import { type AnyRecord, type Level, readLevel } from "@sincpro/criteria";
import { pivotOf } from "@sincpro/web-framework/domains/collections/services/pivot";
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
 *     const { status, pivot } = useFoldedPivot(collection, {
 *       rows: ["invoice_date", "month"],
 *       columns: "state",
 *       measures: { "Average ticket": measure.avg("amount_total") },
 *     });
 *
 * `null` axes ask for nothing: a face nobody looks at. While it is read again the last crossing
 * stays, as `usePivot`'s rows do — `status` says it is an old one.
 *
 * Context: it is the same `Pivot` while nothing it is read from changed. A chart draws every mark
 * again when it is handed another one, and each screen made a new one on every draw.
 */
export function useFoldedPivot<T extends object>(
  collection: Collection<T>,
  axes: PivotAxes<NoInfer<T>> | null,
): FoldedPivotReading {
  const reading = usePivot(collection, axes);
  const { status, error, reload, crossed, columns: byColumn, figures } = reading;
  const { meta, locale } = collection;
  // Written inline they are new on every draw: what they say is what is compared.
  const crossing =
    axes === null ? null : JSON.stringify([readLevel(axes.rows), readLevel(axes.columns)]);
  const pivot = useMemo(() => {
    if (crossing === null) return null;
    const [rows, columns] = JSON.parse(crossing) as [Level, Level];
    return pivotOf({ crossed, byColumn, rows, columns, figures, meta, locale });
  }, [crossing, crossed, byColumn, figures, meta, locale]);
  return { status, error, reload, pivot };
}
