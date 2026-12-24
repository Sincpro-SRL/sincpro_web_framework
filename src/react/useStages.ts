"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord, Bucket, Criteria, Measure } from "@sincpro/criteria";
import {
  groupKeyOf,
  isGroupedAnswer,
  levelQuestion,
} from "@sincpro/web-framework/core/groups";
import { measuresOf } from "@sincpro/web-framework/core/measure";
import { type RecordStage, stagesOf } from "@sincpro/web-framework/core/stages";
import { useFramework } from "@sincpro/web-framework/react/context";
import {
  type Listing,
  listingKeyOf,
  readerOf,
} from "@sincpro/web-framework/react/useListing";
import { useWrites } from "@sincpro/web-framework/react/useWrites";
import { useEffect, useMemo, useState } from "react";

/** A stage and how many records stand in it. */
export type CountedStage = RecordStage & {
  /** `undefined` until it is counted, and when it could not be: never a zero nobody counted. */
  count: number | undefined;
  /** What they add up to, by field (`sums`): the backend's figures. None in an empty stage. */
  measures: Readonly<Record<string, unknown>> | undefined;
};

export type StageCounts = {
  stages: readonly CountedStage[];
  /** The first count is on its way. Asked again, the counts on screen stay until the answer. */
  loading: boolean;
};

/**
 * How many records of a list stand in each stage of their way — «Invoice 4 · Packing list 3 ·
 * Shipped 0» —, counted by the SERVER, all of them in ONE grouped question.
 *
 *     const { stages } = useStages(listing, "state", { only: ["ordered", "invoiced", "shipped"] });
 *
 * `sums` names the fields each stage adds up in that same question — how many AND how much.
 *
 * Context: an application showed its process as a figure per state, over a list of states copied
 * from the backend: one added there was missing here, in silence. To ask once instead of once per
 * figure it had to bend a pivot into a single column, and it added up the amounts there too. The stages are the model's, in its order, the empty ones too — «nobody is waiting
 * there» is an answer. It counts the list's own search without its pin (`listing.searched`), so
 * looking at one stage does not empty the others, and it follows every write and the process's
 * context.
 */
export function useStages<T extends AnyRecord, O extends EntityOperations = EntityOperations>(
  listing: Listing<T, O>,
  field: string,
  options: {
    only?: readonly string[] | undefined;
    /** The fields added up in each stage, by the server (as `EntityList sums`). None by default. */
    sums?: readonly string[] | undefined;
  } = {},
): StageCounts {
  const { operations, context } = useFramework();
  const { meta, locale } = listing;
  const [counts, setCounts] = useState<ReadonlyMap<string, Bucket<T>> | null>(null);
  const [loading, setLoading] = useState(true);
  const writes = useWrites(listing.entity);

  const { pagination: _page, order: _order, ...asked } = listing.searched ?? listing.question;
  // By its content: the listing builds its question on every render.
  const question = JSON.stringify(asked);
  // A group per value and one for the records with none: a value off the path takes a group too.
  const limit = stagesOf(meta, field).length + 1;
  const measures = JSON.stringify(measuresOf(options.sums ?? [], meta));
  const read = useMemo(
    () => readerOf(operations, listing as unknown as Listing<T>),
    // What it reads is its entity and input (`listingKeyOf`) under its definition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [operations, listingKeyOf(listing as unknown as Listing<T>), meta],
  );

  useEffect(() => {
    // The model says which stages there are: before it, there is nothing to count.
    if (limit === 1) return;
    const aborter = new AbortController();
    const answered = (next: ReadonlyMap<string, Bucket<T>> | null) => {
      if (aborter.signal.aborted) return;
      setCounts(next);
      setLoading(false);
    };
    read<Bucket<T>>(
      levelQuestion(
        JSON.parse(question) as Criteria<T>,
        { field },
        { limit },
        { counted: true, measures: JSON.parse(measures) as Record<string, Measure> },
      ) as never,
      aborter.signal,
    ).then(
      (page) =>
        answered(
          isGroupedAnswer(page)
            ? new Map(page.rows.map((one) => [groupKeyOf(one), one]))
            : null,
        ),
      // Why it could not be read, the list says; a figure says it was not counted.
      () => answered(null),
    );
    return () => aborter.abort();
  }, [read, question, field, limit, measures, context, writes]);

  return {
    stages: stagesOf(meta, field, { only: options.only, locale }).map((one) => ({
      ...one,
      count: counts === null ? undefined : (counts.get(one.id)?.count ?? 0),
      measures: counts?.get(one.id)?.measures,
    })),
    loading,
  };
}
