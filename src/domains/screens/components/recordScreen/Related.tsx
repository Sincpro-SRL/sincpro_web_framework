"use client";

import type { CollectionDefinition } from "@sincpro/client-framework";
import type { CollectionCommands } from "@sincpro/client-framework/collections";
import { type Definition, isDefinedBy } from "@sincpro/client-framework/contracts";
import type { ListedEntity } from "@sincpro/client-framework/entities";
import { nameHeldBy, recordKeyOf } from "@sincpro/client-framework/fields";
import { type Collection, useCollection } from "@sincpro/client-framework/react";
import {
  type AnyRecord,
  type Criteria,
  type Expression,
  type Filter,
  nameOf,
  readFilter,
} from "@sincpro/criteria";
import { CollectionList } from "@sincpro/web-framework/domains/collections/entrypoints";
import { frameworkCopy, Refused } from "@sincpro/web-framework/domains/common/entrypoints";
import { presentationOf } from "@sincpro/web-framework/domains/entities/entrypoints";
import type { RecordLook, RowLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import { useRecordOpening } from "@sincpro/web-framework/domains/relations/entrypoints";
import {
  aggregateParts,
  useBlockActions,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/blocks";
import { useScreenState } from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Button, FormSection, Skeleton } from "@sincpro/web-ui";
import { createContext, type ReactNode, useContext, useMemo, useRef } from "react";

/** The records of the card around it: their reading, and how one is opened where it can be. */
export type RelatedRecords<T extends object, Commands = CollectionCommands> = {
  collection: Collection<T, Commands>;
  open: ((record: T) => void) | undefined;
};

const RelatedContext = createContext<RelatedRecords<AnyRecord> | null>(null);

/**
 * The records a `RecordScreen.Related` read, for a component of the application's written in it.
 * Which ones they are is the card's; whose they are is asked, and those of another card are an error.
 */
export function useRelatedRecords<T extends object, Commands = CollectionCommands>(
  of: ListedEntity<T, Commands> | CollectionDefinition<T, Commands>,
): RelatedRecords<T, Commands>;
export function useRelatedRecords<T extends object>(of?: Definition<T>): RelatedRecords<T>;
export function useRelatedRecords<T extends object>(of?: Definition<T>): RelatedRecords<T> {
  const related = useContext(RelatedContext);
  if (related === null)
    throw new Error("useRelatedRecords is read inside a RecordScreen.Related.");
  const { definition } = related.collection;
  if (of !== undefined && !isDefinedBy(definition, of))
    throw new Error(
      `useRelatedRecords("${of.key}") is read inside the RecordScreen.Related of them: the one ` +
        `around is of "${definition.key}".`,
    );
  return related as RelatedRecords<T>;
}

/**
 * The records related to this one, summed up in a card: how many there are, the latest, and what is
 * done about them.
 *
 *     <RecordScreen.Related entity={dues} title="Dues"
 *       where={(member) => ["member_id", "=", member.id]}>
 *       <RecordScreen.Actions><RegisterPayment /></RecordScreen.Actions>
 *     </RecordScreen.Related>
 *
 * It is `Summary`'s sibling for many, between a smart button (a name and a count) and the whole list
 * in the form: a record is not the place to search four hundred payments, and a count does not say
 * that the last one was rejected. A press on a row opens it; «See all» opens their list, already cut
 * to this record. Its actions are the screen's record's, in the card they are about.
 *
 * Drawn another way — a chart of what was paid, a table —, the same card holds what is written in it:
 *
 *     function DuesByMonth() {
 *       const { collection, open } = useRelatedRecords(dues);
 *       return <Bars rows={collection.rows} onPress={open} />;
 *     }
 *     <RecordScreen.Related entity={dues} where={…} latest={12}><DuesByMonth /></RecordScreen.Related>
 */
export function Related<T extends object>(props: RecordRelatedProps<T>) {
  const { reading } = useScreenState("Related");
  // A record that does not exist yet has none, and no key to ask by.
  return reading.isNew ? null : <RelatedCard {...props} />;
}

/** What a `<RecordScreen.Related>` takes: which records, and how each one reads here. */
export type RecordRelatedProps<T extends object> = {
  /** Whose records they are. */
  entity: ListedEntity<T>;
  /** Which ones: read off the screen's record. */
  where: Filter | ((record: never) => Filter);
  /** What they are to this record. Without it, their model's name. */
  title?: string | undefined;
  /** How many are shown, the first ones of their own order. */
  latest?: number | undefined;
  /** How each one reads HERE, over its own row: under a member, a due need not say whose. */
  row?: ((record: T) => RowLook) | undefined;
  /** What it says when there are none. */
  empty?: string | undefined;
  /** `RecordScreen.Actions`: the buttons of the card. Anything else is drawn in place of the rows:
   *  a component of the application's, which reads them by `useRelatedRecords(dues)`. */
  children?: ReactNode;
};

function RelatedCard<T extends object>({
  entity,
  where,
  title,
  latest = 3,
  row,
  empty,
  children,
}: RecordRelatedProps<T>) {
  const { reading } = useScreenState("Related");
  const selection = readFilter(
    typeof where === "function" ? where(reading.record as never) : where,
  );
  const asked = JSON.stringify(selection);
  const criteria = useMemo(
    (): Criteria<T> => ({ selection: JSON.parse(asked) as Expression<T>, count: "exact" }),
    [asked],
  );
  // The latest `row`, read when a row is drawn: a function written inline must not make another
  // look on every render, which would draw the rows again.
  const latestRow = useRef(row);
  latestRow.current = row;
  const look = useMemo((): RecordLook<T> => {
    const own = presentationOf<T>(entity);
    return {
      ...own,
      row: (record: T) => ({ ...own.row?.(record), ...latestRow.current?.(record) }),
    };
  }, [entity]);
  const collection = useCollection<T>(entity.collection, { criteria, pageSize: latest });
  const opening = useRecordOpening();
  const own = useBlockActions(reading);
  const named = title ?? nameOf(collection.meta, collection.locale);
  // Whose they are, for the list opened from here.
  const ownName = nameHeldBy(reading.meta, reading.record, reading.locale) ?? undefined;
  const total = collection.count?.value;
  const place = opening?.targets[0] ?? "page";
  const opens = opening !== null && opening.holds?.(entity.ref("")) !== false;
  const open = opens
    ? (record: T) =>
        opening.open(entity.ref(recordKeyOf(collection.meta ?? entity, record)), place)
    : undefined;
  const all = entity.listRef(selection, ownName);
  const { actions, beside, blocks } = aggregateParts(children);
  return (
    <FormSection
      title={named}
      columns={1}
      status={total === undefined ? undefined : { label: String(total) }}
      actions={
        <>
          {own.buttons}
          {opening !== null && opening.holds?.(all) !== false && total !== 0 ? (
            <Button size="sm" role="ghost" onClick={() => opening.open(all, place)}>
              {frameworkCopy().record.seeAll}
            </Button>
          ) : null}
        </>
      }
    >
      {own.scope.host([actions, beside])}
      {own.scope.window}
      {total === 0 ? (
        <p className="text-meta text-muted">{empty ?? frameworkCopy().record.noneRelated}</p>
      ) : (
        <RelatedContext.Provider value={{ collection, open } as RelatedRecords<AnyRecord>}>
          {blocks.length === 0 ? (
            <CollectionList
              collection={collection}
              look={look}
              embedded
              search={false}
              onOpen={open}
            >
              <CollectionList.Rows />
            </CollectionList>
          ) : collection.status === "failed" ? (
            <Refused error={collection.error} onRetry={collection.reload} />
          ) : total === undefined ? (
            <Skeleton rows={latest} label={frameworkCopy().record.loading} />
          ) : (
            blocks
          )}
        </RelatedContext.Provider>
      )}
    </FormSection>
  );
}
