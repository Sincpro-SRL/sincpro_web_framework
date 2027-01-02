import { explain } from "@sincpro/client-framework";
import {
  detailOf,
  type Figure,
  figuresOf,
  groupKeyOf,
  groupNameOf,
  measuresOf,
} from "@sincpro/client-framework/collections";
import type { Groups } from "@sincpro/client-framework/react";
import type { Bucket, Level, Meta } from "@sincpro/criteria";
import { type GroupGrain, pathKey, type Pile } from "@sincpro/web-ui";

/**
 * Grouping, as web-ui draws it: the groups whoever has the rows answered, as the piles a `List` shows.
 *
 * Context: web-ui keeps «what was asked» (`Level`) apart from «what is drawn» (`Pile`)
 * precisely so that piles can come counted from whoever keeps the data. This is the translation from
 * criteria's `Bucket`.
 */

/** A level as web-ui draws it: its field, and its cut of time. */
export function drawnLevel({ field, grain }: Pick<Level, "field" | "grain">): {
  field: string;
  grain?: GroupGrain;
} {
  return grain == null ? { field } : { field, grain };
}

/** A summed figure as a number — the wire may carry an exact decimal as text («1204.50»). */
function figureOf(value: unknown): number | undefined {
  const figure =
    typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return value === "" || !Number.isFinite(figure) ? undefined : figure;
}

/** The levels below the first, as `useGroups` reads them: each when its group opens, a page at
 *  a time. Without it, the levels below are the ones each bucket carries (`bucket.groups`). */
export type GroupTree<T> = Pick<
  Groups<T>,
  | "nameOf"
  | "groupsOf"
  | "groupsCountOf"
  | "bringsGroups"
  | "isDeepest"
  | "errorOf"
  | "figures"
> &
  Partial<Pick<Groups<T>, "fromOf">>;

const NO_COLUMNS: ReadonlySet<string> = new Set();

/**
 * The server's groups as piles, with the words a person reads, and each pile's group so that
 * opening one reads its rows. Rows sit only on the deepest level, once read.
 *
 *     pilesOf(groups.buckets, { levels: groups.levels, meta, locale, rowsOf: groups.rowsOf, tree: groups })
 *
 * With `tree` (a `useGroups`), the level below a pile is the one read when it opened, and the
 * pile says how many groups that level makes in all (`pilesCount`) and what its next page
 * brings (`morePiles`) — web-ui 2.19 draws «Ver N grupos más» from them. A group whose reading
 * failed says why beside its name.
 *
 * What the server summed for a group is its `totals` — web-ui (2.9) says each figure under its
 * column in a grouped table and a sheet, as Odoo's grouped list — and, in words beside the
 * group's name (`detail`), what no column on screen says: a board's card has no columns.
 */
export function pilesOf<T extends object>(
  buckets: readonly Bucket<T>[],
  {
    levels,
    meta,
    locale,
    rowsOf = () => undefined,
    brings,
    underColumns = NO_COLUMNS,
    tree,
  }: {
    /** What the set was split by, the outermost first. */
    levels: readonly Level<T>[];
    meta: Meta | null;
    locale?: string | undefined;
    /** The rows of a group, once read. */
    rowsOf?: ((bucket: Bucket<T>) => readonly T[] | undefined) | undefined;
    /** What a group's next «more» brings (`Pile.more`); omitted, web-ui says nothing about it. */
    brings?: ((bucket: Bucket<T>) => number | false | undefined) | undefined;
    /** The figures a column on screen already says under itself: not said again in words. */
    underColumns?: ReadonlySet<string> | undefined;
    tree?: GroupTree<T> | undefined;
  },
): { piles: Pile<T>[]; bucketAt: ReadonlyMap<string, Bucket<T>>; deepest: number } {
  const bucketAt = new Map<string, Bucket<T>>();
  const nameOf = (bucket: Bucket<T>, depth: number): string =>
    tree?.nameOf(bucket) ?? groupNameOf(bucket, levels.slice(0, depth + 1), { meta, locale });
  // Groups nobody reads through a `useGroups` say their fields by name.
  const figuresIn = (names: readonly string[]): readonly Figure[] =>
    tree?.figures ?? figuresOf(measuresOf(names, meta), meta, locale);

  const summed = (bucket: Bucket<T>) => {
    const measures = Object.entries(bucket.measures ?? {});
    const totals = Object.fromEntries(
      measures.flatMap(([field, value]) => {
        const figure = figureOf(value);
        return figure === undefined ? [] : [[field, figure] as const];
      }),
    );
    const inWords = figuresIn(measures.map(([name]) => name)).filter(
      ({ name }) => !underColumns.has(name),
    );
    const failure = tree?.errorOf(bucket);
    const refused =
      failure === null || failure === undefined
        ? undefined
        : (({ heading, sentence }) => [heading, sentence].filter(Boolean).join(". "))(
            explain(failure),
          );
    const detail = refused ?? detailOf(inWords, bucket.measures);
    return {
      ...(Object.keys(totals).length === 0 ? {} : { totals }),
      detail,
    };
  };

  const more = (bucket: Bucket<T>, deepest: boolean): { more?: number | false } => {
    const next = deepest ? brings?.(bucket) : undefined;
    return next === undefined ? {} : { more: next };
  };

  const walk = (
    level: readonly Bucket<T>[],
    above: readonly string[],
    depth: number,
  ): Pile<T>[] =>
    level.map((bucket) => {
      const key = groupKeyOf(bucket);
      const path = [...above, key];
      bucketAt.set(pathKey(path), bucket);
      const deepest =
        tree === undefined ? (bucket.groups ?? []).length === 0 : tree.isDeepest(bucket);
      const below = (tree === undefined ? bucket.groups : tree.groupsOf(bucket)) ?? [];
      const counted = deepest ? undefined : tree?.groupsCountOf(bucket);
      const next = deepest || tree === undefined ? undefined : tree.bringsGroups(bucket);
      return {
        path,
        depth,
        field: bucket.field,
        key,
        label: nameOf(bucket, depth),
        count: bucket.count,
        ...summed(bucket),
        items: deepest ? [...(rowsOf(bucket) ?? [])] : [],
        // Where those rows start among the group's, when a page was turned (web-ui's pager).
        ...(deepest && (tree?.fromOf?.(bucket) ?? 0) > 0
          ? { from: tree?.fromOf?.(bucket) }
          : {}),
        piles: deepest ? [] : walk(below, path, depth + 1),
        ...more(bucket, deepest),
        ...(counted === null || counted === undefined ? {} : { pilesCount: counted }),
        ...(next === undefined ? {} : { morePiles: next }),
      };
    });

  return { piles: walk(buckets, [], 0), bucketAt, deepest: levels.length - 1 };
}
