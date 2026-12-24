"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord, Bucket, Criteria } from "@sincpro/criteria";
import {
  groupKeyOf,
  isGroupedAnswer,
  levelQuestion,
} from "@sincpro/web-framework/core/groups";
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
 * Context: an application showed its process as a figure per state written by hand, each its own
 * request, over a list of states copied from the backend: one added there was missing here, in
 * silence. The stages are the model's, in its order, the empty ones too — «nobody is waiting
 * there» is an answer. It counts the list's own search without its pin (`listing.searched`), so
 * looking at one stage does not empty the others, and it follows every write and the process's
 * context.
 */
export function useStages<T extends AnyRecord, O extends EntityOperations = EntityOperations>(
  listing: Listing<T, O>,
  field: string,
  options: { only?: readonly string[] | undefined } = {},
): StageCounts {
  const { operations, context } = useFramework();
  const { meta, locale } = listing;
  const [counts, setCounts] = useState<ReadonlyMap<string, number> | null>(null);
  const [loading, setLoading] = useState(true);
  const writes = useWrites(listing.entity);

  const { pagination: _page, order: _order, ...asked } = listing.searched ?? listing.question;
  // By its content: the listing builds its question on every render.
  const question = JSON.stringify(asked);
  // A group per value and one for the records with none: a value off the path takes a group too.
  const limit = stagesOf(meta, field).length + 1;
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
    const answered = (next: ReadonlyMap<string, number> | null) => {
      if (aborter.signal.aborted) return;
      setCounts(next);
      setLoading(false);
    };
    read<Bucket<T>>(
      levelQuestion(
        JSON.parse(question) as Criteria<T>,
        { field },
        { limit },
        { counted: true },
      ) as never,
      aborter.signal,
    ).then(
      (page) =>
        answered(
          isGroupedAnswer(page)
            ? new Map(page.rows.map((one) => [groupKeyOf(one), one.count]))
            : null,
        ),
      // Why it could not be read, the list says; a figure says it was not counted.
      () => answered(null),
    );
    return () => aborter.abort();
  }, [read, question, field, limit, context, writes]);

  return {
    stages: stagesOf(meta, field, { only: options.only, locale }).map((one) => ({
      ...one,
      count: counts === null ? undefined : (counts.get(one.id) ?? 0),
    })),
    loading,
  };
}
