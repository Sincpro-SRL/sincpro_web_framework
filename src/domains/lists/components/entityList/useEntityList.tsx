"use client";

import { type EntityOperations, QUERY_PARAM } from "@sincpro/client-framework";
import type { TreeBranches } from "@sincpro/client-framework/react";
import {
  type ListSelection,
  useChosenGroups,
  useGlobalContext,
} from "@sincpro/client-framework/react";
import type { SavedLook } from "@sincpro/client-framework/records";
import { explain, ownCrumbs, recordKeyOf } from "@sincpro/client-framework/records";
import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { useCrumbs, usePhone, type WorkspaceApi } from "@sincpro/web-composer";
import type { OfferedAction } from "@sincpro/web-framework/domains/actions/entrypoints";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { presentationOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import { catalogLooksOf } from "@sincpro/web-framework/domains/lists/components/entityList/catalogLooks";
import {
  purposeOf,
  useListChoosing,
} from "@sincpro/web-framework/domains/lists/components/entityList/choosing";
import { useListColumns } from "@sincpro/web-framework/domains/lists/components/entityList/columns";
import {
  selectionInGroups,
  useListGrouping,
} from "@sincpro/web-framework/domains/lists/components/entityList/grouping";
import { useListOpening } from "@sincpro/web-framework/domains/lists/components/entityList/opening";
import { useListPaging } from "@sincpro/web-framework/domains/lists/components/entityList/paging";
import { useListPivot } from "@sincpro/web-framework/domains/lists/components/entityList/pivot";
import {
  configuredViews,
  type EditableColumns,
  emptyOf,
  type EntityListProps,
  type ListCells,
  NO_COMMANDS,
  viewsOf,
} from "@sincpro/web-framework/domains/lists/components/entityList/props";
import { useListRowActions } from "@sincpro/web-framework/domains/lists/components/entityList/rowActions";
import { rowLooksOf } from "@sincpro/web-framework/domains/lists/components/entityList/rowLooks";
import {
  listStateOf,
  shownReadingOf,
} from "@sincpro/web-framework/domains/lists/components/entityList/shown";
import { useAutoReload } from "@sincpro/web-framework/domains/lists/services/useAutoReload";
import type { ColumnLayout, ListProps, TableTree } from "@sincpro/web-ui";
import { type ReactNode, useEffect, useMemo, useState } from "react";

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
 * | the columns, the sheet's, what the faces sort by      | `useListColumns`    |
 * | a row's facts, its card, its tile                     | `rowLooksOf`        |
 * | the set crossed by two fields                         | `useListPivot`      |
 * | the groups the server counts                          | `useListGrouping`   |
 * | what is on screen: waited for, refused, asked again   | `shownReadingOf`    |
 * | the way through the set, the totals at the foot       | `useListPaging`     |
 * | a row's Commands, the trash, reordering by hand       | `useListRowActions` |
 *
 * What the screen asks wins over the named list's (`defineList`), which wins over the entity's
 * own look (`presented`), which wins over the model.
 */
export function useEntityList<
  T extends AnyRecord,
  Operations extends EntityOperations = EntityOperations,
>(
  {
    listing,
    api,
    columns: askedColumns,
    cells: askedCells,
    yesNo,
    editable: askedEditable,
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
  }: EntityListProps<T, Operations>,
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
  const catalogAsked = { queue, compare, review, calendar, gantt, timeline, map, plan };
  const views = viewsOf({
    asked: askedViews,
    written: writtenViews,
    named: definition?.views,
    configured: configuredViews({ pivot, ...catalogAsked }),
    embedded,
  });
  const recent =
    askedRecent === false
      ? undefined
      : askedRecent === true
        ? (definition?.key ?? listing.entity.kind)
        : askedRecent;
  const { meta, locale } = listing;
  // A screen names its columns by the record's fields; from here on they are the model's names.
  const cells = askedCells as ListCells<T> | undefined;
  const editable = askedEditable as EditableColumns | undefined;
  const written = contributed.cells;
  const cellsNow = useMemo(
    () => (written === undefined ? cells : { ...cells, ...written }),
    [cells, written],
  );
  const idOf = (row: T) => recordKeyOf(meta ?? listing.entity, row);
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
  const { savedViews } = useGlobalContext();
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
  const table = useListColumns({
    listing,
    api,
    columns,
    cells: cellsNow,
    yesNo,
    editable,
    columnsLeft,
    embedded,
    choosing,
    trailKey: opening.trailKey,
  });
  const looks = rowLooksOf({
    listing,
    columns: table.columns,
    naming: table.naming,
    openInOf: opening.openInOf,
  });
  const isPivot = present === "pivot" && views.includes("pivot");
  const crossing = useListPivot(listing, pivot, isPivot);
  const grouping = useListGrouping({
    listing,
    sums,
    columns: table.columns,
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
  const selection: ListProps<T>["selection"] =
    chosen.selection === undefined || !grouping.grouped
      ? chosen.selection
      : selectionInGroups(chosen.selection, chosen.chosen, grouping);
  const { totalled, paging } = useListPaging({
    listing,
    groups: grouping.groups,
    grouped: grouping.grouped,
    records: grouping.records,
    columns: table.columns,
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
    ...catalogAsked,
    views,
  });

  const { groups, grouped } = grouping;
  const state = listStateOf(
    shownReadingOf({
      listing,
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
      if (next !== present && listing.viewport !== undefined)
        listing.setViewport?.(undefined);
      setPresent(next);
    },
    ...grouping.grouping,
    // The whole order, as web-ui shows and sets it: ⇧-click on a header adds a field, the sort
    // menu reorders them — the same list the criteria builder writes. While the rows can be
    // dragged the order shown IS their position: no column sort.
    sort: rows.reorder.move === undefined ? table.sort : [],
    // The records come in it: a page of a longer set, which nobody can put in order from here.
    sortingMode: "server" as const,
    // The faces with no headers sort too, on the server. Not inside a record or a panel: a
    // handful of rows has no «Ordenar» to offer, and the table's headers still sort.
    ...(embedded ? {} : { sortable: table.sortable }),
    onSortChange: (next: readonly { key: string; direction: "asc" | "desc" }[]) =>
      listing.orderBy(
        next.map((one) => ({ field: one.key, descending: one.direction === "desc" })),
      ),
    state,
    filtered: listing.selection !== undefined || listing.text !== "",
    empty: emptyOf(empty, frameworkCopy().list),
    ...(selection === undefined ? {} : { selection }),
    ...opening.ways,
  };
  return {
    listing,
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
            look: { face: present, layout: table.layout },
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
      dialogs: [opening.started.dialogs, chosen.dialogs],
      /** The window of «Change a field…», while it is open. */
      window: chosen.window,
      startDock: opening.started.dock,
      chosenDock: chosen.dock,
      paging,
    },
    /** The faces' pieces: the same set read as a table, rows, a sheet, a pivot, cards, tiles. */
    face: {
      columns: table.columns,
      arrangeable: arrangeable ?? (keepsViews && own && savedViews !== undefined),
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
      tones: presentationOf(listing.entity).tones,
      folded: crossing.pivot,
      cardOfRow: looks.cardOf,
      tileOfRow: looks.tileOf,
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
