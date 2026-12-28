"use client";

import { type AnyRecord, type Bucket, type Measure, resumingFrom } from "@sincpro/criteria";
import {
  areGroups,
  groupKeyOf,
  isGroupedAnswer,
  levelQuestion,
  nextGroups,
  NotGrouped,
  rowsQuestion,
} from "@sincpro/web-framework/core/groups";
import type { GroupLevel } from "@sincpro/web-framework/core/list";
import { measuresOf, sumsOf } from "@sincpro/web-framework/core/measure";
import { useFramework } from "@sincpro/web-framework/react/context";
import {
  type Listing,
  listingKeyOf,
  readerOf,
} from "@sincpro/web-framework/react/useListing";
import { useWrites } from "@sincpro/web-framework/react/useWrites";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * A list split into groups: each level counted by the server, and each group's rows read when
 * it opens.
 */
export type Groups<T> = {
  levels: readonly GroupLevel[];
  /** Split by these levels, outermost first; none is no grouping. */
  group: (levels: readonly GroupLevel[]) => void;
  /** The first level's reading. */
  status: "idle" | "loading" | "ready" | "failed";
  /** The groups of the first level read so far — its pages, in order. */
  buckets: readonly Bucket<T>[];
  error: unknown;
  /** How many groups the first level makes in all; `null` when the server did not say. */
  groupsCount: number | null;
  /** How many records the groups hold in all; `null` when the server did not say. */
  records: number | null;
  /**
   * More groups exist than are read.
   * @deprecated The groups are paged: ask `bringsGroups(null)` and `moreGroups(null)`.
   */
  capped: boolean;
  /** Read the next page of groups: of the first level (`null`), or below an open group. */
  moreGroups: (parent: Bucket<T> | null) => void;
  /** What the next `moreGroups` brings: a number of groups, `false` when none are left,
   *  `undefined` while the level is unread or nobody counted it — web-ui's `morePiles`. */
  bringsGroups: (parent: Bucket<T> | null) => number | false | undefined;
  /** Whether the group is on the deepest level: it holds rows, not groups. */
  isDeepest: (bucket: Bucket<T>) => boolean;
  /** Whether the person opened it. */
  isOpen: (bucket: Bucket<T>) => boolean;
  /** Opens it and reads what it holds, if not read yet: the level below, or its rows. */
  open: (bucket: Bucket<T>) => void;
  close: (bucket: Bucket<T>) => void;
  toggle: (bucket: Bucket<T>) => void;
  /** The level below a group, once read: its groups so far. `undefined` while unread. */
  groupsOf: (bucket: Bucket<T>) => readonly Bucket<T>[] | undefined;
  /** How many groups the level below makes in all, once read; `null` when nobody counted. */
  groupsCountOf: (bucket: Bucket<T>) => number | null | undefined;
  /** The rows of a group once read; `undefined` while it was never opened or is loading. */
  rowsOf: (bucket: Bucket<T>) => readonly T[] | undefined;
  /** Read the group's next page and append it — on the server's cursor, like the list's «load
   *  more». Nothing when it has no more, is already reading, or reached the ceiling. */
  more: (bucket: Bucket<T>) => void;
  /** The group has rows past those read, under the ceiling: «Show N more» makes sense. */
  hasMore: (bucket: Bucket<T>) => boolean;
  /** What the next `more` brings: a number of rows, `false` when it brings none (the server
   *  has no next page, or the ceiling was reached), `undefined` while the group is unread.
   *  web-ui's `Pile.more`: «Show 50 more of 49,950», or «Showing 500 of 49,950». */
  brings: (bucket: Bucket<T>) => number | false | undefined;
  /** Turn a group's page — `1` the next, `-1` the one before — in place of the rows it shows,
   *  as Odoo's pager on a group's line. Nothing while it reads, or with no page that way. */
  page: (bucket: Bucket<T>, step: 1 | -1) => void;
  /** Where the rows shown start among the group's — `0` on its first page —: web-ui's
   *  `Pile.from`, which its pager reads as «51–100 / 2.328». */
  fromOf: (bucket: Bucket<T>) => number;
  /** Why reading what a group holds failed — its level below or its rows —, or `null`. */
  errorOf: (bucket: Bucket<T>) => unknown;
  /** Asks the groups on screen again, as `Listing.reload` does its rows: after a failure. */
  reload: () => void;
};

/** A level read below an open group: its groups so far and how many it makes in all. */
type Level<T> = {
  /** The group it was read of. The groups arrived anew since, and this could not be read again:
   *  there is nothing to add to it, it is read whole. */
  of: Bucket<T>;
  path: readonly string[];
  buckets: readonly Bucket<T>[];
  count: number | null;
  reading: boolean;
  error: unknown;
};

/** What was read of a group of the deepest level: its rows, and the cursor after them. */
type Read<T> = {
  /** The group it was read of, as `Level.of`: a cursor belongs to one question. */
  of: Bucket<T>;
  path: readonly string[];
  rows: readonly T[];
  after: string | null;
  reading: boolean;
  error: unknown;
  /** Where `rows` start among the group's: `0` on its first page. */
  from: number;
  /** The cursor the page on screen was read from (`null`: the first page). */
  at: string | null;
  /** The pages turned past, newest last — where each started, to step back to it. */
  back: readonly { from: number; at: string | null }[];
};

type Root<T> = {
  status: Groups<T>["status"];
  buckets: readonly Bucket<T>[];
  error: unknown;
  groupsCount: number | null;
  records: number | null;
};

/** How a page is asked: the first, the one after those in hand added to them, those in hand
 *  again, or a page turned — the next or the one before — in place of them. */
type Mode = "first" | "more" | "again" | "next" | "prev";

const IDLE: Root<never> = {
  status: "idle",
  buckets: [],
  error: null,
  groupsCount: null,
  records: null,
};

/** A group is known by the values of its path — what survives a new question, unlike its
 *  criteria, which carries the search. */
const keyOf = (path: readonly string[]) => JSON.stringify(path);

/** Whether `path` is `above` or lies under it. */
const within = (path: readonly string[], above: readonly string[]) =>
  above.length <= path.length && above.every((part, index) => path[index] === part);

const without = <V extends { path: readonly string[] }>(
  map: ReadonlyMap<string, V>,
  above: readonly string[],
): ReadonlyMap<string, V> => {
  const kept = [...map].filter(([, value]) => !within(value.path, above));
  return kept.length === map.size ? map : new Map(kept);
};

/**
 * The set of a list, split into groups — counted by the SERVER over every row that matches, a
 * page of groups at a time, each level read when its group is opened.
 *
 * Context: grouping is the same question as filtering («which part of this am I looking at»),
 * and it obeys the same rule: never on the page. Twelve rows on screen cannot say «187 paid»;
 * whoever keeps the set can. So the listing's own question (scope, search, filter) goes to the
 * server with `group_by`, and what comes back is the groups: their value, their real count, and
 * the criteria that opens each one (sincpro_framework's aggregation; the in-memory server
 * answers the same with criteria's engine). Nobody rebuilds a filter here.
 *
 * A register of 2 329 people grouped by surname makes ~800 groups: the first level comes a page
 * at a time, with how many there are in all (`groups_count`), and «more groups» asks the next.
 * A level below is asked when its group opens — the opened group's criteria, split by the next
 * level, paged the same way (sincpro_framework#391). The rows of a group of the deepest level
 * are read when it opens, a page at a time on the server's cursor.
 *
 * What is open stays open while the question changes — a search, a filter, a save —: each open
 * group whose value is still there is read again, its pages kept, and what was on screen stays
 * until the answer replaces it.
 *
 *     const groups = useGroups(listing);
 *     groups.group([{ field: "state" }, { field: "invoice_date", grain: "month" }]);
 *     groups.buckets          // the first page of the first level
 *     groups.groupsCount      // how many groups it makes in all
 *     groups.toggle(bucket)   // opens it: the level below, or its first page of rows
 *     groups.groupsOf(bucket) // the level below, once read
 *     groups.rowsOf(bucket)   // its rows, once read (the deepest level)
 */
export function useGroups<T extends AnyRecord>(
  listing: Listing<T>,
  options: {
    /** Rows a group reads at a time. 50 by default. */
    pageSize?: number;
    /** Groups a level reads at a time — 80 by default, as Odoo's grouped list. */
    groupPageSize?: number;
    /** The fields each group adds up, over every row of it (`detailOf` reads them). Without
     *  it, the figures the model computes (`sumsOf`); `[]` adds nothing up. */
    sums?: readonly string[];
    /** The most rows ONE group grows to with «more» — 500, the list's ceiling. Past it a group
     *  is narrowed with the search, as a list is. */
    maxRows?: number;
  } = {},
): Groups<T> {
  const { operations, context } = useFramework();
  // A named list may open grouped (`groupBy`); a person regroups from there.
  const [levels, setLevels] = useState<readonly GroupLevel[]>(
    () => listing.definition?.groupBy ?? [],
  );
  const [root, setRoot] = useState<Root<T>>(IDLE as Root<T>);
  const [below, setBelow] = useState<ReadonlyMap<string, Level<T>>>(new Map());
  const [rows, setRows] = useState<ReadonlyMap<string, Read<T>>>(new Map());
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  // The order of the groups and how many start open are the named list's (`defineList`).
  const groupOrder = listing.definition?.groupOrder;
  const ordered = useMemo(
    () => (groupOrder === undefined ? {} : { order: groupOrder }),
    [groupOrder],
  );
  const pageSize = options.pageSize ?? 50;
  const groupPageSize = options.groupPageSize ?? 80;
  const maxRows = options.maxRows ?? 500;

  // The question without what pages it: a cursor or a limit of rows has no meaning for groups.
  const { pagination: _page, ...asked } = listing.question;
  const question = JSON.stringify(asked);
  const entityKey = listing.entity.key;
  const read = useMemo(
    () => readerOf(operations, listing),
    // What it reads is its entity and input (`listingKeyOf`) under its definition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [operations, listingKeyOf(listing), listing.meta],
  );
  // Written by anyone — a save, a use case, a panel beside: the groups are counted again.
  const writes = useWrites(listing.entity);
  const sums = (options.sums ?? sumsOf(listing.meta)).join(",");
  // Each by the function the model adds it up with (`total`), as text: compared by content.
  const measured =
    sums === "" ? "" : JSON.stringify(measuresOf(sums.split(","), listing.meta));
  // What adds up by default is read from the model: without it yet, asking now and again when
  // it arrives would be two questions — and the groups on screen replaced under the pointer.
  const waiting = options.sums === undefined && listing.meta === null;
  const grouped = levels.length > 0;

  // A tree's groups hold every level of it: grouped, the set is asked flat.
  const treeNow = useRef(listing.tree);
  treeNow.current = listing.tree;
  const group = useCallback((next: readonly GroupLevel[]) => {
    treeNow.current?.show(next.length === 0);
    setLevels(next);
  }, []);

  // Grouped, the list's own page is nobody's: it waits until the grouping ends.
  const hold = listing.hold;
  const [askedAgain, setAskedAgain] = useState(0);
  useEffect(() => {
    hold(grouped);
    return () => hold(false);
  }, [hold, grouped]);
  // What it counted is what the list says it holds.
  const counted = root.records;
  useEffect(() => {
    if (grouped) hold(true, counted === null ? null : { value: counted, exact: true });
  }, [hold, grouped, counted]);

  // What a reading answering later needs NOW — a callback made in an older render would page
  // from groups no longer on screen.
  const now = useRef({ levels, below, rows, opened, root, measured });
  now.current = { levels, below, rows, opened, root, measured };
  // Where each bucket sits: its values from the first level down, written as it arrives.
  const paths = useRef(new WeakMap<object, readonly string[]>());
  // A reading of an older question answers into nothing; each question has its own signal.
  const generation = useRef({ id: 0, signal: new AbortController().signal });
  /* What is being read, by what it is of. Asked «again», it takes the place of the one on its way:
     a group opened while another search was arriving was read with the question of before, and
     the one that would have read it anew found it «being read» and left it so. */
  const inFlight = useRef(new Map<string, object>());
  /** Takes the place of `tag`; answers whether its answer is still the one awaited, and frees it. */
  const reads = (tag: string): (() => boolean) => {
    const own = {};
    inFlight.current.set(tag, own);
    return () => {
      if (inFlight.current.get(tag) !== own) return false;
      return inFlight.current.delete(tag);
    };
  };

  const pathOf = (bucket: Bucket<T>): readonly string[] =>
    paths.current.get(bucket) ?? [groupKeyOf(bucket)];
  const measuresNow = (): Readonly<Record<string, Measure>> | undefined =>
    now.current.measured === ""
      ? undefined
      : (JSON.parse(now.current.measured) as Record<string, Measure>);

  /** Reads the rows of a group of the deepest level: its first page, the next, or again — on
   *  the page it was turned to, unless that page is gone (`isFromStart`). */
  const readRows = useCallback(
    (bucket: Bucket<T>, path: readonly string[], step: Mode, isFromStart = false) => {
      const key = keyOf(path);
      const tag = `rows:${key}`;
      if (step !== "again" && inFlight.current.has(tag)) return;
      const had = now.current.rows.get(key);
      const mode = had !== undefined && had.of !== bucket ? "again" : step;
      if ((mode === "more" || mode === "next") && (had === undefined || had.after === null))
        return;
      if (mode === "prev" && (had === undefined || had.back.length === 0)) return;
      const isAwaited = reads(tag);
      const { signal } = generation.current;
      // Read again, as many as were on screen: a search does not undo the person's «more».
      const limit =
        mode === "again"
          ? Math.min(maxRows, Math.max(pageSize, had?.rows.length ?? 0))
          : pageSize;
      const first = rowsQuestion(bucket, limit);
      // A write reads the groups again, and whoever confirms a row on the third page of one stays
      // there; another question has other pages.
      const stays =
        mode === "again" &&
        !isFromStart &&
        had !== undefined &&
        had.at !== null &&
        JSON.stringify(had.of.criteria) === JSON.stringify(bucket.criteria);
      // The page turned back to: where it started, as it was read then.
      const before = mode === "prev" ? had?.back.at(-1) : undefined;
      // Where this reading starts: after the rows in hand («more», «next»), where the page on
      // screen or the one stepped back to started, or the group's first row.
      const at =
        (mode === "more" || mode === "next") && had !== undefined
          ? had.after
          : stays
            ? had.at
            : (before?.at ?? null);
      const criteria = at === null ? first : resumingFrom(first, at);
      if (had !== undefined)
        setRows((map) => new Map(map).set(key, { ...had, reading: true, error: null }));
      read<T>(criteria, signal).then(
        (page) => {
          if (!isAwaited()) return;
          // The page it was on emptied: its records moved to another group.
          if (stays && page.rows.length === 0) return again.current(bucket, path);
          setRows((map) => {
            const held = map.get(key);
            const kept = mode === "more" ? (held?.rows ?? []) : [];
            // «more» adds to the page on screen, which «again» reads anew; «next» and «prev» turn
            // it; the rest start over.
            const place =
              (mode === "more" || stays) && held !== undefined
                ? { from: held.from, at: held.at, back: held.back }
                : mode === "next" && held !== undefined
                  ? {
                      from: held.from + held.rows.length,
                      at,
                      back: [...held.back, { from: held.from, at: held.at }],
                    }
                  : mode === "prev" && held !== undefined && before !== undefined
                    ? { from: before.from, at: before.at, back: held.back.slice(0, -1) }
                    : { from: 0, at: null, back: [] };
            return new Map(map).set(key, {
              of: bucket,
              path,
              rows: [...kept, ...page.rows],
              after: page.cursor,
              reading: false,
              error: null,
              ...place,
            });
          });
        },
        (error: unknown) => {
          if (!isAwaited()) return;
          setRows((map) =>
            new Map(map).set(key, {
              ...(map.get(key) ?? {
                of: bucket,
                path,
                rows: [],
                after: null,
                from: 0,
                at: null,
                back: [],
              }),
              reading: false,
              error,
            }),
          );
        },
      );
    },
    [read, pageSize, maxRows],
  );

  const again = useRef((_bucket: Bucket<T>, _path: readonly string[]) => {});
  again.current = (bucket, path) => readRows(bucket, path, "again", true);

  /**
   * What arrived at a level, under `above`: each bucket learns its path, an open one reads what
   * it holds again, and a closed one forgets it — reopened later, it reads it fresh.
   */
  const arrived = useRef<(buckets: readonly Bucket<T>[], above: readonly string[]) => void>(
    () => {},
  );

  /** Reads a level below an open group: its first page of groups, the next, or again. */
  const readLevel = useCallback(
    (bucket: Bucket<T>, path: readonly string[], step: Mode) => {
      const key = keyOf(path);
      const tag = `level:${key}`;
      const level = now.current.levels[path.length];
      if (level === undefined) return;
      if (step !== "again" && inFlight.current.has(tag)) return;
      const had = now.current.below.get(key);
      const mode = had !== undefined && had.of !== bucket ? "again" : step;
      if (mode === "more" && had === undefined) return;
      const isAwaited = reads(tag);
      const { signal } = generation.current;
      const limit =
        mode === "again" ? Math.max(groupPageSize, had?.buckets.length ?? 0) : groupPageSize;
      const offset = mode === "more" ? (had?.buckets.length ?? 0) : 0;
      const measures = measuresNow();
      const criteria = levelQuestion(
        bucket.criteria,
        level,
        { limit, offset },
        { ...ordered, ...(measures === undefined ? {} : { measures }) },
      );
      setBelow((map) =>
        new Map(map).set(key, {
          ...(had ?? { of: bucket, path, buckets: [], count: null }),
          reading: true,
          error: null,
        }),
      );
      read<Bucket<T>>(criteria as never, signal).then(
        (page) => {
          if (!isAwaited()) return;
          if (!areGroups(page.rows)) {
            const error = new NotGrouped(entityKey);
            setBelow((map) =>
              new Map(map).set(key, {
                ...(map.get(key) ?? { of: bucket, path, buckets: [], count: null }),
                reading: false,
                error,
              }),
            );
            return;
          }
          const arriving = page.rows;
          setBelow((map) => {
            const before = mode === "more" ? (map.get(key)?.buckets ?? []) : [];
            return new Map(map).set(key, {
              of: bucket,
              path,
              buckets: [...before, ...arriving],
              count: page.groupsCount ?? null,
              reading: false,
              error: null,
            });
          });
          arrived.current(arriving, path);
        },
        (error: unknown) => {
          if (!isAwaited()) return;
          setBelow((map) =>
            new Map(map).set(key, {
              ...(map.get(key) ?? { of: bucket, path, buckets: [], count: null }),
              reading: false,
              error,
            }),
          );
        },
      );
    },
    [read, entityKey, groupPageSize, ordered],
  );

  arrived.current = (buckets, above) => {
    const deepest = above.length === now.current.levels.length - 1;
    const closed: (readonly string[])[] = [];
    for (const bucket of buckets) {
      const path = [...above, groupKeyOf(bucket)];
      paths.current.set(bucket, path);
      if (!now.current.opened.has(keyOf(path))) closed.push(path);
      else if (deepest) readRows(bucket, path, "again");
      else readLevel(bucket, path, "again");
    }
    if (closed.length === 0) return;
    setBelow((map) => closed.reduce((kept, path) => without(kept, path), map));
    setRows((map) => closed.reduce((kept, path) => without(kept, path), map));
  };

  /**
   * The named list's grouping opens its first `open` groups once — the first time it arrives.
   * After that what is open is the person's: a search keeps it, and closing one stays closed.
   */
  const startedOpen = useRef<string | null>(null);
  const startOpen = (buckets: readonly Bucket<T>[]) => {
    const definition = listing.definition;
    const count = definition?.open ?? 0;
    const asked = JSON.stringify(now.current.levels);
    if (count <= 0 || startedOpen.current === asked) return;
    if (asked !== JSON.stringify(definition?.groupBy ?? [])) return;
    startedOpen.current = asked;
    const deepest = now.current.levels.length === 1;
    const first = buckets.slice(0, count);
    setOpened((was) => {
      const next = new Set(was);
      for (const bucket of first) next.add(keyOf(pathOf(bucket)));
      return next;
    });
    for (const bucket of first) {
      if (deepest) readRows(bucket, pathOf(bucket), "first");
      else readLevel(bucket, pathOf(bucket), "first");
    }
  };

  // Another split starts closed; the same split under another question keeps what is open.
  const split = JSON.stringify(levels);
  const shownSplit = useRef(split);

  useEffect(() => {
    const fresh = shownSplit.current !== split;
    shownSplit.current = split;
    const aborter = new AbortController();
    generation.current = { id: generation.current.id + 1, signal: aborter.signal };
    const { id } = generation.current;
    inFlight.current.clear();
    if (fresh) {
      setOpened(new Set());
      setBelow(new Map());
      setRows(new Map());
    }
    const first = now.current.levels[0];
    if (first === undefined) {
      setRoot(IDLE as Root<T>);
      return () => aborter.abort();
    }
    setRoot((was) => ({
      ...(fresh ? (IDLE as Root<T>) : was),
      status: "loading",
      error: null,
    }));
    if (waiting) return () => aborter.abort();
    // As many groups as were on screen: a search does not undo the person's «more groups».
    const shown = fresh ? 0 : now.current.root.buckets.length;
    const measures = measuresNow();
    const criteria = levelQuestion(
      JSON.parse(question) as typeof listing.question,
      first,
      { limit: Math.max(groupPageSize, shown) },
      { ...ordered, counted: true, ...(measures === undefined ? {} : { measures }) },
    );
    read<Bucket<T>>(criteria as never, aborter.signal).then(
      (page) => {
        if (generation.current.id !== id) return;
        // Records answered to a grouped question are not groups: the list's failure, never a
        // table drawing piles without a count.
        if (!isGroupedAnswer(page)) {
          setRoot({
            ...(IDLE as Root<T>),
            status: "failed",
            error: new NotGrouped(entityKey),
          });
          return;
        }
        const buckets = page.rows;
        setRoot({
          status: "ready",
          buckets,
          error: null,
          groupsCount: page.groupsCount ?? null,
          records: page.count?.value ?? null,
        });
        arrived.current(buckets, []);
        startOpen(buckets);
      },
      (error: unknown) => {
        if (generation.current.id === id)
          setRoot({ ...(IDLE as Root<T>), status: "failed", error });
      },
    );
    return () => aborter.abort();
    // `listing.question` is read through `question`, its content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    read,
    entityKey,
    question,
    split,
    measured,
    waiting,
    context,
    writes,
    groupPageSize,
    askedAgain,
  ]);

  /** The first page of the root, more of it: offset past what is in hand. */
  const moreRoot = () => {
    const first = levels[0];
    const tag = "level:[]";
    if (first === undefined || root.status !== "ready" || inFlight.current.has(tag)) return;
    if (!nextGroups(root.buckets.length, root.groupsCount, groupPageSize)) return;
    const isAwaited = reads(tag);
    const { signal } = generation.current;
    const measures = measuresNow();
    const criteria = levelQuestion(
      JSON.parse(question) as typeof listing.question,
      first,
      { limit: groupPageSize, offset: root.buckets.length },
      { ...ordered, ...(measures === undefined ? {} : { measures }) },
    );
    setRoot((was) => ({ ...was, status: "loading" }));
    read<Bucket<T>>(criteria as never, signal).then(
      (page) => {
        if (!isAwaited()) return;
        if (!areGroups(page.rows)) {
          setRoot((was) => ({ ...was, status: "failed", error: new NotGrouped(entityKey) }));
          return;
        }
        const arriving = page.rows;
        setRoot((was) => ({
          ...was,
          status: "ready",
          buckets: [...was.buckets, ...arriving],
          groupsCount: page.groupsCount ?? was.groupsCount,
        }));
        arrived.current(arriving, []);
      },
      (error: unknown) => {
        if (isAwaited()) setRoot((was) => ({ ...was, status: "ready", error }));
      },
    );
  };

  const isDeepest = (bucket: Bucket<T>) => pathOf(bucket).length >= levels.length;
  const levelOf = (bucket: Bucket<T>) => below.get(keyOf(pathOf(bucket)));
  const readOf = (bucket: Bucket<T>) => rows.get(keyOf(pathOf(bucket)));
  const hasMore = (bucket: Bucket<T>) => {
    const read = readOf(bucket);
    return read !== undefined && read.after !== null && read.rows.length < maxRows;
  };
  const open = (bucket: Bucket<T>) => {
    const path = pathOf(bucket);
    const key = keyOf(path);
    if (!opened.has(key)) setOpened((was) => new Set(was).add(key));
    // Read once; a reading that failed is tried again when the group is opened again.
    const unread = (read: { error: unknown } | undefined) =>
      read === undefined || (read.error !== null && read.error !== undefined);
    if (isDeepest(bucket)) {
      if (unread(rows.get(key))) readRows(bucket, path, "first");
    } else if (unread(below.get(key))) readLevel(bucket, path, "first");
  };
  const close = (bucket: Bucket<T>) => {
    const key = keyOf(pathOf(bucket));
    setOpened((was) => {
      if (!was.has(key)) return was;
      const next = new Set(was);
      next.delete(key);
      return next;
    });
  };

  return {
    levels,
    group,
    reload: () => setAskedAgain((times) => times + 1),
    status: root.status,
    buckets: root.buckets,
    error: root.error,
    groupsCount: root.groupsCount,
    records: root.records,
    capped:
      nextGroups(root.buckets.length, root.groupsCount, groupPageSize) !== false &&
      root.groupsCount !== null,
    moreGroups: (parent) => {
      if (parent === null) return moreRoot();
      const level = levelOf(parent);
      if (level === undefined || level.reading) return;
      if (!nextGroups(level.buckets.length, level.count, groupPageSize)) return;
      readLevel(parent, pathOf(parent), "more");
    },
    bringsGroups: (parent) => {
      if (parent === null)
        return root.status === "idle" || root.status === "failed"
          ? undefined
          : nextGroups(root.buckets.length, root.groupsCount, groupPageSize);
      const level = levelOf(parent);
      return level === undefined
        ? undefined
        : nextGroups(level.buckets.length, level.count, groupPageSize);
    },
    isDeepest,
    isOpen: (bucket) => opened.has(keyOf(pathOf(bucket))),
    open,
    close,
    toggle: (bucket) => (opened.has(keyOf(pathOf(bucket))) ? close(bucket) : open(bucket)),
    groupsOf: (bucket) => {
      const level = levelOf(bucket);
      // Still unread: nothing to draw yet — a group never opens onto an empty level.
      return level === undefined || (level.buckets.length === 0 && level.count === null)
        ? undefined
        : level.buckets;
    },
    groupsCountOf: (bucket) => levelOf(bucket)?.count,
    rowsOf: (bucket) => {
      const read = readOf(bucket);
      // Unread until the first page answered: a group that failed holds no rows.
      return read === undefined || (read.rows.length === 0 && read.reading)
        ? undefined
        : read.rows;
    },
    more: (bucket) => {
      if (hasMore(bucket)) readRows(bucket, pathOf(bucket), "more");
    },
    hasMore,
    brings: (bucket) => {
      const read = readOf(bucket);
      if (read === undefined) return undefined;
      if (!hasMore(bucket)) return false;
      // What is left after the rows shown — a group turned to its third page has left what
      // follows it, not what precedes it.
      const left = Math.min(maxRows, bucket.count - read.from) - read.rows.length;
      return Math.max(0, Math.min(pageSize, left));
    },
    page: (bucket, step) => {
      const read = readOf(bucket);
      if (read === undefined || read.reading) return;
      if (step === 1 ? read.after !== null : read.back.length > 0)
        readRows(bucket, pathOf(bucket), step === 1 ? "next" : "prev");
    },
    fromOf: (bucket) => readOf(bucket)?.from ?? 0,
    errorOf: (bucket) =>
      (isDeepest(bucket) ? readOf(bucket) : levelOf(bucket))?.error ?? null,
  };
}
