"use client";

import { fieldLabelOf } from "@sincpro/client-framework/fields";
import type { Collection, Groups } from "@sincpro/client-framework/react";
import type { FoldedPivotReading } from "@sincpro/web-framework/domains/collections/services/useFoldedPivot";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { Button, type DataColumn, Pagination, Tag } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** What is counted of a pivot. */
type Crossed = Pick<FoldedPivotReading, "status" | "pivot" | "rowsCount">;

/** What a pivot says of itself where a list says its page: how many groups and records, or how many of its
 *  rows came when it was cut. */
function crossedCount({ status, pivot, rowsCount }: Crossed): ReactNode {
  if (status !== "ready" || pivot === null) return null;
  const copy = frameworkCopy().list;
  const came = new Set(pivot.rows.keys.map(([outermost]) => outermost)).size;
  return (
    <span className="text-meta text-muted">
      {rowsCount !== null && rowsCount > came
        ? copy.shown(came, rowsCount, true)
        : copy.groups(came, pivot.total?.count ?? 0)}
    </span>
  );
}

/**
 * The way through the set, and whether its figures add up.
 *
 * In `pages` mode the pager walks the cursor of whoever has the rows; in `more` mode «Cargar más»
 * grows the page up to its ceiling; grouped, or crossed, the count of groups and records: a pivot is of
 * the whole set, and has no pages. Inside a record or a panel only while there is more than what is on
 * screen: «1–5 / 5» repeats the rows.
 *
 * The foot adds up what the model says adds up — over the rows in hand, never a grouped set
 * (each group says its own). While the rows are not the whole set the list says the figures are
 * this page's; inside a record or a panel a page's sum reads as THE total, so an embedded list
 * adds up only when every row is in hand.
 */
export function useListPaging<T extends object>({
  collection,
  groups,
  crossing,
  grouped,
  records,
  columns,
  embedded,
  present,
}: {
  collection: Collection<T>;
  groups: Groups<T>;
  /** While its pivot is the face on screen. */
  crossing: Crossed | null;
  grouped: boolean;
  records: number;
  columns: readonly DataColumn<T>[];
  embedded: boolean;
  present: string;
}): { totalled: boolean; paging: ReactNode } {
  const copy = frameworkCopy().list;
  const { page, count, meta, locale } = collection;
  const partial =
    collection.paging === "pages"
      ? page.hasPrevious || page.hasNext
      : collection.hasMore || collection.capped;
  const totalled =
    !grouped &&
    !(embedded && partial) &&
    collection.rows.length > 0 &&
    columns.some((column) => column.aggregate !== undefined && !column.defaultHidden);

  const wayThrough = (): ReactNode => {
    if (crossing !== null) return crossedCount(crossing);
    if (grouped)
      return groups.status !== "ready" ? null : (
        <span className="text-meta text-muted">
          {copy.groups(groups.groupsCount ?? groups.buckets.length, records)}
        </span>
      );
    if (embedded && !partial) return null;
    if (collection.paging === "pages")
      return page.from === 0 ? null : (
        <Pagination
          from={page.from}
          to={page.to}
          total={count?.value ?? page.to}
          /* The range is touched to choose how many rows fit — in both styles. */
          pageSize={page.size}
          onPageSizeChange={collection.resize}
          onPrev={page.hasPrevious ? collection.previous : undefined}
          onNext={page.hasNext ? collection.next : undefined}
        />
      );
    return (
      <>
        {count === null ? null : (
          <span className="text-meta text-muted">
            {copy.shown(collection.rows.length, count.value, count.exact)}
          </span>
        )}
        {collection.capped ? (
          <span className="text-meta text-muted">{copy.capped(collection.rows.length)}</span>
        ) : collection.hasMore ? (
          <Button
            size="sm"
            role="secondary"
            disabled={collection.status === "loadingMore"}
            onClick={collection.more}
          >
            {collection.status === "loadingMore" ? copy.loading : copy.loadMore}
          </Button>
        ) : null}
      </>
    );
  };
  const through = wayThrough();

  // The conditions nobody could apply, said where the set is counted.
  const dropped = collection.dropped.map((one) => fieldLabelOf(meta, one.field, locale));
  const pageTotals = totalled && partial && present === "table";
  // Its parts side by side and apart: the slot does not space them, and «Totales de esta
  // página» read glued to «1–50 / 112».
  const paging =
    !pageTotals && dropped.length === 0 && through === null ? null : (
      <span className="flex items-center gap-3">
        {pageTotals ? <span className="text-meta text-muted">{copy.pageTotals}</span> : null}
        {dropped.length === 0 ? null : (
          <Tag tone="warn" title={copy.dropped(dropped)}>
            {copy.dropped(dropped)}
          </Tag>
        )}
        {through}
      </span>
    );
  return { totalled, paging };
}
