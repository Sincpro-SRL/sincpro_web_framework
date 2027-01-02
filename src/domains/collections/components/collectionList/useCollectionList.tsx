"use client";

import { explain } from "@sincpro/client-framework";
import type { SavedLook } from "@sincpro/client-framework/collections";
import { recordKeyOf } from "@sincpro/client-framework/fields";
import {
  type ListSelection,
  type TreeBranches,
  useGlobalContext,
} from "@sincpro/client-framework/react";
import type { RecordCommands } from "@sincpro/client-framework/records";
import { useChosenGroups } from "@sincpro/client-framework/screens";
import { type AnyRecord, type Fields, nameOf } from "@sincpro/criteria";
import type { OfferedAction } from "@sincpro/web-framework/domains/actions/entrypoints";
import { catalogLooksOf } from "@sincpro/web-framework/domains/collections/components/collectionList/catalogLooks";
import { useListChoosing } from "@sincpro/web-framework/domains/collections/components/collectionList/choosing";
import { useListColumns } from "@sincpro/web-framework/domains/collections/components/collectionList/columns";
import {
  selectionInGroups,
  useListGrouping,
} from "@sincpro/web-framework/domains/collections/components/collectionList/grouping";
import { useListPaging } from "@sincpro/web-framework/domains/collections/components/collectionList/paging";
import {
  type CollectionListProps,
  configuredViews,
  type EditableColumns,
  emptyOf,
  type ListCells,
  NO_COMMANDS,
  viewsOf,
} from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { useListRowActions } from "@sincpro/web-framework/domains/collections/components/collectionList/rowActions";
import { rowLooksOf } from "@sincpro/web-framework/domains/collections/components/collectionList/rowLooks";
import {
  listStateOf,
  shownReadingOf,
} from "@sincpro/web-framework/domains/collections/components/collectionList/shown";
import { useListWays } from "@sincpro/web-framework/domains/collections/components/collectionList/ways";
import { useAutoReload } from "@sincpro/web-framework/domains/collections/services/useAutoReload";
import { useFoldedPivot } from "@sincpro/web-framework/domains/collections/services/useFoldedPivot";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { lookOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import type { ColumnLayout, ListProps, PivotKey, TableTree } from "@sincpro/web-ui";
import { type ReactNode, useEffect, useMemo, useState } from "react";

/**
 * What the list's tree wrote besides its props — `CollectionList.RowActions`, `.SelectionActions`,
 * `.Actions` with actions in it, `.Column` —, as the root collected it.
 */
export type ListContributions<T extends object> = {
  /** What hangs from its records, when they hang from one another (`useTree`). */
  branches?: TreeBranches<T> | undefined;
  /** What each row offers of the `<Action>`s written in `CollectionList.RowActions`. */
  rows?: { any: boolean; offered: (row: T) => readonly OfferedAction[] } | undefined;
  /** …in `CollectionList.SelectionActions`, on what is chosen. */
  selection?:
    | { any: boolean; offered: (chosen: ListSelection<T>) => readonly OfferedAction[] }
    | undefined;
  /** …in `CollectionList.Actions`: the bar's, with «Nuevo». */
  screen?: { any: boolean; offered: () => readonly OfferedAction[] } | undefined;
  /** The cells `CollectionList.Column` wrote: over the `cells` prop. */
  cells?: Readonly<Record<string, (row: T) => ReactNode>> | undefined;
};

const NO_FILTERS: readonly never[] = [];

/** The branches of the collection as web-ui's table opens them. */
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

/**
 * Everything a `CollectionList` knows before it draws, as web-ui's PROPS for each region — the
 * regions are drawn by its parts (`CollectionList.tsx`). It knows what it is handed: a collection,
 * and — when they matter — who answers for one of its rows and how one looks. Never an entity, a
 * server nor where a record opens.
 *
 * Context: it is the composition of one hook per concern, each in `collectionList/` and each
 * readable alone:
 *
 * | Concern                                            | Hook                |
 * | -------------------------------------------------- | ------------------- |
 * | what is chosen, and what is done with it           | `useListChoosing`   |
 * | what a row does, what the list starts              | `useListWays`       |
 * | the columns, the sheet's, what the faces sort by   | `useListColumns`    |
 * | a row's facts, its card, its tile                  | `rowLooksOf`        |
 * | the set crossed by two fields                      | `useFoldedPivot`    |
 * | the groups, counted by whoever has the rows        | `useListGrouping`   |
 * | what is on screen: waited for, refused, asked again | `shownReadingOf`   |
 * | the way through the set, the totals at the foot    | `useListPaging`     |
 * | a row's commands, the trash, reordering by hand    | `useListRowActions` |
 *
 * What the screen asks wins over how the data look (`RecordLook`), which wins over their structure.
 */
export function useCollectionList<T extends object, Commands = RecordCommands>(
  {
    collection,
    record,
    look = lookOf<T>(collection.definition),
    columns: askedColumns,
    cells: askedCells,
    yesNo,
    editable: askedEditable,
    views: askedViews,
    title,
    description,
    crumbs,
    actions,
    onCreate,
    createLabel,
    onOpen,
    onPeek,
    openTargets,
    onOpenIn,
    onOpenGroup,
    nameCell,
    onChoose,
    onChooseMany,
    onSelect,
    pivot,
    empty,
    search = "bar",
    searchText = "",
    recent,
    savedViews: keptAs,
    arrangeable,
    measures,
    filters = NO_FILTERS,
    facets,
    groupable,
    selectable = false,
    selection: held,
    selectionActions,
    changeMany,
    autoReload,
    detail,
    embedded = false,
    trash = false,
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
  }: CollectionListProps<T, Commands>,
  /** The faces the screen's tree writes, when it writes one (`CollectionList.Table`…). */
  writtenViews?: readonly string[],
  /** What the tree wrote besides — actions, columns (`CollectionList.tsx` collects them). */
  contributed: ListContributions<T> = {},
) {
  // 1. What the screen asked, over how the data look.
  const { definition } = collection;
  const reloading = useAutoReload(autoReload, { of: definition });
  const columns = askedColumns ?? look.columns;
  const catalogAsked = { queue, compare, review, calendar, gantt, timeline, map, plan };
  const views = viewsOf({
    asked: askedViews,
    written: writtenViews,
    looked: look.views,
    configured: configuredViews({ pivot, ...catalogAsked }),
    embedded,
  });
  const { meta, locale } = collection;
  // A screen names its columns by the record's fields; from here on they are the structure's names.
  const cells = askedCells as ListCells<T> | undefined;
  const editable = askedEditable as EditableColumns | undefined;
  const written = contributed.cells;
  const cellsNow = useMemo(
    () => (written === undefined ? cells : { ...cells, ...written }),
    [cells, written],
  );
  const idOf = (row: T) => recordKeyOf(meta ?? definition, row);
  const [present, setPresent] = useState<string>(views[0] ?? "table");
  /** How the person left the columns: as they arranged them here, or as the view they opened. */
  const [columnsLeft, setColumnsLeft] = useState<Pick<SavedLook, "columns" | "layout">>({});

  // 2. The box search: opened on what was typed in a picker, it starts searched; then its text is a
  // draft until Enter — typing asks nothing.
  const [draft, setDraft] = useState(searchText === "" ? collection.text : searchText);
  useEffect(() => {
    if (searchText !== "" && search === "box") collection.search(searchText, { now: true });
    // Once, as it opens: what the person types next is theirs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 3. What is chosen. Opened to answer whoever asked, a list changes nothing.
  const choosing = onChoose !== undefined || onChooseMany !== undefined;
  const { savedViews } = useGlobalContext();
  const chosen = useListChoosing({
    collection,
    record,
    idOf,
    held,
    selectable,
    selectionActions,
    changeMany: choosing ? undefined : changeMany,
    onChooseMany,
    onSelect,
    compare:
      compare !== undefined ||
      views.includes("compare") ||
      writtenViews?.includes("compare") === true,
    contributed: contributed.selection,
  });

  // 4. What a row does, and what the list starts.
  const ways = useListWays({
    collection,
    idOf,
    chosen: chosen.chosen,
    embedded,
    actions,
    onCreate,
    createLabel,
    onOpen,
    onPeek,
    openTargets,
    onOpenIn,
    onChoose,
    onChooseMany,
    contributed: contributed.screen,
  });

  // 5. The set read several ways, grouped, and walked through.
  const table = useListColumns({
    collection,
    record,
    look,
    columns,
    cells: cellsNow,
    yesNo,
    editable,
    columnsLeft,
    embedded,
    choosing,
    nameCell,
  });
  const looks = rowLooksOf({
    collection,
    look,
    columns: table.columns,
    naming: table.naming,
    openInOf: ways.openInOf,
  });
  const isPivot = present === "pivot" && views.includes("pivot");
  // Only the face on screen asks.
  const crossing = useFoldedPivot(collection, isPivot ? (pivot ?? null) : null);
  const grouping = useListGrouping({
    collection,
    measures,
    columns: table.columns,
    present,
    idOf,
  });
  useChosenGroups(chosen.chosen, grouping.groups);
  // Records that hang from one another open in the table; every other face — and a grouping —
  // reads the whole set, or it would show the first level as if it were all there is.
  const { branches } = contributed;
  const { tree } = collection;
  const showsTree = present === "table" && !grouping.grouped;
  // After every render: another hand shows it too — a grouping undone in another face —, and
  // `show` changes nothing when it already is so.
  useEffect(() => {
    tree?.show(showsTree);
  });
  const selection: ListProps<T>["selection"] =
    chosen.selection === undefined || !grouping.grouped
      ? chosen.selection
      : selectionInGroups(chosen.selection, chosen.chosen, grouping);
  const { totalled, paging } = useListPaging({
    collection,
    groups: grouping.groups,
    crossing: isPivot ? crossing : null,
    grouped: grouping.grouped,
    records: grouping.records,
    columns: table.columns,
    embedded,
    present,
  });

  // 6. What can be done to a row.
  const rows = useListRowActions({
    collection,
    record,
    trash,
    idOf,
    commands,
    rowActions: askedRowActions,
    contributed: contributed.rows,
    grouped: grouping.grouped,
    choosing,
  });

  const catalog = catalogLooksOf({
    collection,
    look,
    columns,
    cells: cellsNow,
    ...catalogAsked,
    views,
  });

  const { groups, grouped } = grouping;
  const state = listStateOf(
    shownReadingOf({
      collection,
      groups: grouped ? groups : null,
      crossing: isPivot ? crossing : null,
    }),
  );
  /** web-ui `List`'s own props: the set, its state, its order, its groups, what a row does. */
  const root: Omit<ListProps<T>, "children"> = {
    items: rows.reorder.rows,
    keyOf: idOf,
    embedded,
    present,
    onPresentChange: (next: string) => {
      if (next !== present && collection.viewport !== undefined)
        collection.setViewport?.(undefined);
      setPresent(next);
    },
    ...grouping.grouping,
    // The whole order, as web-ui shows and sets it: ⇧-click on a header adds a field, the sort
    // menu reorders them — the same list the criteria builder writes. While the rows can be
    // dragged the order shown IS their position: no column sort.
    sort: rows.reorder.move === undefined ? table.sort : [],
    // The records come in it: a page of a longer set, which nobody can put in order from here.
    sortingMode: "server" as const,
    // The faces with no headers sort too. Not inside a record or a panel: a
    // handful of rows has no «Ordenar» to offer, and the table's headers still sort.
    ...(embedded ? {} : { sortable: table.sortable }),
    onSortChange: (next: readonly { key: string; direction: "asc" | "desc" }[]) =>
      collection.orderBy(
        next.map(({ key, direction }) => ({
          field: key as Fields<T>,
          descending: direction === "desc",
        })),
      ),
    state,
    filtered: collection.selection !== undefined || collection.text !== "",
    empty: emptyOf(empty, frameworkCopy().list),
    ...(selection === undefined ? {} : { selection }),
    ...ways.ways,
  };
  return {
    collection,
    look,
    meta,
    locale,
    embedded,
    views,
    present,
    root,
    /** The bar's pieces. */
    readings: reloading.readings,
    bar: {
      autoReload,
      reloading,
      refreshing: state.refreshing,
      trail: crumbs,
      title: title ?? nameOf(meta, locale),
      description,
      search,
      filters,
      groups,
      groupable,
      facets,
      asked: searchText,
      recent,
      saved:
        keptAs === undefined
          ? undefined
          : {
              list: keptAs,
              look: { face: present, layout: table.layout },
              onLook: (look: SavedLook) => {
                if (views.includes(look.face)) setPresent(look.face);
                setColumnsLeft({ columns: look.columns, layout: look.layout });
              },
            },
      draft,
      setDraft,
      drawn: ways.started.drawn,
      creating: ways.started.creating,
      createLabel: ways.started.createLabel,
      /** The windows of the actions given with their own (`DockedAction`). */
      dialogs: [ways.started.dialogs, chosen.dialogs],
      /** The window of «Change a field…», while it is open. */
      window: chosen.window,
      startDock: ways.started.dock,
      chosenDock: chosen.dock,
      paging,
    },
    /** The faces' pieces: the same set read as a table, rows, a sheet, a pivot, cards, tiles. */
    face: {
      columns: table.columns,
      arrangeable: arrangeable ?? (keptAs !== undefined && savedViews !== undefined),
      columnsLayout: table.layout,
      arrangeColumns: (layout: ColumnLayout) => setColumnsLeft({ layout }),
      totalled,
      rowActions: rows.rowActions,
      // A record of a tree is moved to another place by its field, never dragged among the rest.
      reorder: tree?.isShown === true ? undefined : rows.reorder.move,
      tree:
        tree?.isShown === true && branches !== undefined ? tableTreeOf(branches) : undefined,
      detail,
      rowOf: looks.rowOf,
      sheetColumns: table.sheetColumns,
      tones: look.tones,
      folded: crossing.pivot,
      openCrossing:
        onOpenGroup === undefined || !crossing.opens
          ? undefined
          : (row: PivotKey, column: PivotKey) => {
              const group = crossing.groupOf(row, column);
              if (group !== undefined) onOpenGroup(group);
            },
      cardOfRow: looks.cardOf,
      tileOfRow: looks.tileOf,
      faces: faces ?? [],
    },
    /** The catalog faces: field names mapped onto web-ui's functions over the record. */
    catalog,
    /** What happened to a gesture on the list: rows moved elsewhere, a command refused. */
    notices: {
      movedElsewhere: rows.reorder.elsewhere,
      dismissMoved: rows.reorder.reset,
      refused: rows.refused,
      /** A branch of the tree could not be read, or holds more than the list grows to. */
      branch: branches?.error == null ? null : explain(branches.error),
      branchCapped: branches?.capped === true,
    },
  };
}

/** What a list's root and its parts read. */
export type CollectionListState<T extends object = AnyRecord> = ReturnType<
  typeof useCollectionList<T, RecordCommands>
>;
