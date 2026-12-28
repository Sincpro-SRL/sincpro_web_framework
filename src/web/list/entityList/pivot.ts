"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import type { GroupLevel } from "@sincpro/web-framework/core/list";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { type PivotAxes, usePivot } from "@sincpro/web-framework/react/usePivot";
import type { EntityListProps } from "@sincpro/web-framework/web/list/entityList/props";
import { pivotOf } from "@sincpro/web-framework/web/list/pivot";
import type { Pivot } from "@sincpro/web-ui";

const levelOf = (asked: string | GroupLevel): GroupLevel =>
  typeof asked === "string" ? { field: asked } : asked;

/** The set crossed by two fields, as the server folded it. It is asked only while the pivot is the
 *  face on screen; `null` meanwhile. */
export function useListPivot<T extends AnyRecord, O extends EntityOperations>(
  listing: Listing<T, O>,
  asked: EntityListProps<T, O>["pivot"],
  isShown: boolean,
): Pivot | null {
  const axes: PivotAxes | null =
    asked === undefined || !isShown
      ? null
      : {
          rows: levelOf(asked.rows),
          columns: levelOf(asked.columns),
          measures: asked.measures,
        };
  const { crossed, columns: byColumn, measures } = usePivot(listing, axes);
  return axes === null
    ? null
    : pivotOf({
        crossed,
        byColumn,
        rows: axes.rows,
        columns: axes.columns,
        measures,
        meta: listing.meta,
        locale: listing.locale,
      });
}
