"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import { ReadingsBoundary, useTree } from "@sincpro/client-framework/react";
import type { AnyRecord } from "@sincpro/criteria";
import { PublishedActions } from "@sincpro/web-framework/domains/actions/entrypoints";
import { resolveParts } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import {
  Actions,
  Bar,
  Crumbs,
  Identity,
  Pager,
  Search,
} from "@sincpro/web-framework/domains/lists/components/entityList/bar";
import { purposeOf } from "@sincpro/web-framework/domains/lists/components/entityList/choosing";
import {
  Column,
  Metrics,
  RowActions,
  SelectionActions,
} from "@sincpro/web-framework/domains/lists/components/entityList/contributions";
import {
  Board,
  Calendar,
  Compare,
  Faces,
  Gantt,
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
} from "@sincpro/web-framework/domains/lists/components/entityList/faces";
import {
  Metric,
  Stages,
} from "@sincpro/web-framework/domains/lists/components/entityList/figures";
import { Notices } from "@sincpro/web-framework/domains/lists/components/entityList/notices";
import type { EntityListProps } from "@sincpro/web-framework/domains/lists/components/entityList/props";
import { useListScopes } from "@sincpro/web-framework/domains/lists/components/entityList/scopes";
import { ListContext } from "@sincpro/web-framework/domains/lists/components/entityList/state";
import {
  type EntityListState,
  useEntityList,
} from "@sincpro/web-framework/domains/lists/components/entityList/useEntityList";
import {
  askedByFaces,
  readEntityList,
} from "@sincpro/web-framework/domains/lists/components/entityList/written";
import { List } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * The root reads what is written (`readEntityList`), asks `useEntityList` for the rest and hands
 * web-ui's `List` the tree its parts resolve to: it decides nothing by itself.
 */
function EntityListRoot<
  T extends AnyRecord,
  Operations extends EntityOperations = EntityOperations,
>({
  children,
  ...props
}: EntityListProps<T, Operations> & {
  /** The list's tree. Without it, the default: the bar, the faces of `views`, the notices. */
  children?: ReactNode;
}) {
  const { listing } = props;
  const written = readEntityList<T>(children);
  const branches = useTree(listing);
  const { screen, rows, selection } = useListScopes(listing, branches);
  const state = useEntityList(askedByFaces(props, children), written.views, {
    branches,
    rows,
    selection,
    screen: { any: screen.any, offered: () => screen.offered(undefined) },
    cells: written.cells,
  }) as EntityListState;
  // Opened to answer whoever asked, or in the trash, nobody works on its rows.
  const offersPublished =
    props.publishedActions !== false &&
    !purposeOf(props.api).choosing &&
    listing.definition?.trash !== true;
  return (
    <ReadingsBoundary readings={state.readings}>
      <ListContext.Provider value={state}>
        <List<AnyRecord> {...state.root}>
          {resolveParts(written.treeOf(state.views), state)}
        </List>
        {/* What the tree wrote as actions — drawn by the list with its own, from here. */}
        {screen.host(written.actions.screen)}
        {rows.host(
          <>
            {written.actions.rows}
            {offersPublished ? <PublishedActions entity={listing.entity} onRows /> : null}
          </>,
        )}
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
 * A whole collection from a `Listing`: the bar, the search, the set in the faces it offers, and
 * the way through it — written as a tree of the framework's parts.
 *
 *     <EntityList listing={invoices} api={api} />                  ← the whole default
 *
 *     <EntityList listing={invoices} api={api}>
 *       <EntityList.Bar />                                         ← crumbs, title, search, pager
 *       <EntityList.Table />
 *       <EntityList.Board />
 *       <InvoicesMap />                                            ← the application's own block
 *     </EntityList>
 *
 * The same rules as `RecordScreen` (docs/PATTERNS.md): with no children it draws the default;
 * with children only what is written — the faces offered are the faces written; a part written
 * empty draws its default content. A block of the application reads the list with
 * `useScreenListing`.
 *
 * Built for sets of any size: in `pages` mode (the default) the screen holds ONE page and walks
 * the server's cursor, so a million rows cost what fifty do; in `more` mode it stops growing at
 * its ceiling and asks to narrow the search. Nothing is filtered, ordered or counted on the
 * page: every gesture is a question to the server. Grouping obeys the same rule: the SERVER
 * counts the groups, and a group's rows are read when it is opened (`useGroups`).
 *
 * Where a record opens is the composer's question: with `api`, a row opens the page and the
 * identity column is the composer's `RecordLink` (peek, side panel, window); without it, the
 * screen passes `onOpen`. What the list knows before it draws is `useEntityList`'s.
 */
export const EntityList = Object.assign(EntityListRoot, {
  RowActions,
  SelectionActions,
  Metrics,
  Metric,
  Stages,
  Column,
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
  Queue,
  Compare,
  Review,
  Calendar,
  Gantt,
  Timeline,
  Map: MapFace,
  Plan,
  Faces,
  Notices,
});
