"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import type { GroupLevel } from "@sincpro/web-framework/core/list";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import type { EntityListProps } from "@sincpro/web-framework/web/list/entityList/props";
import {
  type FoldedPivotReading,
  useFoldedPivot,
} from "@sincpro/web-framework/web/list/useFoldedPivot";

const levelOf = (asked: string | GroupLevel): GroupLevel =>
  typeof asked === "string" ? { field: asked } : asked;

/** The set crossed by the two fields a list names. It is asked only while the pivot is the face on
 *  screen: `pivot` is `null` meanwhile. */
export function useListPivot<T extends AnyRecord, Operations extends EntityOperations>(
  listing: Listing<T, Operations>,
  asked: EntityListProps<T, Operations>["pivot"],
  isShown: boolean,
): FoldedPivotReading {
  return useFoldedPivot(
    listing,
    asked === undefined || !isShown
      ? null
      : {
          rows: levelOf(asked.rows),
          columns: levelOf(asked.columns),
          measures: asked.measures,
        },
  );
}
