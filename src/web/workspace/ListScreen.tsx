"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { EntityList } from "@sincpro/web-framework/web/list/EntityList";
import type { EntityListProps } from "@sincpro/web-framework/web/list/entityList/props";
import { useViewApi } from "@sincpro/web-framework/web/workspace/view";
import type { ReactNode } from "react";

export type ListScreenProps<
  T extends AnyRecord,
  O extends EntityOperations = EntityOperations,
> = EntityListProps<T, O> & {
  /** The list's tree, as `EntityList`'s. Without it, the default. */
  children?: ReactNode;
};

/**
 * The list that IS the view — what `RecordScreen` is to a record. It reads its workspace from
 * the view it is drawn in (`useView()`), so a list screen writes only what is its own:
 *
 *     export function Invoices() {
 *       return <ListScreen listing={useListing(invoiceList)} empty="Todavía no hay facturas." />;
 *     }
 *
 * Everything else is `EntityList`'s: the same props, the same parts (`ListScreen.RowActions`,
 * `ListScreen.Table`…), the same tree rules.
 *
 * Context: `EntityList` does not fall back on its own. Given the workspace, a list is the view's
 * list — it publishes what is ticked and answers a pick —, and a list drawn inside a record
 * (its lines, its payments) must not become that silently. Saying which one is the screen is
 * the application's: `ListScreen` for the view, `EntityList` for a list inside something.
 */
function ListScreenRoot<T extends AnyRecord, O extends EntityOperations = EntityOperations>(
  props: ListScreenProps<T, O>,
) {
  const api = useViewApi("ListScreen", props.api);
  return <EntityList<T, O> {...props} api={api} />;
}

/** The view's list, by parts — `EntityList`'s parts, under the screen's name. */
export const ListScreen = Object.assign(ListScreenRoot, {
  RowActions: EntityList.RowActions,
  SelectionActions: EntityList.SelectionActions,
  Metrics: EntityList.Metrics,
  Metric: EntityList.Metric,
  Stages: EntityList.Stages,
  Column: EntityList.Column,
  Bar: EntityList.Bar,
  Crumbs: EntityList.Crumbs,
  Identity: EntityList.Identity,
  Search: EntityList.Search,
  Actions: EntityList.Actions,
  Pager: EntityList.Pager,
  Table: EntityList.Table,
  Rows: EntityList.Rows,
  Sheet: EntityList.Sheet,
  Pivot: EntityList.Pivot,
  Board: EntityList.Board,
  Tiles: EntityList.Tiles,
  Queue: EntityList.Queue,
  Compare: EntityList.Compare,
  Review: EntityList.Review,
  Calendar: EntityList.Calendar,
  Gantt: EntityList.Gantt,
  Timeline: EntityList.Timeline,
  Map: EntityList.Map,
  Plan: EntityList.Plan,
  Faces: EntityList.Faces,
  Notices: EntityList.Notices,
});
