"use client";

import type { CollectionCommands } from "@sincpro/client-framework/collections";
import { ReadingsBoundary, useTree } from "@sincpro/client-framework/react";
import type { RecordCommands } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import {
  Actions,
  Bar,
  Crumbs,
  Identity,
  Pager,
  Search,
} from "@sincpro/web-framework/domains/collections/components/collectionList/bar";
import {
  Column,
  type ListColumnProps,
  Metrics,
  RowActions,
  SelectionActions,
} from "@sincpro/web-framework/domains/collections/components/collectionList/contributions";
import {
  Board,
  Calendar,
  Compare,
  Faces,
  Gantt,
  type ListCalendarProps,
  type ListGanttProps,
  type ListMapProps,
  type ListPlanProps,
  type ListTimelineProps,
  MapFace,
  Pivot,
  Plan,
  Queue,
  Review,
  Rows,
  Sheet,
  Table,
  Tiles,
  Timeline,
} from "@sincpro/web-framework/domains/collections/components/collectionList/faces";
import {
  Metric,
  Stages,
} from "@sincpro/web-framework/domains/collections/components/collectionList/figures";
import { Notices } from "@sincpro/web-framework/domains/collections/components/collectionList/notices";
import type {
  CollectionCompare,
  CollectionListProps,
  CollectionQueue,
  CollectionReview,
} from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { useListScopes } from "@sincpro/web-framework/domains/collections/components/collectionList/scopes";
import { ListContext } from "@sincpro/web-framework/domains/collections/components/collectionList/state";
import {
  type CollectionListState,
  useCollectionList,
} from "@sincpro/web-framework/domains/collections/components/collectionList/useCollectionList";
import {
  askedByFaces,
  readCollectionList,
  whereWritten,
} from "@sincpro/web-framework/domains/collections/components/collectionList/written";
import { resolveParts } from "@sincpro/web-framework/domains/common/entrypoints";
import { List } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * The parts that name a field. One written inside a list cannot see what the list holds, so whose
 * the fields are is said where it matters, and then one they do not have does not compile:
 *
 *     <CollectionList.Queue<Due> category="state" />
 *
 * A column learns it from its cell: `row` is what the component asks for.
 */
type FieldParts = {
  Column: <T extends object>(props: ListColumnProps<T>) => ReactNode;
  Queue: <T extends object = AnyRecord>(props: CollectionQueue<T>) => ReactNode;
  Compare: <T extends object = AnyRecord>(props: CollectionCompare<T>) => ReactNode;
  Review: <T extends object = AnyRecord>(props: CollectionReview<T>) => ReactNode;
  Calendar: <T extends object = AnyRecord>(props: ListCalendarProps<T>) => ReactNode;
  Gantt: <T extends object = AnyRecord>(props: ListGanttProps<T>) => ReactNode;
  Timeline: <T extends object = AnyRecord>(props: ListTimelineProps<T>) => ReactNode;
  Map: <T extends object = AnyRecord>(props: ListMapProps<T>) => ReactNode;
  Plan: <T extends object = AnyRecord>(props: ListPlanProps<T>) => ReactNode;
};

const FIELD_PARTS = {
  Column,
  Queue,
  Compare,
  Review,
  Calendar,
  Gantt,
  Timeline,
  Map: MapFace,
  Plan,
} as FieldParts;

/**
 * The root reads what is written (`readCollectionList`), asks `useCollectionList` for the rest and
 * hands web-ui's `List` the tree its parts resolve to: it decides nothing by itself.
 */
function CollectionListRoot<
  T extends object,
  Commands = RecordCommands,
  Many = CollectionCommands,
>({
  children,
  ...given
}: CollectionListProps<T, Commands, Many> & {
  /** The list's tree. Without it, the default: the bar, the faces it offers, the notices. */
  children?: ReactNode;
}) {
  // Which commands the collection has is for who writes the list: here they are any.
  const props = given as CollectionListProps<T, Commands>;
  const { collection, record } = props;
  const written = readCollectionList<T>(children);
  const branches = useTree(collection);
  const { screen, rows, selection } = useListScopes(collection, record, branches);
  const state = useCollectionList(askedByFaces(props, children), written.faces, {
    branches,
    rows,
    selection,
    screen: { any: screen.any, offered: () => screen.offered(undefined) },
    cells: written.cells,
  }) as CollectionListState;
  return (
    <ReadingsBoundary readings={state.readings}>
      <ListContext.Provider value={state}>
        <List<AnyRecord> {...state.root}>
          {whereWritten(resolveParts(written.treeOf(state.faces.ids), state))}
        </List>
        {/* What the tree wrote as actions — drawn by the list with its own, from here. */}
        {screen.host(written.actions.screen)}
        {rows.host(written.actions.rows)}
        {selection.host(written.actions.selection)}
        {screen.window}
        {rows.window}
        {selection.window}
        {state.bar.dialogs}
        {state.bar.window}
      </ListContext.Provider>
    </ReadingsBoundary>
  );
}

/**
 * Many data, drawn: the bar, the search, the set in the faces it offers, and the way through it —
 * written as a tree of parts. It is handed a collection with everything that can be asked of it, and
 * asks for nothing else:
 *
 *     // rows written by hand
 *     <CollectionList collection={useCollection([{ concept: "Light", amount: 120 }])} />
 *
 *     // what a use case, a file or a server answers: the same list
 *     <CollectionList collection={useCollection(dues, { order: "-amount" })}
 *       columns={["concept", "amount"]} onOpen={(due) => show(due)} />
 *
 *     // the part of the application that lists the lines of a journal entry, of wherever they come
 *     function JournalLines({ lines }: { lines: Collection<Line> }) {
 *       return <CollectionList collection={lines} columns={["account", "debit", "credit"]} embedded />;
 *     }
 *
 * Its tree may be written part by part:
 *
 *     <CollectionList collection={collection}>
 *       <CollectionList.Bar />                                     ← crumbs, title, search, pager
 *       <WhatIsOwed />                                             ← the application's own, over the rows
 *       <CollectionList.Table />
 *       <CollectionList.Board />
 *       <InvoicesMap />                                            ← and under them
 *     </CollectionList>
 *
 * The same rules as `RecordScreen` (docs/PATTERNS.md): with no children it draws the default;
 * with children only what is written — the faces offered are the faces written; a part written
 * empty draws its default content. A block of the application is drawn where it is written — before
 * the first face, over the rows; after it, under them — and reads the list with
 * `useScreenCollection`.
 *
 * Built for sets of any size: in `pages` mode (the default) the screen holds ONE page and walks
 * the cursor of whoever has the rows, so a million cost what fifty do; in `more` mode it stops
 * growing at its ceiling and asks to narrow the search. Nothing is filtered, ordered or counted on
 * the page: every gesture is a question to the collection. Grouping obeys the same rule: whoever has
 * the rows counts the groups, and a group's are read when it is opened (`useGroups`).
 *
 * It knows no entity and no workspace: where a row opens is told (`onOpen`, `nameCell`), and so is
 * who stores one (`record`). The list that knows both by itself is `EntityList`: this one, told all
 * of that.
 */
export const CollectionList = Object.assign(CollectionListRoot, {
  RowActions,
  SelectionActions,
  Metrics,
  Metric,
  Stages,
  Bar,
  Crumbs,
  Identity,
  Search,
  Actions,
  Pager,
  Table,
  Rows,
  Sheet,
  Pivot,
  Board,
  Tiles,
  Faces,
  Notices,
  ...FIELD_PARTS,
});
