"use client";

import type { Collection, Groups } from "@sincpro/client-framework/react";
import { fieldLabelOf } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { Button, type DataColumn, Pagination, Tag } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * The way through the set, and whether its figures add up.
 *
 * In `pages` mode the pager walks the cursor of whoever has the rows; in `more` mode «Cargar más»
 * grows the page up to its ceiling; grouped, the count of groups and records. Inside a record or a
 * panel only while there is more than what is on screen: «1–5 / 5» repeats the rows.
 *
 * The foot adds up what the model says adds up — over the rows in hand, never a grouped set
 * (each group says its own). While the rows are not the whole set the list says the figures are
 * this page's; inside a record or a panel a page's sum reads as THE total, so an embedded list
 * adds up only when every row is in hand.
 */
export function useListPaging<T extends AnyRecord>({
  collection,
  groups,
  grouped,
  records,
  columns,
  embedded,
  present,
}: {
  collection: Collection<T>;
  groups: Groups<T>;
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
      ? page.hasPrev || page.hasNext
      : collection.hasMore || collection.capped;
  const totalled =
    !grouped &&
    !(embedded && partial) &&
    collection.rows.length > 0 &&
    columns.some((column) => column.aggregate !== undefined && !column.defaultHidden);

  const fits = embedded && !partial;
  const through = grouped ? (
    groups.status !== "ready" ? null : (
      <span className="text-meta text-muted">
        {copy.groups(groups.groupsCount ?? groups.buckets.length, records)}
      </span>
    )
  ) : fits ? null : collection.paging === "pages" ? (
    page.from === 0 ? null : (
      <Pagination
        from={page.from}
        to={page.to}
        total={count?.value ?? page.to}
        /* The range is touched to choose how many rows fit — in both styles. */
        pageSize={page.size}
        onPageSizeChange={collection.resize}
        onPrev={page.hasPrev ? collection.prev : undefined}
        onNext={page.hasNext ? collection.next : undefined}
      />
    )
  ) : (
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
