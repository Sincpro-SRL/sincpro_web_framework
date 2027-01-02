"use client";

import type { RecordReading } from "@sincpro/client-framework/react";
import { useGlobalContext, useRelated } from "@sincpro/client-framework/react";
import type { FieldName } from "@sincpro/client-framework/records";
import {
  backReference,
  canCreate,
  defaultFields,
  fieldStateOf,
  isKeyValue,
  keyFieldOf,
  knownModelOf,
  type RecordDefinition,
  recordKeyOf,
  STAMPS,
} from "@sincpro/client-framework/records";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { PublishedActions } from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  CollectionList,
  type CollectionListProps,
} from "@sincpro/web-framework/domains/collections/entrypoints";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { lookOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import {
  type ChosenFrom,
  type RelationTarget,
  useRecordOpening,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import { chosenFrom } from "@sincpro/web-framework/domains/relations/entrypoints/internal";
import { Button } from "@sincpro/web-ui";
import { memo, useMemo, useState } from "react";

/** As many related records as are read at a glance — a picker opens with as many. */
const SHORT = 10;

/** What the screen says of the list: anything `CollectionList` takes but the collection, which is
 *  the record's, and that it is inside something, which it always is. */
export type RelatedListLook<T extends object> = Omit<
  CollectionListProps<T>,
  "collection" | "embedded" | "record"
> & {
  /** Who answers for ONE of the related, what `CollectionList` calls its `record`: with it their
   *  cells may be changed and their commands offered. What a relation points at says its own. */
  relatedRecord?: RecordDefinition<T> | undefined;
};

/**
 * What a `<RelatedList>` takes: the record, which of its relations, and how its rows are drawn.
 */
export type RelatedListProps<Parent extends object, T extends object> = {
  /** The record they hang from, as `useRecord` answers it. */
  record: RecordReading<Parent>;
  /** Which of its relations. */
  name: FieldName<Parent>;
  /** Who lists the ones on the other side: a collection, rows, or what the relation points at. */
  from: ChosenFrom<T>;
  /** How many are read at a time. */
  pageSize?: number;
} & RelatedListLook<T>;

/** What the list reads of the record it hangs from: never the record whole, which is another
 *  object after each letter typed in it. */
type Holder = {
  /** The record as stored, and its model. */
  stored: object | null;
  storedMeta: Meta | null;
  isNew: boolean;
  /** The relation's own hint — not whether THIS record can be written: adding stores another
   *  record (a customer only Commands move still gets new invoices). */
  isReadonly: boolean;
};

function DrawnRelatedList<T extends object>({
  stored,
  storedMeta,
  isNew,
  isReadonly,
  name,
  from: given,
  pageSize,
  relatedRecord,
  ...list
}: Holder & {
  name: string;
  from: ChosenFrom<T>;
  pageSize: number | undefined;
} & RelatedListLook<T>) {
  const { from, target } = chosenFrom(given);
  const collection = useRelated(
    { record: stored as AnyRecord | null, meta: storedMeta },
    name,
    from,
    pageSize === undefined ? {} : { pageSize },
  );
  const { definition } = collection;
  const opening = useRecordOpening();
  // Every row points back to THIS record: the column that says so is the same on all of them —
  // the same key `useRelated` scopes the list by, by identity or by a business key.
  const identity = keyFieldOf(storedMeta);
  const pointing = backReference(stored, storedMeta?.fields[name], identity);
  const back = pointing?.field;
  const own = list.columns;
  const look = list.look ?? lookOf<T>(target ?? definition);
  const meta = collection.meta;
  const columns = useMemo(
    () =>
      own ??
      look.columns?.filter((field) => field !== back) ??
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
    collection.count !== null &&
    (!collection.count.exact ||
      collection.count.value > Math.min(SHORT, collection.page.size));
  const searching = collection.text !== "" || collection.selection !== undefined;
  const [isBarred, setBarred] = useState(false);
  if (!isBarred && (long || searching)) setBarred(true);
  const create = opening?.create;
  // A press opens where the view says first; «Abrir en…» offers every other place.
  // Its key is read by the model known when it is pressed, not when the row was drawn.
  const { metas } = useGlobalContext();
  const refOf = (row: T, of: RelationTarget<T>) =>
    of.ref(recordKeyOf(knownModelOf(metas, of) ?? meta ?? definition, row));
  const ways: Partial<CollectionListProps<T>> =
    opening === null || target === undefined || opening.holds?.(target.ref("")) === false
      ? {}
      : {
          onOpen: (row) => opening.open(refOf(row, target), opening.targets[0] ?? "page"),
          onOpenIn: (row, to) => opening.open(refOf(row, target), to),
          openTargets: opening.targets,
          // Not on a page, a list inside the form starts as rows; the table stays a click away.
          ...(opening.narrow === true ? { views: ["rows", "table"] as const } : {}),
        };
  // The value the rows point back with.
  const here = pointing?.value;
  const stores = relatedRecord ?? target?.record;
  const adding =
    create === undefined ||
    target === undefined ||
    stores === undefined ||
    !canCreate(stores, collection.meta) ||
    !back ||
    isNew ||
    !isKeyValue(here) ||
    isReadonly ? null : (
      <Button
        size="sm"
        role="secondary"
        onClick={() => create(target, { [back]: here }, collection.reload)}
      >
        {frameworkCopy().record.add}
      </Button>
    );
  return (
    <CollectionList
      collection={collection}
      record={stores}
      look={look}
      embedded
      // The bar, not a box: a relation of records is searched like any list of records —
      // named filters, the criteria builder, grouping. A screen that wants a box passes one.
      search={isBarred ? "bar" : false}
      {...ways}
      {...list}
      // The screen's own names, their look's or their structure's: every one is a field of them.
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
    >
      {/* What the modules publish on them, as on their own list. */}
      {target === undefined ? null : (
        <CollectionList.RowActions>
          <PublishedActions on={target} onRows />
        </CollectionList.RowActions>
      )}
    </CollectionList>
  );
}

const RelatedRecords = memo(DrawnRelatedList) as typeof DrawnRelatedList;

/**
 * A relation of a record as a list inside it — searched, ordered and paged by whoever has them.
 *
 *     <RelatedList record={customer} name="invoices" from={invoices} />
 *
 * Context: the same `CollectionList` a screen uses, `embedded` so it reads as a field of the record
 * (a one-line bar that does not stick), over `useRelated`. Its search box fills THEIR own search
 * template: the lines of an order are searched by product, the invoices of a customer by number. The column that points back to this record is left out — it is the
 * same on every row. Use `RecordLines` when the page the record brought is all there is.
 *
 * It reads as a part of the record, not as a screen: its columns are their look's
 * (`RecordLook.columns`), else their fields without the framework's stamps (created,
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
 * point back to — nor when the relation is read only or nobody stores a new one.
 */
export function RelatedList<Parent extends object, T extends object>({
  record,
  name,
  from,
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
      from={from}
      pageSize={pageSize}
    />
  );
}
