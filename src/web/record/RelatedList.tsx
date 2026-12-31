"use client";

import type { Entity } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { canCreate } from "@sincpro/web-framework/core/edit";
import type { FieldName } from "@sincpro/web-framework/core/fieldPlace";
import { fieldStateOf } from "@sincpro/web-framework/core/fieldState";
import { keyFieldOf, recordKeyOf } from "@sincpro/web-framework/core/identity";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { defaultFields, STAMPS } from "@sincpro/web-framework/core/present";
import { backReference, isKeyValue } from "@sincpro/web-framework/core/relation";
import { useGlobalContext } from "@sincpro/web-framework/react/globalContext";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import { useRelated } from "@sincpro/web-framework/react/useRelated";
import { useRecordOpening } from "@sincpro/web-framework/web/entity/opening";
import { presentationOf } from "@sincpro/web-framework/web/entity/presentation";
import { EntityList } from "@sincpro/web-framework/web/list/EntityList";
import type { EntityListProps } from "@sincpro/web-framework/web/list/entityList/props";
import { Button } from "@sincpro/web-ui";
import { memo, useMemo, useState } from "react";

/** As many related records as are read at a glance — a picker opens with as many. */
const SHORT = 10;

/** What the screen says of the list: anything `EntityList` takes but the listing, which is the
 *  record's, and that it is inside something, which it always is. */
type RelatedLook<T extends AnyRecord> = Omit<EntityListProps<T>, "listing" | "embedded">;

/**
 * What a `<RelatedList>` takes: the record, which of its relations, and how its rows are drawn.
 */
export type RelatedListProps<Parent extends AnyRecord, T extends AnyRecord> = {
  /** The record they hang from, as `useRecord` answers it. */
  record: RecordReading<Parent>;
  /** Which of its relations. */
  name: FieldName<Parent>;
  /** The entity on the other side. */
  entity: Entity<T>;
  /** How many are read at a time. */
  pageSize?: number;
} & RelatedLook<T>;

/** What the list reads of the record it hangs from: never the record whole, which is another
 *  object after each letter typed in it. */
type Holder = {
  /** The record as stored, and its model. */
  stored: AnyRecord | null;
  storedMeta: Meta | null;
  isNew: boolean;
  /** The relation's own hint — not whether THIS record can be written: adding stores another
   *  record (a customer only Commands move still gets new invoices). */
  isReadonly: boolean;
};

function DrawnRelatedList<T extends AnyRecord>({
  stored,
  storedMeta,
  isNew,
  isReadonly,
  name,
  entity,
  pageSize,
  ...list
}: Holder & {
  name: string;
  entity: Entity<T>;
  pageSize: number | undefined;
} & RelatedLook<T>) {
  const listing = useRelated(
    { record: stored, meta: storedMeta },
    name,
    entity,
    pageSize === undefined ? {} : { pageSize },
  );
  const opening = useRecordOpening();
  // Every row points back to THIS record: the column that says so is the same on all of them —
  // the same key `useRelated` scopes the list by, by identity or by a business key.
  const identity = keyFieldOf(storedMeta);
  const pointing = backReference(stored, storedMeta?.fields[name], identity);
  const back = pointing?.field;
  const own = list.columns;
  const look = presentationOf(entity).columns;
  const meta = listing.meta;
  const columns = useMemo(
    () =>
      own ??
      look?.filter((field) => field !== back) ??
      (meta === null
        ? undefined
        : defaultFields(meta).filter(
            (field) =>
              field !== back &&
              !STAMPS.has(field) &&
              // The identity is a column only when it is the record's name (a code, a number).
              (field !== meta.identity || meta.display === field || !meta.display),
          )),
    [own, look, meta, back],
  );
  // A relation of a few records is read whole; the bar comes once there is more to find, and
  // stays: a search that narrowed it to one must not take away the bar that undoes it.
  const long =
    listing.count !== null &&
    (!listing.count.exact || listing.count.value > Math.min(SHORT, listing.page.size));
  const searching = listing.text !== "" || listing.selection !== undefined;
  const [isBarred, setBarred] = useState(false);
  if (!isBarred && (long || searching)) setBarred(true);
  const create = opening?.create;
  // A press opens where the view says first; «Abrir en…» offers every other place.
  // Its key is read by the model known when it is pressed, not when the row was drawn.
  const { metas } = useGlobalContext();
  const refOf = (row: T) => {
    const known = knownModelOf(metas, entity) ?? meta;
    return entity.ref(recordKeyOf(known, row));
  };
  const ways: Partial<EntityListProps<T>> =
    opening === null || opening.holds?.(entity.ref("")) === false
      ? {}
      : {
          onOpen: (row) => opening.open(refOf(row), opening.targets[0] ?? "page"),
          onOpenIn: (row, to) => opening.open(refOf(row), to),
          openTargets: opening.targets,
          // Not on a page, a list inside the form starts as rows; the table stays a click away.
          ...(opening.narrow === true ? { views: ["rows", "table"] as const } : {}),
        };
  // The value the rows point back with.
  const here = pointing?.value;
  const adding =
    create === undefined ||
    !canCreate(entity, listing.meta) ||
    !back ||
    isNew ||
    !isKeyValue(here) ||
    isReadonly ? null : (
      <Button
        size="sm"
        role="secondary"
        onClick={() => create(entity, { [back]: here }, listing.reload)}
      >
        {frameworkCopy().record.add}
      </Button>
    );
  return (
    <EntityList
      listing={listing}
      embedded
      // The bar, not a box: a relation of records is searched like any list of records —
      // named filters, the criteria builder, grouping. A screen that wants a box passes one.
      search={isBarred ? "bar" : false}
      {...ways}
      {...list}
      // The screen's own names, the entity's look or its model's: every one is a field of it.
      {...(columns === undefined ? {} : { columns: columns as readonly FieldName<T>[] })}
      {...(adding === null && list.actions === undefined
        ? {}
        : {
            actions: (
              <>
                {list.actions}
                {adding}
              </>
            ),
          })}
    />
  );
}

const RelatedRecords = memo(DrawnRelatedList) as typeof DrawnRelatedList;

/**
 * A relation of a record as a list inside it — searched, ordered and paged by the server.
 *
 * Context: the same `EntityList` a screen uses, `embedded` so it reads as a field of the record
 * (a one-line bar that does not stick), over `useRelated`. Its search box fills the RELATED
 * entity's own search template: the lines of an order are searched by product, the invoices of
 * a customer by number. The column that points back to this record is left out — it is the
 * same on every row. Use `RecordLines` when the page the record brought is all there is.
 *
 * It reads as a part of the record, not as a screen: its columns are the related entity's own
 * (`presented(entity, { columns })`), else its fields without the framework's stamps (created,
 * updated, version) and without a key nobody reads (a UUID identity that is not its name); and a
 * relation of ten records or fewer has no search bar — three dues of a payment are read, not
 * searched. A screen that wants them passes `columns` / `search`.
 *
 * A press on a row opens its record where the view says (`RecordOpening`), here and not in
 * `RecordField`: a screen that wrote the list itself had rows that opened nothing.
 *
 * «Agregar» opens the form of a new related record already pointing back here, where the view
 * says (`RecordOpening.create`: a modal that answers, in a workspace), and the list is read
 * again once it exists. Never a row of the table: each one is an aggregate with its own create,
 * rules and preview. There is none while this record does not exist yet — there is nothing to
 * point back to — nor when the relation is read only or the entity cannot be created.
 */
export function RelatedList<Parent extends AnyRecord, T extends AnyRecord>({
  record,
  name,
  entity,
  pageSize,
  ...list
}: RelatedListProps<Parent, T>) {
  return (
    <RelatedRecords
      {...list}
      stored={record.record}
      storedMeta={record.meta}
      isNew={record.isNew}
      isReadonly={fieldStateOf(record.meta, name, record.edit.values).readonly}
      name={name}
      entity={entity}
      pageSize={pageSize}
    />
  );
}
