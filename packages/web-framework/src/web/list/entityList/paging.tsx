"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { fieldLabelOf } from "@sincpro/web-framework/core/present";
import type { Groups } from "@sincpro/web-framework/react/useGroups";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { Button, type DataColumn, Pagination, Tag } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * The way through the set, and whether its figures add up.
 *
 * In `pages` mode the pager walks the server's cursor; in `more` mode «Cargar más» grows the page
 * up to its ceiling; grouped, the server's count of groups and records. Inside a record or a
 * panel only while there is more than what is on screen: «1–5 / 5» repeats the rows.
 *
 * The foot adds up what the model says adds up — over the rows in hand, never a grouped set
 * (each group says its own). While the rows are not the whole set the list says the figures are
 * this page's; inside a record or a panel a page's sum reads as THE total, so an embedded list
 * adds up only when every row is in hand.
 */
export function useListPaging<T extends AnyRecord, Operations extends EntityOperations>({
  listing,
  groups,
  grouped,
  records,
  columns,
  embedded,
  present,
}: {
  listing: Listing<T, Operations>;
  groups: Groups<T>;
  grouped: boolean;
  records: number;
  columns: readonly DataColumn<T>[];
  embedded: boolean;
  present: string;
}): { totalled: boolean; paging: ReactNode } {
  const copy = frameworkCopy().list;
  const { page, count, meta, locale } = listing;
  const partial =
    listing.paging === "pages"
      ? page.hasPrev || page.hasNext
      : listing.hasMore || listing.capped;
  const totalled =
    !grouped &&
    !(embedded && partial) &&
    listing.rows.length > 0 &&
    columns.some((column) => column.aggregate !== undefined && !column.defaultHidden);

  const fits = embedded && !partial;
  const through = grouped ? (
    groups.status !== "ready" ? null : (
      <span className="text-meta text-muted">
        {copy.groups(groups.groupsCount ?? groups.buckets.length, records)}
      </span>
    )
  ) : fits ? null : listing.paging === "pages" ? (
    page.from === 0 ? null : (
      <Pagination
        from={page.from}
        to={page.to}
        total={count?.value ?? page.to}
        /* The range is touched to choose how many rows fit — in both styles. */
        pageSize={page.size}
        onPageSizeChange={listing.resize}
        onPrev={page.hasPrev ? listing.prev : undefined}
        onNext={page.hasNext ? listing.next : undefined}
      />
    )
  ) : (
    <>
      {count === null ? null : (
        <span className="text-meta text-muted">
          {copy.shown(listing.rows.length, count.value, count.exact)}
        </span>
      )}
      {listing.capped ? (
        <span className="text-meta text-muted">{copy.capped(listing.rows.length)}</span>
      ) : listing.hasMore ? (
        <Button
          size="sm"
          role="secondary"
          disabled={listing.status === "loadingMore"}
          onClick={listing.more}
        >
          {listing.status === "loadingMore" ? copy.loading : copy.loadMore}
        </Button>
      ) : null}
    </>
  );

  // The conditions the server could not apply, said where the set is counted.
  const dropped = listing.dropped.map((one) => fieldLabelOf(meta, one.field, locale));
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
