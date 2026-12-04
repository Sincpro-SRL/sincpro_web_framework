"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { explain } from "@sincpro/web-framework/core/explain";
import { useGroups } from "@sincpro/web-framework/react/useGroups";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { useNamesOf } from "@sincpro/web-framework/react/useNameOf";
import {
  keyedLevels,
  keysOfPiles,
  namedPiles,
  pilesOf,
} from "@sincpro/web-framework/web/list/groups";
import { type DataColumn, pathKey, type Pile } from "@sincpro/web-ui";

/**
 * The set grouped by the server, as web-ui's piles — and what failed to be read.
 *
 * The SERVER counts the groups, a page of them at a time; a level below and a group's rows are
 * read when it is opened, so every group starts closed — but the first ones a named list opens
 * (`defineList open`). A level split by a key of another record names each group by its record,
 * as the key's column does. Every face of web-ui draws these piles,
 * the table included; each says what its next «more» brings, and a level that holds fewer groups
 * than it counts offers the next page of them. A table and a sheet say a group's sums under their
 * columns: beside the group's name, only what no column shown adds up.
 */
export function useListGrouping<T extends AnyRecord, O extends EntityOperations>({
  listing,
  sums,
  columns,
  present,
}: {
  listing: Listing<T, O>;
  sums: readonly string[] | false | undefined;
  columns: readonly DataColumn<T>[];
  present: string;
}) {
  const { meta, locale } = listing;
  const groups = useGroups(listing, sums === undefined ? {} : { sums: sums || [] });
  const grouped = groups.levels.length > 0;
  const columnar = present === "table" || present === "sheet";
  const underColumns = new Set(
    columnar
      ? columns.flatMap((column) =>
          column.aggregate === undefined || column.defaultHidden || column.field === undefined
            ? []
            : [column.field],
        )
      : [],
  );
  const { piles: keyedPiles, bucketAt } = pilesOf(
    groups.buckets,
    groups.levels,
    meta,
    locale,
    groups.rowsOf,
    groups.brings,
    underColumns,
    groups,
  );
  // A group by a key reads its record's name: the keys of the groups in hand, one request per
  // entity.
  const keyed = keyedLevels(meta, groups.levels);
  const nameOf = useNamesOf(keysOfPiles(keyedPiles, keyed));
  const piles = namedPiles(keyedPiles, keyed, nameOf);
  // What is open is the groups' (it survives a search); a group above another is drawn open
  // only once its level arrived — an empty open group would read as one with no rows.
  const collapsed = [...bucketAt].flatMap(([key, bucket]) =>
    groups.isOpen(bucket) &&
    (groups.isDeepest(bucket) || groups.groupsOf(bucket) !== undefined)
      ? []
      : [key],
  );
  const at = (pile: Pile<T>) => bucketAt.get(pathKey(pile.path));
  const morePiles = groups.bringsGroups(null);

  // What failed is what is on screen: the groups when grouped, else the listing.
  const failed = grouped
    ? groups.status === "failed"
      ? explain(groups.error)
      : null
    : listing.status === "failed"
      ? explain(listing.error)
      : null;

  return {
    groups,
    grouped,
    failure: failed,
    /** How many records the SERVER counted — never the sum of the groups in hand. */
    records: groups.records ?? groups.buckets.reduce((sum, bucket) => sum + bucket.count, 0),
    /** web-ui `List`'s `group`, while the set is grouped. */
    grouping: grouped
      ? {
          group: {
            levels: groups.levels,
            of: (row: T, level: { field: string }) => String(row[level.field] ?? ""),
            piles,
            collapsed,
            onToggle: (key: string) => {
              const bucket = bucketAt.get(key);
              if (bucket !== undefined) groups.toggle(bucket);
            },
            // «See N more» inside an open group: its next page, on the server's cursor.
            onMore: (pile: Pile<T>) => {
              const bucket = at(pile);
              if (bucket !== undefined) groups.more(bucket);
            },
            // Odoo's pager on an open group's line — «51–100 / 2.328 ‹ ›» — turns its page in
            // place of its rows; «See N more» stays under it.
            onPage: (pile: Pile<T>, step: 1 | -1) => {
              const bucket = at(pile);
              if (bucket !== undefined) groups.page(bucket, step);
            },
            // «Ver N grupos más» after the last group of a level: the first level, or the one
            // under an open group — counted by the server (`groups_count`).
            ...(groups.groupsCount === null ? {} : { pilesCount: groups.groupsCount }),
            ...(morePiles === undefined ? {} : { morePiles }),
            onMorePiles: (parent: Pile<T> | null) => {
              if (parent === null) return groups.moreGroups(null);
              const bucket = at(parent);
              if (bucket !== undefined) groups.moreGroups(bucket);
            },
          },
        }
      : {},
  };
}
