"use client";

import type { AnyRecord } from "@sincpro/criteria";
import type { HistoryEntry } from "@sincpro/web-framework/core/history";
import type { RecordSummary } from "@sincpro/web-framework/core/summary";
import { useHistory } from "@sincpro/web-framework/react/useHistory";
import { usePeopleOf } from "@sincpro/web-framework/react/usePeopleOf";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import { presentationOf } from "@sincpro/web-framework/web/entity/presentation";
import type { Stamp } from "@sincpro/web-framework/web/workspace/recordScreen/options";

/** `Record.Audit`'s props: who made a record, and who changed it last. */
export type RecordAudit = { created?: Stamp | undefined; updated?: Stamp | undefined };

/**
 * Who did what to a record: its history, who made it and who changed it last — each one a person,
 * not a username, when the application names its people (`FrameworkProvider people`).
 *
 * The history is not read for a record that does not exist yet, nor when the screen draws its own
 * (`history: false`); `audit` is `undefined` when the record says neither.
 */
export function useAuthorship<T extends AnyRecord>(
  reading: RecordReading<T>,
  summary: RecordSummary | undefined,
  options: { history?: boolean | undefined },
): { history: HistoryEntry[] | undefined; audit: RecordAudit | undefined } {
  const { entity, id, isNew, record } = reading;
  const read = useHistory(entity, isNew || options.history === false ? "" : id, [record], {
    tones: presentationOf(entity).facts,
  });
  const personOf = usePeopleOf([
    ...(read ?? []).map((one) => one.by),
    summary?.created.by,
    summary?.updated.by,
  ]);
  // Who, only when the record says it (an author is optional: the line then says only when).
  const stampOf = (one: RecordSummary["created"] | undefined): Stamp | undefined => {
    if (one === undefined || one.at === null) return undefined;
    return { at: one.at, ...(one.by === null ? {} : { by: personOf(one.by) }) };
  };
  const created = stampOf(summary?.created);
  const updated = stampOf(summary?.updated);
  return {
    history: read?.map((one) => (one.by == null ? one : { ...one, by: personOf(one.by) })),
    audit:
      created === undefined && updated === undefined
        ? undefined
        : {
            ...(created === undefined ? {} : { created }),
            ...(updated === undefined ? {} : { updated }),
          },
  };
}
