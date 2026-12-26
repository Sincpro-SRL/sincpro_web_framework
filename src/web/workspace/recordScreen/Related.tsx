"use client";

import type { Entity } from "@sincpro/client-framework";
import { type AnyRecord, type Criteria, type Expression, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { type Listing, useListing } from "@sincpro/web-framework/react/useListing";
import { type ReadyRecord } from "@sincpro/web-framework/react/useRecord";
import { EntityList } from "@sincpro/web-framework/web/list/EntityList";
import {
  presentationOf,
  presented,
  type RowLook,
} from "@sincpro/web-framework/web/list/presentation";
import { useRecordOpening } from "@sincpro/web-framework/web/record/opening";
import { Refused } from "@sincpro/web-framework/web/Refused";
import {
  aggregateParts,
  useBlockActions,
} from "@sincpro/web-framework/web/workspace/recordScreen/blocks";
import { useScreenState } from "@sincpro/web-framework/web/workspace/recordScreen/state";
import { Button, FormSection, Skeleton } from "@sincpro/web-ui";
import { createContext, type ReactNode, useContext, useMemo, useRef } from "react";

/** The records of the card around it: their reading, and how one is opened where it can be. */
export type RelatedRecords<T extends AnyRecord> = {
  listing: Listing<T>;
  open: ((record: T) => void) | undefined;
};

const RelatedContext = createContext<RelatedRecords<AnyRecord> | null>(null);

/**
 * The records a `RecordScreen.Related` read, for a component of the application's written in it.
 * The entity is only its type: which ones they are is the card's.
 */
export function useRelatedRecords<T extends AnyRecord>(
  _entity?: Entity<T>,
): RelatedRecords<T> {
  const related = useContext(RelatedContext);
  if (related === null)
    throw new Error("useRelatedRecords is read inside a RecordScreen.Related.");
  return related as unknown as RelatedRecords<T>;
}

/**
 * The records related to this one, summed up in a card: how many there are, the latest, and what is
 * done about them.
 *
 *     <RecordScreen.Related entity={dues} title="Dues"
 *       where={(member) => ({ field: "member_id", operator: "=", value: member.id })}>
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
 *       const { listing, open } = useRelatedRecords(dues);
 *       return <Bars rows={listing.rows} onPress={open} />;
 *     }
 *     <RecordScreen.Related entity={dues} where={…} latest={12}><DuesByMonth /></RecordScreen.Related>
 */
export function Related<T extends AnyRecord>(props: RelatedProps<T>) {
  const { reading } = useScreenState("Related");
  // A record that does not exist yet has none, and no key to ask by.
  return reading.isNew ? null : <RelatedCard {...props} />;
}

type RelatedProps<T extends AnyRecord> = {
  entity: Entity<T>;
  /** Which ones: read off the screen's record. */
  where: Expression | ((record: never) => Expression);
  /** What they are to this record. Without it, their model's name. */
  title?: string | undefined;
  /** How many are shown, the first ones of their own order. */
  latest?: number | undefined;
  /** How each one reads HERE, over its entity's row: under a member, a due need not say whose. */
  row?: ((record: T) => RowLook) | undefined;
  /** What it says when there are none. */
  empty?: string | undefined;
  /** `RecordScreen.Actions`: the buttons of the card. Anything else is drawn in place of the rows:
   *  a component of the application's, which reads them by `useRelatedRecords(dues)`. */
  children?: ReactNode;
};

function RelatedCard<T extends AnyRecord>({
  entity,
  where,
  title,
  latest = 3,
  row,
  empty,
  children,
}: RelatedProps<T>) {
  const { reading } = useScreenState("Related");
  const selection = typeof where === "function" ? where(reading.record as never) : where;
  const asked = JSON.stringify(selection);
  const criteria = useMemo(
    () => ({ selection: JSON.parse(asked), count: "exact" }) as Criteria<T>,
    [asked],
  );
  // The latest `row`, read when a row is drawn: a function written inline must not make another
  // entity on every render, which would read the list again.
  const latestRow = useRef(row);
  latestRow.current = row;
  const drawn = useMemo(() => {
    const look = presentationOf(entity);
    return presented(entity, {
      ...look,
      row: (record: T) => ({ ...look.row?.(record), ...latestRow.current?.(record) }),
    });
  }, [entity]);
  const listing = useListing<T>(drawn, { criteria, pageSize: latest });
  const opening = useRecordOpening();
  const own = useBlockActions(reading);
  const named = title ?? nameOf(listing.meta, listing.locale);
  const total = listing.count?.value;
  const place = opening?.targets[0] ?? "page";
  const opens = opening !== null && opening.holds?.(entity.ref("")) !== false;
  const open = opens
    ? (record: T) =>
        opening.open(
          entity.ref(String(record[listing.meta?.get_id || listing.meta?.identity || "id"])),
          place,
        )
    : undefined;
  const { actions, beside, blocks } = aggregateParts(children);
  return (
    <FormSection
      title={named}
      columns={1}
      status={total === undefined ? undefined : { label: String(total) }}
      actions={
        <>
          {own.buttons}
          {opens && total !== 0 ? (
            <Button
              size="sm"
              role="ghost"
              onClick={() =>
                opening.open(entity.listRef(selection as never, nameOfRecord(reading)), place)
              }
            >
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
        <RelatedContext.Provider
          value={{ listing, open } as unknown as RelatedRecords<AnyRecord>}
        >
          {blocks.length === 0 ? (
            <EntityList listing={listing} embedded search={false} onOpen={open}>
              <EntityList.Rows />
            </EntityList>
          ) : listing.status === "failed" ? (
            <Refused error={listing.error} onRetry={listing.reload} />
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

/** The record's own name, for the list opened from it. */
function nameOfRecord({ meta, record }: ReadyRecord<AnyRecord>): string | undefined {
  const named = meta?.display ? record[meta.display] : undefined;
  return typeof named === "string" && named !== "" ? named : undefined;
}
