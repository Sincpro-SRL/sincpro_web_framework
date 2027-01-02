"use client";

import type { Collection } from "@sincpro/client-framework/react";
import { type PivotReading, usePivot } from "@sincpro/client-framework/react";
import type { PivotAxes } from "@sincpro/client-framework/records";
import {
  type DrawnPivot,
  pivotOf,
} from "@sincpro/web-framework/domains/collections/services/pivot";
import type { Pivot } from "@sincpro/web-ui";
import { useMemo } from "react";

/** How a crossing is being read, and what web-ui draws of it: `null` while none is asked for. */
export type FoldedPivotReading<T extends object = object> = Pick<
  PivotReading<T>,
  "status" | "error" | "reload" | "rowsCount"
> &
  Pick<DrawnPivot<T>, "rowOf" | "columnOf"> & { pivot: Pivot | null };

/**
 * A list's set crossed by two sides — counted and worked out by whoever has the rows, over every one
 * that matches — as the `Pivot` web-ui draws: its grid (`PivotTable`), its list (`List.Pivot folded`)
 * and, through `chartFromPivot`, its `Chart`.
 *
 *     const { status, pivot, rowOf } = useFoldedPivot(collection, {
 *       rows: [["invoice_date", "month"]],
 *       columns: "state",
 *       measures: { "Average ticket": measure.avg("amount_total") },
 *     });
 *     <BarList data={chartFromPivot(pivot)} onPoint={(key) => open(rowOf(key)?.total.criteria)} />
 *
 * `null` axes ask for nothing: a face nobody looks at. While it is read again the last crossing
 * stays, as `usePivot`'s rows do — `status` says it is an old one.
 *
 * Context: it is the same `Pivot` while nothing it is read from changed. A chart draws every mark
 * again when it is handed another one, and each screen made a new one on every draw.
 */
export function useFoldedPivot<T extends object, const Name extends string = string>(
  collection: Collection<T>,
  axes: PivotAxes<NoInfer<T>, Name> | null,
): FoldedPivotReading<T> {
  const { status, error, reload, figures, ...crossing } = usePivot(collection, axes);
  const { rows, columns, levels, cellOf, total, rowsCount } = crossing;
  const { meta, locale } = collection;
  const { pivot, rowOf, columnOf } = useMemo(
    () =>
      pivotOf<T>(
        { rows, columns, levels, cellOf, total, rowsCount, figures },
        { meta, locale },
      ),
    [rows, columns, levels, cellOf, total, rowsCount, figures, meta, locale],
  );
  return {
    status,
    error,
    reload,
    rowsCount,
    pivot: axes === null ? null : pivot,
    rowOf,
    columnOf,
  };
}
