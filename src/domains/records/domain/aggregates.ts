import {
  aggregateNameOf,
  type Aggregates,
  missingOfAggregates,
} from "@sincpro/client-framework/react";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { handInTyped } from "@sincpro/web-framework/domains/records/domain/handIn";
import type { DirtyState } from "@sincpro/web-ui";

/**
 * The «save / discard» of several aggregates, for `<Record dirty={…}>` or a bar of the
 * application's: `dirtyOf` for all of them. It says which ones it stores when they are more than
 * one, and while a required field is empty, which one and whose. What the last save left undone is
 * the client's `refusalOfAggregates`.
 *
 *     <Record identity={{ title: "Sale 42" }} dirty={dirtyOfAggregates(aggregates)}
 *       error={refusalOfAggregates(aggregates)}>
 */
export function dirtyOfAggregates(aggregates: Aggregates): DirtyState | undefined {
  const { pending, changes } = aggregates;
  if (pending.length === 0) return undefined;
  const copy = frameworkCopy().record;
  const missing = missingOfAggregates(aggregates);
  return {
    onSave: () => {
      handInTyped();
      void aggregates.save();
    },
    onDiscard: aggregates.discard,
    saving: aggregates.isSaving,
    changes: changes === 0 ? undefined : changes,
    detail: pending.length > 1 ? copy.savesTogether(pending.map(aggregateNameOf)) : undefined,
    blocked: missing.length === 0 ? undefined : copy.missing(missing),
  };
}
