"use client";

import type { ResourceRef } from "@sincpro/client-framework";
import type { OpenedEntity } from "@sincpro/client-framework/entities";
import { type RecordReading, useRecord } from "@sincpro/client-framework/react";
import { type ReadyRecord, useSummaryOf } from "@sincpro/client-framework/screens";
import { nameOf } from "@sincpro/criteria";
import { frameworkCopy, Refused } from "@sincpro/web-framework/domains/common/entrypoints";
import { factsOf } from "@sincpro/web-framework/domains/records/entrypoints";
import { useRecordOpening } from "@sincpro/web-framework/domains/relations/entrypoints";
import {
  aggregateParts,
  type BlockRecord,
  stateWithin,
  useBlockActions,
  useBlockRecord,
  useStatus,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/blocks";
import {
  RecordScreenContext,
  useBlocksState,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Button, FormSection, RecordCard, Skeleton, Tag } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * Another record, summed up in a card: what it is, its state, two to four facts, and a press
 * opens it.
 *
 *     <RecordScreen.Summary entity={accounts} id={(member) => member.id} title="Account"
 *       facts={["username", "last_access"]} />
 *
 * It is `Aggregate`'s light sibling, between a smart button (a name and a count) and the whole
 * record: for a screen that holds five or six, where each answers one question and is worked on
 * somewhere else. A card, with its state's colour on the edge, so that it reads as a record of
 * its own and never as more fields of this one. It is not edited here. What is done to it from
 * here — «Reset the password» — goes written in it, as buttons of the card:
 *
 *     <RecordScreen.Summary entity={accounts} id={…}>
 *       <RecordScreen.Actions><ResetPassword /></RecordScreen.Actions>
 *     </RecordScreen.Summary>
 *
 * When facts do not say it — a chart, a map, a photograph —, what is written in it is its body.
 */
export function Summary<T extends object>(props: RecordSummaryProps<T>): ReactNode {
  const which = useBlockRecord("Summary", props);
  const { absent = null, id: _id, name: _name, ...card } = props;
  // One that is not stored yet has nothing to sum up.
  if (which.held !== undefined)
    return which.held.status === "absent" || which.held.isNew ? (
      absent
    ) : (
      <SummaryCard {...card} reading={which.held} />
    );
  if (which.id === null || which.id === undefined || which.id === "") return absent;
  return <ReadSummary key={which.id} {...card} id={which.id} />;
}

/** What a `<RecordScreen.Summary>` takes: which record it is, and what is said of it. */
export type RecordSummaryProps<T extends object> = Omit<BlockRecord<T>, "entity"> &
  CardProps<T> & {
    /** What is drawn when there is none; without it, nothing. */
    absent?: ReactNode;
  };

type CardProps<T extends object> = {
  /** Whose record it is, and where it opens. */
  entity: OpenedEntity<T>;
  /** What it is to this record: «Account», «Last payment». Without it, its model's name. */
  title?: string | undefined;
  /** The fields that answer the usual question about it. More than four is the record. */
  facts?: readonly (keyof T & string)[] | undefined;
  /** What a press opens, when it is not the record itself: a variant has no page, its product
   *  does. `null`: nothing opens. */
  opens?: ((record: T) => ResourceRef | null) | undefined;
  /** `RecordScreen.Actions`: the buttons of the card, on the record it sums up. Anything else is
   *  the card's body, in place of the facts: a component of the application's, which reads that
   *  record by `useScreenRecord(accounts)`. */
  children?: ReactNode;
};

/** One the card reads by itself. */
function ReadSummary<T extends object>({ id, ...card }: CardProps<T> & { id: string }) {
  return <SummaryCard {...card} reading={useRecord(card.entity.record, id)} />;
}

function SummaryCard<T extends object>({
  entity,
  reading,
  title,
  facts = [],
  opens,
  children,
}: CardProps<T> & { reading: RecordReading<T> }) {
  const state = useBlocksState("Summary");
  const status = useStatus(reading);
  const own = useBlockActions(reading);
  const summarize = useSummaryOf(entity);
  const opening = useRecordOpening();
  if (reading.status === "loading")
    return <Skeleton rows={2} label={frameworkCopy().record.loading} />;
  if (reading.status === "failed")
    return <Refused error={reading.error} onRetry={reading.reload} />;
  const { record, meta, locale } = reading;
  const target = opens === undefined ? entity.ref(reading.id) : opens(record);
  const open =
    opening === null || target === null || opening.holds?.(target) === false
      ? undefined
      : () => opening.open(target, opening.targets[0] ?? "page");
  const named = title ?? nameOf(meta, locale);
  const { actions, beside, blocks } = aggregateParts(children);
  return (
    <RecordScreenContext.Provider value={stateWithin(state, reading as ReadyRecord<T>)}>
      {own.scope.host([actions, beside])}
      {own.scope.window}
      {blocks.length === 0 ? (
        <RecordCard
          title={named}
          subtitle={summarize(record, meta).name}
          tags={
            status === undefined ? undefined : <Tag tone={status.tone}>{status.label}</Tag>
          }
          tone={status?.tone}
          fields={factsOf(record, meta, facts, { locale }).map(({ label, value }) => ({
            label,
            value,
          }))}
          onOpen={open}
          footer={own.buttons.length === 0 ? undefined : <>{own.buttons}</>}
        />
      ) : (
        <FormSection
          title={named}
          status={status}
          columns={1}
          actions={
            <>
              {own.buttons}
              {open === undefined ? null : (
                <Button size="sm" role="ghost" onClick={open}>
                  {frameworkCopy().record.openRelated}
                </Button>
              )}
            </>
          }
        >
          {blocks}
        </FormSection>
      )}
    </RecordScreenContext.Provider>
  );
}
