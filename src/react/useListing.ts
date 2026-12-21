"use client";

import {
  type Entity,
  type EntityOperations,
  type OperationTransport,
  readPage,
} from "@sincpro/client-framework";
import {
  type AnyRecord,
  type Count,
  type Criteria,
  type Dropped,
  type Expression,
  merge,
  type Meta,
  type Page,
  type ReadingStatus,
  resource,
  resumingFrom,
  searchOver,
  type Sort,
} from "@sincpro/criteria";
import { useReading } from "@sincpro/criteria-react";
import { isList, type ListDefinition, listingAsk } from "@sincpro/web-framework/core/list";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { useFramework } from "@sincpro/web-framework/react/context";
import { useListScope } from "@sincpro/web-framework/react/scope";
import { useWrites } from "@sincpro/web-framework/react/useWrites";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/**
 * N records of an entity, live: what a list draws and the gestures that drive it.
 *
 * Context: `useReading` from `@sincpro/criteria-react` already owns the hard rules — the
 * definition asked for once, the stale answer dropped, the cursor never seen. What a screen
 * still wrote by hand around it (forge's `listState`, `More`, the search box, the order) is
 * the same on every list, so it lives here. Three things narrow the reading, and they AND:
 *
 *     search(text)   the entity's own search template (`meta.search`), as the server fills it
 *     filter(where)  what a search bar or a criteria builder put — any depth of all/any/negate
 *     orderBy(sort)  the order — one field or several —, asked of the SERVER: a page sorted
 *                    locally lies about page two
 *
 * All three refine the same reading instead of starting another. It holds state and draws
 * nothing: `EntityList` draws it, and a screen that needs another shape draws it itself.
 */
export type Listing<T, O extends EntityOperations = EntityOperations> = {
  /** Its entity, with the Commands its operations type: what `useRowCommands` checks. */
  entity: Entity<T & AnyRecord, O>;
  /** The named list it reads, when it was handed one (`defineList`): what `EntityList` draws
   *  by default — its columns, filters, faces, title — and how `useGroups` starts. */
  definition?: ListDefinition<T & AnyRecord>;
  /** What its search takes beside the criteria — the record it lives under (`{ tenant_id }`). */
  input: Readonly<Record<string, string>>;
  /**
   * The question on screen — scope, search, filter and order — without a page: what a grouping
   * of the same set asks with (`useGroups`), so groups and rows never disagree.
   */
  question: Criteria<T>;
  rows: T[];
  meta: Meta | null;
  count: Count | null;
  dropped: Dropped[];
  status: ReadingStatus;
  error: unknown;
  hasMore: boolean;
  locale: string | undefined;
  more: () => void;
  reload: () => void;
  /** What was typed in the search box. */
  text: string;
  /** Debounced: a request per pause, not per keystroke. `now` asks at once — an explicit
   *  Enter does not wait for a pause. */
  search: (text: string, options?: { now?: boolean }) => void;
  /** What the search bar put, as criteria's `selection`; `undefined` is nothing. */
  selection: Expression<T> | undefined;
  filter: (selection: Expression<T> | undefined) => void;
  /** The order the server was asked for, by one field then the next; empty is the entity's own
   *  default. */
  order: readonly Sort[];
  /** One field, several (`[{ field: "state" }, { field: "amount_total", descending: true }]`),
   *  or `null` / `[]` for the entity's default — always a question to the server. */
  orderBy: (order: Sort | readonly Sort[] | null) => void;
  /** How the set is walked: a page at a time, or «load more» up to a ceiling. */
  paging: Paging;
  /** Where the page on screen is — `pages` mode. `from`/`to` count from 1. */
  page: {
    index: number;
    size: number;
    from: number;
    to: number;
    hasPrev: boolean;
    hasNext: boolean;
    /** The server's cursors that start each page up to this one (`null` is the first) — and
     *  the one that starts the next: what a record opened from here walks on (`trailOf`). */
    cursors: readonly (string | null)[];
    after: string | null;
  };
  next: () => void;
  prev: () => void;
  /** Rows per page from now on — the page's range, touched and typed. Another size is another
   *  question: it starts on the first page, its search, filter and order kept. Between 1 and
   *  `maxRows`: a page is what the DOM holds, and a size past that is the frozen screen
   *  `pages` exists to avoid. */
  resize: (size: number) => void;
  /** `more` mode reached its ceiling: refine the search instead of loading on. */
  capped: boolean;
  /**
   * Stops reading its rows while another reading answers for the same set — the list grouped
   * (`useGroups` asks the groups, and each group its own rows): `hold(true)`. The question on
   * screen keeps following the search, the filter and the order, so the groups ask the right
   * one; `hold(false)` reads it once, if it changed meanwhile.
   *
   * Context: grouped, the list kept asking its ungrouped page under the groups on every
   * narrowing — a request whose answer nobody drew.
   */
  hold: (on: boolean) => void;
  /**
   * A cut pinned under the search — a list's figure pressed («Pendientes»), a quick filter —:
   * ANDed with whatever the search bar puts, which never replaces it, and dropped with
   * `pin(undefined)`. The bar keeps its own chips; a pin is the screen's, not the bar's.
   *
   * Context: a figure that narrows used to call `filter`, and the bar's next chip wrote over it
   * — the list no longer said what the figure said. Optional, so a listing a screen builds by
   * hand (a story's, a test's) still type-checks.
   */
  pinned?: Expression<T> | undefined;
  /** A transient condition owned by a presentation, independent of the search and pin. */
  setViewport?: (selection: Expression<T> | undefined) => void;
  viewport?: Expression<T>;
  pin?: (cut: Expression<T> | undefined) => void;
  /** The question on screen without the pin: what a figure counts, so pressing one does not
   *  change what the others say. */
  searched?: Criteria<T>;
};

/**
 * - `pages`: one page on screen at a time, walked by the server's own cursor (keyset — no
 *   `offset`, so page 4 000 costs what page 1 costs). The DOM holds one page: a set of millions
 *   never freezes the screen. The default.
 * - `more`: «load more» appends — natural for short sets, a feed — up to `maxRows`; past it the
 *   list asks to narrow the search instead of growing the page until it freezes.
 */
export type Paging = "pages" | "more";

export type ListingOptions<T> = {
  /** The route's own parameters: `{ tenant_id: "acme" }` → `/projects?tenant_id=acme`. */
  params?: Readonly<Record<string, string>>;
  /** What this list always asks — a scope. Search, filter and order AND it. */
  criteria?: Criteria<T>;
  paging?: Paging;
  /** Rows per page (or per «load more»). 50 by default; the server's own default too. */
  pageSize?: number;
  /** `more` mode: the most rows ever on screen. 500 by default. */
  maxRows?: number;
  /**
   * The first page already read — on the server, by `readListing` with this same list and
   * these same options. The listing starts `ready` with it, renders its rows there, and in the
   * browser keeps it instead of asking again. Without it, the listing reads on mount (a SPA).
   */
  page?: Page<T>;
};

/** How long typing has to pause before the search goes out. */
const TYPING_PAUSE = 200;

type Narrowing<T> = {
  text: string;
  selection: Expression<T> | undefined;
  order: readonly Sort[];
  /** Rows per page asked from the range; `undefined` is the listing's own. */
  size?: number;
  /** A cut pinned under the search (`pin`). */
  pinned?: Expression<T> | undefined;
  viewport?: Expression<T>;
};

export function useListing<
  T extends AnyRecord,
  O extends EntityOperations = EntityOperations,
>(given: Entity<T, O> | ListDefinition<T>, own: ListingOptions<T> = {}): Listing<T, O> {
  const { operations, locale, metas, context } = useFramework();
  // A named list is its entity under a fixed scope: the scope ANDs under the caller's own.
  const definition = isList(given) ? given : undefined;
  // A named list's entity has no typed Commands of its own: the default, as `O` then is.
  const entity = (definition?.entity ?? given) as Entity<T, O>;
  // The screen's cut for this entity (a chooser's, `ListScopeProvider`) ANDs like a scope.
  const cut = useListScope<T>(entity.key);
  // The first page's question — the list's scope, the cut, the caller's criteria, the page
  // size —: the same `readListing` asks on a server, so a page read there is this one.
  const { input, criteria: asked } = listingAsk(given, own, cut);
  const inputKey = JSON.stringify(input);
  const source = useMemo(
    () =>
      resource<T>((criteria, signal) =>
        readPage<T>(operations, entity, criteria, {
          signal,
          input,
          // Read when asked: a definition a face brought later (`ModelDefinitions`) counts.
          meta: knownModelOf(metas, entity) ?? null,
        }),
      ),
    // `input` is the caller's literal: its content is what counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [operations, entity, metas, inputKey],
  );

  // A definition already known — the contract's, a face's — draws the columns before the first
  // page arrives.
  const [preloaded] = useState(() => knownModelOf(metas, entity));
  const paging = own.paging ?? "pages";
  const size = asked.pagination?.limit ?? 50;
  const maxRows = own.maxRows ?? 500;
  const base: Criteria<T> = asked;
  const reading = useReading(source, base, own.page === undefined ? {} : { page: own.page });
  // `pages` mode: the cursor that opens each page walked so far — page 0 opens with none.
  const [cursors, setCursors] = useState<(string | null)[]>([null]);

  // The definition is kept across refinements: a refine in flight must not blank the columns.
  const known = useRef<Meta | null>(preloaded ?? null);
  if (reading.meta && reading.meta !== known.current) {
    known.current = reading.meta;
    metas.set(entity.key, reading.meta);
  }
  const meta = reading.meta ?? known.current;

  const [narrowing, setNarrowing] = useState<Narrowing<T>>({
    text: "",
    selection: undefined,
    order: [],
  });
  const typing = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (typing.current && clearTimeout(typing.current)), []);
  // Another company (the process's context changed), or a write to what it lists — anyone's: a
  // save, a use case, a panel beside —: the same question read again, its filter, order and page
  // kept, never a reading started over.
  const writes = useWrites(entity);
  const askedFor = useRef({ context, writes });
  // Held while another reading answers for the set (`hold`): what would have been asked is only
  // marked, and asked once when the hold ends.
  const held = useRef(false);
  const stale = useRef(false);
  useEffect(() => {
    if (askedFor.current.context === context && askedFor.current.writes === writes) return;
    askedFor.current = { context, writes };
    if (held.current) stale.current = true;
    else void reading.reload();
  }, [context, writes, reading]);

  const narrowed = (next: Narrowing<T>): Criteria<T> => {
    let criteria: Criteria<T> = base;
    const found = searchOver<T>(meta, next.text);
    if (found !== undefined) criteria = merge<T>(criteria, { selection: found });
    if (next.selection !== undefined)
      criteria = merge<T>(criteria, { selection: next.selection });
    if (next.viewport !== undefined)
      criteria = merge<T>(criteria, { selection: next.viewport });
    if (next.pinned !== undefined) criteria = merge<T>(criteria, { selection: next.pinned });
    if (next.order.length > 0) criteria = merge<T>(criteria, { order: [...next.order] });
    if (next.size !== undefined)
      criteria = { ...criteria, pagination: { ...criteria.pagination, limit: next.size } };
    return criteria;
  };

  const refine = useCallback(
    (next: Narrowing<T>) => {
      // Another question starts on its first page: a cursor belongs to one order and one filter.
      setCursors([null]);
      if (held.current) stale.current = true;
      else void reading.refine(narrowed(next));
    },
    // `base` is the caller's literal: its identity changes every render, its content does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reading.refine, meta],
  );

  const latest = useRef(refine);
  latest.current = refine;

  // Typed before the definition arrived: the text had no template to fill, so it asked nothing.
  // The moment the definition is known, the question on screen is asked again — what a person
  // typed is never lost to a slow first answer.
  const typedBeforeModel = useRef(false);
  if (meta === null && narrowing.text !== "") typedBeforeModel.current = true;
  useEffect(() => {
    if (meta === null || !typedBeforeModel.current) return;
    typedBeforeModel.current = false;
    refine(narrowing);
    // Only the arrival of the definition re-asks; `narrowing` is read as it is then.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta]);

  const index = cursors.length - 1;
  const pageSize = narrowing.size ?? size;
  const turn = (to: (string | null)[]) => {
    setCursors(to);
    void reading.refine(resumingFrom(narrowed(narrowing), to[to.length - 1] ?? null));
  };
  const capped = paging === "more" && reading.rows.length >= maxRows;

  // Two changes in one gesture — the builder applies a filter AND an order — must both stand:
  // each starts from the latest, never from the render that made the callback (the second one
  // used to undo the first).
  const now = useRef(narrowing);
  now.current = narrowing;
  const narrow = (change: Partial<Narrowing<T>>, debounce: boolean) => {
    const next = { ...now.current, ...change };
    now.current = next;
    setNarrowing(next);
    if (typing.current) clearTimeout(typing.current);
    // The pause ends with the refine of THAT moment, not of the keystroke: a model that arrived
    // meanwhile fills the search, instead of a stale refine asking unfiltered (CI found it).
    if (debounce) typing.current = setTimeout(() => latest.current(next), TYPING_PAUSE);
    else refine(next);
  };

  // Stable: a screen holds it from an effect, and reads only refs.
  const hold = useCallback((on: boolean) => {
    if (held.current === on) return;
    held.current = on;
    if (on || !stale.current) return;
    stale.current = false;
    latest.current(now.current);
  }, []);

  return {
    entity,
    ...(definition === undefined ? {} : { definition }),
    input,
    question: narrowed(narrowing),
    searched: narrowed({ ...narrowing, pinned: undefined }),
    pinned: narrowing.pinned,
    viewport: narrowing.viewport,
    setViewport: (viewport) => {
      if (JSON.stringify(viewport) !== JSON.stringify(now.current.viewport))
        narrow({ viewport }, false);
    },
    pin: (cut) => narrow({ pinned: cut }, false),
    rows: reading.rows,
    meta,
    count: reading.count,
    dropped: reading.dropped,
    status: reading.status,
    error: reading.error,
    hasMore: paging === "more" && reading.hasMore && !capped,
    locale,
    more: () => {
      if (paging === "more" && !capped) void reading.more();
    },
    reload: () => void reading.reload(),
    text: narrowing.text,
    search: (text, options) => narrow({ text }, options?.now !== true),
    selection: narrowing.selection,
    filter: (selection) => narrow({ selection }, false),
    order: narrowing.order,
    orderBy: (order) =>
      narrow(
        { order: order === null ? [] : Array.isArray(order) ? order : [order as Sort] },
        false,
      ),
    paging,
    page: {
      index,
      size: pageSize,
      from: reading.rows.length === 0 ? 0 : index * pageSize + 1,
      to: index * pageSize + reading.rows.length,
      hasPrev: paging === "pages" && index > 0,
      hasNext: paging === "pages" && reading.cursor !== null,
      cursors,
      after: reading.cursor,
    },
    next: () => {
      if (paging === "pages" && reading.cursor !== null) turn([...cursors, reading.cursor]);
    },
    prev: () => {
      if (paging === "pages" && index > 0) turn(cursors.slice(0, -1));
    },
    resize: (next) => {
      const rows = Math.min(maxRows, Math.max(1, Math.floor(next)));
      if (!Number.isFinite(rows) || rows === pageSize) return;
      narrow({ size: rows }, false);
    },
    capped,
    hold,
  };
}

/**
 * How a reading beside a listing — its groups, its pivot — asks the same set: the listing's
 * entity through its `search`, beside the listing's input, with its definition.
 */
export function readerOf<T extends AnyRecord>(
  operations: OperationTransport,
  listing: Pick<Listing<T>, "entity" | "input" | "meta">,
): <R = T>(criteria: Criteria<R>, signal?: AbortSignal) => Promise<Page<R>> {
  return <R = T>(criteria: Criteria<R>, signal?: AbortSignal) =>
    readPage(operations, listing.entity, criteria as never, {
      input: listing.input,
      meta: listing.meta,
      ...(signal === undefined ? {} : { signal }),
    }) as Promise<Page<R>>;
}

/** A text that names what a listing reads — its entity and its input —, for an effect's deps. */
export function listingKeyOf(listing: Pick<Listing<unknown>, "entity" | "input">): string {
  return `${listing.entity.key} ${JSON.stringify(listing.input)}`;
}
