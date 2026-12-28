import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { fieldErrorsOf, refusalOf } from "@sincpro/web-framework/core/explain";
import {
  displayedNameOf,
  placeLabelOf,
  placeLabelsOf,
} from "@sincpro/web-framework/core/present";
import type { AggregateRecords } from "@sincpro/web-framework/react/aggregates/declaration";
import type { Aggregates } from "@sincpro/web-framework/react/aggregates/useAggregates";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import { handInTyped } from "@sincpro/web-framework/web/record/handIn";
import type { DirtyState } from "@sincpro/web-ui";

/**
 * The «save / discard» of several aggregates, for `<Record dirty={…}>` or a bar of the
 * application's: `dirtyOf` for all of them. It says which ones it stores when they are more than
 * one, and while a required field is empty, which one and whose.
 *
 *     <Record identity={{ title: "Sale 42" }} dirty={dirtyOfAggregates(aggregates)}
 *       error={refusalOfAggregates(aggregates)}>
 */
export function dirtyOfAggregates<Records extends AggregateRecords>(
  aggregates: Aggregates<Records>,
): DirtyState | undefined {
  const { pending, missing, changes } = aggregates;
  if (pending.length === 0) return undefined;
  const copy = frameworkCopy().record;
  const isSeveral = pending.length > 1;
  const lacking = missing.flatMap(({ reading, fields }) => {
    const labels = placeLabelsOf(reading.meta, fields, reading.edit.values, reading.locale);
    return isSeveral ? labels.map((one) => `${one} (${aggregateName(reading)})`) : labels;
  });
  return {
    onSave: () => {
      handInTyped();
      void aggregates.save();
    },
    onDiscard: aggregates.discard,
    saving: aggregates.saving,
    changes: changes === 0 ? undefined : changes,
    detail: isSeveral ? copy.savesTogether(pending.map(aggregateName)) : undefined,
    blocked: lacking.length === 0 ? undefined : copy.missing(lacking),
  };
}

/**
 * What the last save of several left undone, in a sentence: which one was refused and why, and
 * which ones were stored before it — or, stored by one use case, that none was. `null` when it left
 * nothing.
 */
export function refusalOfAggregates<Records extends AggregateRecords>({
  outcome,
  pending,
}: Aggregates<Records>): string | null {
  if (outcome === null || outcome.isComplete) return null;
  const { refused, saved } = outcome;
  const copy = frameworkCopy().record;
  const said = (names: readonly RecordReading<AnyRecord>[], reason: string) =>
    `${copy.refusedTogether(names.map(aggregateName), saved.map(aggregateName))} ${reason}`.trim();
  if (refused === null)
    return pending.length === 0
      ? null
      : said(pending, outcome.failure == null ? "" : refusalOf(outcome.failure));
  const { conflict, failure, missing } = refused.edit;
  // An empty required field is said beside the save, which waits for it.
  if (missing.length > 0) return null;
  return said([refused], conflict ? copy.conflict : failure == null ? "" : reasonOf(refused));
}

/** Why one was refused: what the server said of its fields, which is what to correct — and nothing
 *  once they were written again —, or of the whole. */
function reasonOf({ edit, meta, locale }: RecordReading<AnyRecord>): string {
  if (Object.keys(fieldErrorsOf(edit.failure)).length === 0) return refusalOf(edit.failure);
  return Object.entries(edit.errors)
    .map(([place, message]) => {
      const label = placeLabelOf(meta, place, edit.values, locale);
      return label === undefined ? message : `${label}: ${message}`;
    })
    .join(" ");
}

/** An aggregate in a sentence about several: «Invoice F-118», or «Invoice» while it is new. */
function aggregateName({ meta, record, isNew, locale }: RecordReading<AnyRecord>): string {
  const model = nameOf(meta, locale);
  const name = isNew || record === null ? "" : (displayedNameOf(meta, record, locale) ?? "");
  if (name === "") return model;
  return name.toLowerCase().startsWith(model.toLowerCase()) ? name : `${model} ${name}`;
}
