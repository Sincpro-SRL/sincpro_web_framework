"use client";

import type { Entity, ResourceRef } from "@sincpro/client-framework";
import { type AnyRecord, nameOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { useRecord } from "@sincpro/web-framework/react/useRecord";
import { useSummaryOf } from "@sincpro/web-framework/react/useSummary";
import { useRecordOpening } from "@sincpro/web-framework/web/record/opening";
import { factsOf } from "@sincpro/web-framework/web/record/record";
import { Refused } from "@sincpro/web-framework/web/Refused";
import {
  aggregateParts,
  stateWithin,
  useBlockActions,
  useStatus,
} from "@sincpro/web-framework/web/workspace/recordScreen/blocks";
import {
  type ReadyRecord,
  RecordScreenContext,
  useScreenState,
} from "@sincpro/web-framework/web/workspace/recordScreen/state";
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
export function Summary<T extends AnyRecord>({
  id: which,
  absent,
  ...card
}: {
  entity: Entity<T>;
  /** Which one: its key, or the key read off the screen's record. `null`: there is none. */
  id: string | null | ((record: never) => string | null | undefined);
  /** What it is to this record: «Account», «Last payment». Without it, its model's name. */
  title?: string | undefined;
  /** The fields that answer the usual question about it. More than four is the record. */
  facts?: readonly (keyof T & string)[] | undefined;
  /** What a press opens, when it is not the record itself: a variant has no page, its product
   *  does. `null`: nothing opens. */
  opens?: ((record: T) => ResourceRef | null) | undefined;
  /** What is drawn when there is none; without it, nothing. */
  absent?: ReactNode;
  /** `RecordScreen.Actions`: the buttons of the card, on the record it sums up. Anything else is
   *  the card's body, in place of the facts: a component of the application's, which reads that
   *  record by `useScreenRecord(accounts)`. */
  children?: ReactNode;
}) {
  const { reading } = useScreenState("Summary");
  const id = typeof which === "function" ? which(reading.record as never) : which;
  if (reading.isNew || id === null || id === undefined || id === "") return absent ?? null;
  return <SummaryCard key={id} {...card} id={id} />;
}

function SummaryCard<T extends AnyRecord>({
  entity,
  id,
  title,
  facts = [],
  opens,
  children,
}: {
  entity: Entity<T>;
  id: string;
  title?: string | undefined;
  facts?: readonly (keyof T & string)[] | undefined;
  opens?: ((record: T) => ResourceRef | null) | undefined;
  children?: ReactNode;
}) {
  const state = useScreenState("Summary");
  const reading = useRecord(entity, id);
  const status = useStatus(reading);
  const own = useBlockActions(reading);
  const summarize = useSummaryOf(entity);
  const opening = useRecordOpening();
  if (reading.status === "loading")
    return <Skeleton rows={2} label={frameworkCopy().record.loading} />;
  if (reading.status === "failed")
    return <Refused error={reading.error} onRetry={reading.reload} />;
  const { record, meta, locale } = reading;
  const target = opens === undefined ? entity.ref(id) : opens(record);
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
