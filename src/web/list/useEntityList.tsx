"use client";

import { type EntityOperations, QUERY_PARAM } from "@sincpro/client-framework";
import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { useCrumbs, usePhone, type WorkspaceApi } from "@sincpro/web-composer";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { ownCrumbs } from "@sincpro/web-framework/core/crumbs";
import { explain } from "@sincpro/web-framework/core/explain";
import { recordKeyOf } from "@sincpro/web-framework/core/identity";
import type { SavedLook } from "@sincpro/web-framework/core/savedViews";
import { useFramework } from "@sincpro/web-framework/react/context";
import {
  type ListSelection,
  useChosenGroups,
} from "@sincpro/web-framework/react/useSelection";
import type { TreeBranches } from "@sincpro/web-framework/react/useTree";
import type { OfferedAction } from "@sincpro/web-framework/web/entity/action";
import { presentationOf } from "@sincpro/web-framework/web/entity/presentation";
import {
  purposeOf,
  useListChoosing,
} from "@sincpro/web-framework/web/list/entityList/choosing";
import { useListFaces } from "@sincpro/web-framework/web/list/entityList/faces";
import { useListGrouping } from "@sincpro/web-framework/web/list/entityList/grouping";
import { catalogLooksOf } from "@sincpro/web-framework/web/list/entityList/looks";
import { useListOpening } from "@sincpro/web-framework/web/list/entityList/opening";
import { useListPaging } from "@sincpro/web-framework/web/list/entityList/paging";
import {
  configuredViews,
  emptyOf,
  type EntityListProps,
  EVERY_VIEW,
  NO_COMMANDS,
} from "@sincpro/web-framework/web/list/entityList/props";
import { useListRowActions } from "@sincpro/web-framework/web/list/entityList/rowActions";
import { useAutoReload } from "@sincpro/web-framework/web/useAutoReload";
import type { ColumnLayout, TableTree } from "@sincpro/web-ui";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";

export type {
  EditableColumns,
  EntityCalendar,
  EntityCompare,
  EntityEmpty,
  EntityFace,
  EntityGantt,
  EntityListProps,
  EntityListSet,
  EntityMap,
  EntityPlan,
  EntityQueue,
  EntityReview,
  EntityTimeline,
  NamedFilter,
  View,
} from "@sincpro/web-framework/web/list/entityList/props";

/**
 * What the list's tree wrote besides its props — `EntityList.RowActions`, `.SelectionActions`,
 * `.Actions` with actions in it, `.Column` —, as the root collected it.
 */
export type ListContributions<T extends AnyRecord> = {
  /** What hangs from its records, when they hang from one another (`useTree`). */
  branches?: TreeBranches<T> | undefined;
  /** What each row offers of the `<Action>`s written in `EntityList.RowActions`. */
  rows?: { any: boolean; offered: (row: T) => readonly OfferedAction[] } | undefined;
  /** …in `EntityList.SelectionActions`, on what is chosen. */
  selection?:
    | { any: boolean; offered: (chosen: ListSelection<T>) => readonly OfferedAction[] }
    | undefined;
  /** …in `EntityList.Actions`: the bar's, with «Nuevo». */
  screen?: { any: boolean; offered: () => readonly OfferedAction[] } | undefined;
  /** The cells `EntityList.Column` wrote: over the `cells` prop. */
  cells?: Readonly<Record<string, (row: T) => ReactNode>> | undefined;
};

/**
 * The cells as the table keeps them: one function per field, the same while the fields are, each
 * calling the screen's latest. So `cells` needs no memo — an inline object closing over state
 * is read fresh on every draw without rebuilding the table's columns.
 */
function useStableCells<T>(
  cells: Readonly<Partial<Record<string, (row: T) => ReactNode>>> | undefined,
): Readonly<Partial<Record<string, (row: T) => ReactNode>>> | undefined {
  const now = useRef(cells);
  now.current = cells;
  const names =
    cells === undefined
      ? ""
      : Object.keys(cells)
          .filter((name) => cells[name] !== undefined)
          .join("\u0000");
  return useMemo(
    () =>
      names === ""
        ? undefined
        : Object.fromEntries(
            names
              .split("\u0000")
              .map((name) => [name, (row: T) => now.current?.[name]?.(row) ?? null]),
          ),
    [names],
  );
}

/** The branches of the listing as web-ui's table opens them. */
function tableTreeOf<T>(branches: TreeBranches<T>): TableTree<T> {
  return {
    childrenOf: branches.childrenOf,
    hasChildren: branches.hasChildren,
    // At its ceiling a branch offers no next page: the list says to search (`capped`).
    countOf: (row) => (branches.hasMore(row) ? branches.countOf(row) : undefined),
    onMore: branches.more,
    open: branches.open,
    onOpenChange: (_open, { row }) => branches.toggle(row),
  };
}

/** What `useCrumbs` reads when the list is not in a workspace: no trail, and nothing to follow. */
const NO_TRAIL: ReturnType<WorkspaceApi["crumbs"]> = [];
const NOTHING_TO_FOLLOW: {
  crumbs: WorkspaceApi["crumbs"];
  context: Pick<WorkspaceApi["context"], "subscribe">;
  layout: Pick<WorkspaceApi["layout"], "phone" | "subscribe">;
} = {
  crumbs: () => NO_TRAIL,
  context: { subscribe: () => () => undefined },
  layout: { phone: () => false, subscribe: () => () => undefined },
};
const NO_WORKSPACE = NOTHING_TO_FOLLOW as WorkspaceApi;

/**
 * Everything an `EntityList` knows before it draws, as web-ui's PROPS for each region — the
 * regions are drawn by its parts (`EntityList.tsx`).
 *
 * Context: this was the first 600 lines of `EntityList`, every concern mixed with its tree. It is
 * now the composition of one hook per concern, each in `entityList/` and each readable alone:
 *
 * | Concern                                               | Hook                |
 * | ----------------------------------------------------- | ------------------- |
 * | why it is open, what is chosen and what is done to it | `useListChoosing`   |
 * | what a row does, where its record opens, «Nuevo»      | `useListOpening`    |
 * | the columns, the sheet, a row's facts, cards, pivot   | `useListFaces`      |
 * | the groups the server counts, what failed             | `useListGrouping`   |
 * | the way through the set, the totals at the foot       | `useListPaging`     |
 * | a row's Commands, the trash, reordering by hand       | `useListRowActions` |
 *
 * What the screen asks wins over the named list's (`defineList`), which wins over the entity's
 * own look (`presented`), which wins over the model.
 */
export function useEntityList<
  T extends AnyRecord,
  O extends EntityOperations = EntityOperations,
>(
  {
    listing,
    api,
    columns: askedColumns,
    cells,
    yesNo,
    editable,
    views: askedViews,
    title,
    description,
    crumbs,
    actions,
    onOpen,
    onPeek,
    openTargets,
    onOpenIn,
    pivot,
    empty,
    search = "bar",
    recent: askedRecent = false,
    savedViews: keepsViews = true,
    arrangeable,
    sums,
    filters,
    facets,
    groupable,
    selectable = false,
    selection: held,
    selectionActions,
    changeMany,
    autoReload,
    detail,
    embedded = false,
    create = true,
    commands = NO_COMMANDS,
    rowActions: askedRowActions,
    faces,
    queue,
    compare,
    review,
    calendar,
    gantt,
    timeline,
    map,
    plan,
  }: EntityListProps<T, O>,
  /** The faces the screen's tree writes, when it writes one (`EntityList.Table`…). */
  writtenViews?: readonly string[],
  /** What the tree wrote besides — actions, columns (`EntityList.tsx` collects them). */
  contributed: ListContributions<T> = {},
) {
  // 1. What the screen asked, over the named list's and the entity's.
  const definition = listing.definition;
  const reloading = useAutoReload(autoReload, { entity: listing.entity });
  const columns =
    askedColumns ?? definition?.columns ?? presentationOf(listing.entity).columns;
  const extra = configuredViews({
    pivot,
    queue,
    compare,
    review,
    calendar,
    gantt,
    timeline,
    map,
    plan,
  });
  const views =
    askedViews ??
    writtenViews ??
    definition?.views ??
    (embedded ? ["table"] : extra.length === 0 ? EVERY_VIEW : [...EVERY_VIEW, ...extra]);
  const recent =
    askedRecent === false
      ? undefined
      : askedRecent === true
        ? (definition?.key ?? listing.entity.kind)
        : askedRecent;
  const { meta, locale } = listing;
  const written = contributed.cells;
  const cellsNow = useStableCells<T>(
    written === undefined ? cells : cells === undefined ? written : { ...cells, ...written },
  );
  const idOf = (row: T) => recordKeyOf(meta, row);
  const [present, setPresent] = useState<string>(views[0] ?? "table");
  /** How the person left the columns: as they arranged them here, or as the view they opened. */
  const [columnsLeft, setColumnsLeft] = useState<Pick<SavedLook, "columns" | "layout">>({});

  // 2. The box search: opened to choose on what was typed in a picker (`chooserRef(query)`), it
  // starts searched; then its text is a draft until Enter — typing asks the server nothing.
  const asked = api?.self.params?.[QUERY_PARAM] ?? "";
  const [draft, setDraft] = useState(asked === "" ? listing.text : asked);
  useEffect(() => {
    if (asked !== "" && search === "box") listing.search(asked, { now: true });
    // Once, as it opens: what the person types next is theirs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 3. Why it is open, and what is chosen.
  const { choosing, choosingMany } = purposeOf(api);
  // Not where it is a part of something else — inside a record, or opened to choose.
  const own = !embedded && !choosing && !choosingMany;
  const { savedViews } = useFramework();
  const chosen = useListChoosing({
    listing,
    api,
    idOf,
    held,
    selectable,
    selectionActions,
    // Opened to answer whoever asked, a list changes nothing.
    changeMany: choosing ? undefined : changeMany,
    choosingMany,
    compare:
      compare !== undefined ||
      views.includes("compare") ||
      writtenViews?.includes("compare") === true,
    contributed: contributed.selection,
  });

  // 4. What a row does and where its record opens.
  const opening = useListOpening({
    listing,
    api,
    idOf,
    chosen: chosen.chosen,
    choosing,
    choosingMany,
    embedded,
    create,
    actions,
    onOpen,
    onPeek,
    openTargets,
    onOpenIn,
    contributed: contributed.screen,
  });
  // `useCrumbs`, not `api.crumbs()`: the crumb must follow a name given later (`setTitle`).
  // Without a workspace it reads a trail that never changes — a hook cannot be skipped.
  const following = useCrumbs(api ?? NO_WORKSPACE);
  usePhone(api ?? NO_WORKSPACE); // where a row opens follows the mode (`targetsFor`)
  // The workspace's crumbs say each view's whole name; in the trail a crumb says only what is
  // its own — «Pagos», not «Pagos · María Fernanda» under «María Fernanda».
  const trail = crumbs ?? (embedded || api === undefined ? undefined : ownCrumbs(following));

  // 5. The set read several ways, grouped, and walked through.
  const face = useListFaces({
    listing,
    api,
    idOf,
    columns,
    cells: cellsNow,
    yesNo,
    choosing,
    refOf: opening.refOf,
    elsewhere: opening.elsewhere,
    opens: opening.opens,
    openInOf: opening.openInOf,
    present,
    views,
    pivot,
    columnsLeft,
    embedded,
    editable,
  });
  const grouping = useListGrouping({
    listing,
    sums,
    columns: face.columns,
    present,
    idOf,
  });
  useChosenGroups(chosen.chosen, grouping.groups);
  // Records that hang from one another open in the table; every other face — and a grouping —
  // reads the whole set, or it would show the first level as if it were all there is.
  const { branches } = contributed;
  const { tree } = listing;
  const showsTree = present === "table" && !grouping.grouped;
  // After every render: another hand shows it too — a grouping undone in another face —, and
  // `show` changes nothing when it already is so.
  useEffect(() => {
    tree?.show(showsTree);
  });
  // A grouped list chooses a group whole from its band, and answers for a row by the group it
  // is drawn in — a row of a group chosen whole is chosen without its key ever being ticked.
  const selection =
    chosen.selection === undefined || !grouping.grouped
      ? chosen.selection
      : {
          ...chosen.selection,
          has: (id: string) => chosen.chosen.isChosen(id, grouping.pathOfRow(id)),
          toggle: (id: string) => chosen.chosen.toggle(id, grouping.pathOfRow(id)),
          count: chosen.chosen.size ?? 0,
          groups: {
            state: (key: string) => {
              const group = grouping.chosenGroupOf(key);
              return group === undefined ? false : chosen.chosen.groupState(group.path);
            },
            toggle: (key: string) => {
              const group = grouping.chosenGroupOf(key);
              if (group !== undefined) chosen.chosen.toggleGroup(group);
            },
          },
        };
  const { totalled, paging } = useListPaging({
    listing,
    groups: grouping.groups,
    grouped: grouping.grouped,
    records: grouping.records,
    columns: face.columns,
    embedded,
    present,
  });

  // 6. What can be done to a row.
  const rows = useListRowActions({
    listing,
    idOf,
    commands,
    rowActions: askedRowActions,
    contributed: contributed.rows,
    grouped: grouping.grouped,
    choosing,
  });

  const catalog = catalogLooksOf({
    listing,
    columns,
    cells: cellsNow,
    queue,
    compare,
    review,
    calendar,
    gantt,
    timeline,
    map,
    plan,
    views,
  });

  const { groups, grouped, failure } = grouping;
  const refreshing = grouped
    ? groups.status === "loading" && groups.buckets.length > 0
    : listing.status === "loading" &&
      (listing.rows.length > 0 || listing.viewport !== undefined);
  return {
    listing,
    meta,
    locale,
    embedded,
    views,
    present,
    /** web-ui `List`'s own props: the set, its state, its order, its groups, what a row does. */
    root: {
      items: rows.reorder.rows,
      keyOf: idOf,
      embedded,
      present,
      onPresentChange: (next: string) => {
        if (next !== present && listing.viewport !== undefined)
          listing.setViewport?.(undefined);
        setPresent(next);
      },
      ...grouping.grouping,
      // The whole order, as web-ui shows and sets it: ⇧-click on a header adds a field, the sort
      // menu reorders them — the same list the criteria builder writes. While the rows can be
      // dragged the order shown IS their position: no column sort.
      sort: rows.reorder.move === undefined ? face.sortStates : [],
      // The faces with no headers sort too, on the server. Not inside a record or a panel: a
      // handful of rows has no «Ordenar» to offer, and the table's headers still sort.
      ...(embedded ? {} : { sortable: face.sortable }),
      onSortChange: (next: readonly { key: string; direction: "asc" | "desc" }[]) =>
        listing.orderBy(
          next.map((one) => ({ field: one.key, descending: one.direction === "desc" })),
        ),
      state: {
        // Only the FIRST reading shows the skeleton. Refining keeps the rows on screen until the
        // server answers — a row that vanished under the pointer lost a click — and `refreshing`
        // draws a quiet bar over them: asking, not gone.
        loading: grouped
          ? groups.status === "loading" && groups.buckets.length === 0
          : listing.status === "loading" &&
            listing.rows.length === 0 &&
            listing.viewport === undefined,
        refreshing,
        error:
          failure === null
            ? null
            : [failure.heading, failure.sentence].filter(Boolean).join(". "),
        // Offered only when asking again can help: «you have no access» does not change.
        onRetry:
          failure?.retryable === true
            ? grouped
              ? groups.reload
              : listing.reload
            : undefined,
      },
      filtered: listing.selection !== undefined || listing.text !== "",
      empty: emptyOf(empty, frameworkCopy().list),
      ...(selection === undefined ? {} : { selection }),
      ...opening.ways,
    },
    /** The bar's pieces. */
    readings: reloading.readings,
    bar: {
      autoReload,
      reloading,
      refreshing,
      trail,
      title: title ?? definition?.title ?? nameOf(meta, locale),
      description: description ?? definition?.description,
      search,
      filters: filters ?? definition?.filters ?? [],
      groups,
      groupable: groupable ?? definition?.groupable,
      facets: facets ?? definition?.facets,
      asked,
      recent,
      saved: !(keepsViews && own)
        ? undefined
        : {
            list: definition?.key ?? listing.entity.kind,
            look: { face: present, layout: face.columnsLayout },
            onLook: (look: SavedLook) => {
              if (views.includes(look.face)) setPresent(look.face);
              setColumnsLeft({ columns: look.columns, layout: look.layout });
            },
          },
      draft,
      setDraft,
      drawn: opening.started.drawn,
      creating: opening.started.creating,
      /** The windows of the actions given with their own (`DockedAction`). */
      dialogs: opening.started.dialogs,
      /** The window of «Change a field…», while it is open. */
      window: chosen.window,
      startDock: opening.started.dock,
      chosenDock: chosen.dock,
      paging,
    },
    /** The faces' pieces: the same set read as a table, rows, a sheet, a pivot, cards, tiles. */
    face: {
      columns: face.columns,
      arrangeable: arrangeable ?? (keepsViews && own && savedViews !== undefined),
      columnsLayout: face.columnsLayout,
      arrangeColumns: (layout: ColumnLayout) => setColumnsLeft({ layout }),
      totalled,
      rowActions: rows.rowActions,
      // A record of a tree is moved to another place by its field, never dragged among the rest.
      reorder: tree?.isShown === true ? undefined : rows.reorder.move,
      tree:
        tree?.isShown === true && branches !== undefined ? tableTreeOf(branches) : undefined,
      detail,
      rowOf: face.rowOf,
      sheetColumns: face.sheetColumns,
      tones: face.tones,
      folded: face.folded,
      cardOfRow: face.cardOfRow,
      tileOfRow: face.tileOfRow,
      faces: faces ?? [],
    },
    /** The catalog faces: field names mapped onto web-ui's functions over the record. */
    catalog,
    /** What happened to a gesture on the list: rows moved elsewhere, a command refused. */
    notices: {
      movedElsewhere: rows.reorder.elsewhere,
      dismissMoved: rows.reorder.dismiss,
      refused: rows.refused,
      /** A branch of the tree could not be read, or holds more than the list grows to. */
      branch: branches?.error == null ? null : explain(branches.error),
      branchCapped: branches?.capped === true,
    },
  };
}

/** What a list's root and its parts read. */
export type EntityListState<T extends AnyRecord = AnyRecord> = ReturnType<
  typeof useEntityList<T, EntityOperations>
>;
