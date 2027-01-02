"use client";

import type { ListDefinition } from "@sincpro/client-framework";
import type { CollectionCommands } from "@sincpro/client-framework/collections";
import { isList } from "@sincpro/client-framework/entities";
import { type Collection, useCollection } from "@sincpro/client-framework/react";
import type { RecordCommands } from "@sincpro/client-framework/records";
import { PublishedActions } from "@sincpro/web-framework/domains/actions/entrypoints";
import { CollectionList } from "@sincpro/web-framework/domains/collections/entrypoints";
import { writtenFacesOf } from "@sincpro/web-framework/domains/collections/entrypoints/internal";
import {
  type EntityListProps,
  purposeOf,
  useEntityList,
} from "@sincpro/web-framework/domains/entities/components/entityList/useEntityList";
import { entityOf, targetOf } from "@sincpro/web-framework/domains/entities/domain/target";
import type { ReactNode } from "react";

type Tree = {
  /** The list's tree. Without it, the default: the bar, the faces of `views`, the notices. */
  children?: ReactNode;
};

/** Holds its own rows, unless the screen does: a hook is not asked for what is already there. */
function EntityListRoot<
  T extends object,
  Commands = RecordCommands,
  Many = CollectionCommands,
>(props: EntityListProps<T, Commands, Many> & Tree) {
  // Which commands its collection has is for who writes the list: here they are any.
  const {
    collection,
    criteria,
    order,
    pageSize,
    params,
    paging,
    maxRows,
    page,
    tree,
    ...list
  } = props as EntityListProps<T, Commands> & Tree;
  const asked = { criteria, order, pageSize, params, paging, maxRows, page, tree };
  return collection === undefined ? (
    <OpenedList<T, Commands> {...list} asked={asked} />
  ) : (
    <ShownList<T, Commands> {...list} collection={collection} />
  );
}

type Shown<T extends object, Commands> = Omit<
  Parameters<typeof useEntityList<T, Commands>>[0],
  "collection"
> &
  Tree;

function OpenedList<T extends object, Commands>({
  asked,
  ...list
}: Shown<T, Commands> & { asked: Parameters<typeof useCollection<T>>[1] }) {
  const collection = useCollection(targetOf<T>(list.entity).collection, asked);
  return <ShownList<T, Commands> {...list} collection={collection} />;
}

function ShownList<T extends object, Commands>({
  children,
  ...given
}: Shown<T, Commands> & { collection: Collection<T> }) {
  const { entity, api, views, publishedActions = true } = given;
  const named = isList<T>(entity) ? (entity as ListDefinition<T>) : undefined;
  const list = useEntityList<T, Commands>(given);
  // Opened to answer whoever asked, or in the trash, nobody works on its rows.
  const isWorkedOn = publishedActions && !purposeOf(api).choosing && named?.trash !== true;
  return (
    <CollectionList<T, Commands>
      {...list}
      // The faces its tree writes are the ones it offers; else the named list's.
      views={views ?? (writtenFacesOf(children) === undefined ? named?.views : undefined)}
    >
      {children}
      {isWorkedOn ? (
        <CollectionList.RowActions>
          <PublishedActions on={entityOf<T>(entity)} onRows />
        </CollectionList.RowActions>
      ) : null}
    </CollectionList>
  );
}

/**
 * The list of an entity: what is known by its name, drawn with nothing written.
 *
 *     <EntityList entity={dueEntity} api={api} />                    ← the whole default
 *     <EntityList entity={unpaid} api={api} />                       ← a named list of it
 *
 *     // the screen holds its rows: another piece of it reads them too
 *     const dues = useCollection(dueEntity.collection, { order: "-amount" });
 *     <EntityList entity={dueEntity} collection={dues} api={api} />
 *
 * It is a `CollectionList` told what an entity knows of itself (`useEntityList`): who answers for one
 * of its rows, how one looks, where each opens in the workspace, and what the modules of the
 * application offer on them. So it takes everything that one takes, it has the same parts
 * (`EntityList.Table`, `EntityList.RowActions`…), and whatever it says by itself may be said by the
 * screen.
 *
 * Context: where a record opens is the composer's question: with `api`, a row opens the page and the
 * identity column is the composer's `RecordLink` (peek, side panel, window); without it, the
 * screen passes `onOpen`. Data with no name — rows, a file, what a use case answers — are
 * `CollectionList`'s: a list needs no entity.
 */
export const EntityList = Object.assign(EntityListRoot, {
  RowActions: CollectionList.RowActions,
  SelectionActions: CollectionList.SelectionActions,
  Metrics: CollectionList.Metrics,
  Metric: CollectionList.Metric,
  Stages: CollectionList.Stages,
  Column: CollectionList.Column,
  Bar: CollectionList.Bar,
  Crumbs: CollectionList.Crumbs,
  Identity: CollectionList.Identity,
  Search: CollectionList.Search,
  Actions: CollectionList.Actions,
  Pager: CollectionList.Pager,
  Table: CollectionList.Table,
  Rows: CollectionList.Rows,
  Sheet: CollectionList.Sheet,
  Pivot: CollectionList.Pivot,
  Board: CollectionList.Board,
  Tiles: CollectionList.Tiles,
  Queue: CollectionList.Queue,
  Compare: CollectionList.Compare,
  Review: CollectionList.Review,
  Calendar: CollectionList.Calendar,
  Gantt: CollectionList.Gantt,
  Timeline: CollectionList.Timeline,
  Map: CollectionList.Map,
  Plan: CollectionList.Plan,
  Faces: CollectionList.Faces,
  Notices: CollectionList.Notices,
});
