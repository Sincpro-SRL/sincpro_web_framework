"use client";

import { type AnyRecord } from "@sincpro/criteria";
import { formOf } from "@sincpro/web-framework/core/form";
import { summaryFieldsOf } from "@sincpro/web-framework/core/summary";
import { type RecordReading } from "@sincpro/web-framework/react/useRecord";
import { useSummaryOf } from "@sincpro/web-framework/react/useSummary";
import { presentationOf } from "@sincpro/web-framework/web/list/presentation";
import { part, topOf } from "@sincpro/web-framework/web/parts";
import { useActionScope } from "@sincpro/web-framework/web/record/action";
import { Actions } from "@sincpro/web-framework/web/workspace/recordScreen/rail";
import {
  type ReadyRecord,
  type RecordScreenState,
} from "@sincpro/web-framework/web/workspace/recordScreen/state";
import { Button, type Tone } from "@sincpro/web-ui";
import { Fragment, type ReactNode, useCallback, useRef } from "react";

/**
 * What is done to a record beside its workflow — «reset the password», «copy from the last one» —
 * drawn as quiet buttons in its `Aggregate`'s heading, never in the dock:
 *
 *     <RecordScreen.Aggregate entity={accounts}>
 *       <RecordScreen.Actions><Deactivate /></RecordScreen.Actions>               ← workflow: the dock
 *       <RecordScreen.BlockActions><ResetPassword /></RecordScreen.BlockActions>  ← here
 *       <AccountData />
 *     </RecordScreen.Aggregate>
 *
 * In a `Summary` or a `Related` — cards, with no dock of their own — `Actions` and `BlockActions` are
 * the same: the card's buttons.
 */
export const BlockActions = part<{ children?: ReactNode }, RecordScreenState>(
  "RecordScreen.BlockActions",
  () => {
    throw new Error(
      "RecordScreen.BlockActions goes directly inside a RecordScreen.Aggregate, Summary or Related.",
    );
  },
);

/** Reads the record again after a gesture — never over what is being typed: that one reads
 *  again when it is saved or discarded. */
export function useReloadUntyped<T extends AnyRecord>(reading: RecordReading<T>): () => void {
  const latest = useRef(reading);
  latest.current = reading;
  return useCallback(() => {
    if (!latest.current.edit.dirty) latest.current.reload();
  }, []);
}

/** What is written in an aggregate: its workflow, what is done beside it, and its blocks. */
export function aggregateParts(children: ReactNode): {
  actions: ReactNode;
  beside: ReactNode;
  blocks: ReactNode[];
} {
  const top = topOf(children);
  const inside = (kind: unknown) => {
    const found = top.filter((one) => one.type === kind);
    return found.length === 0
      ? null
      : found.map((one, i) => (
          <Fragment key={i}>{(one.props as { children?: ReactNode }).children}</Fragment>
        ));
  };
  return {
    actions: inside(Actions),
    beside: inside(BlockActions),
    blocks: top
      .filter((one) => one.type !== Actions && one.type !== BlockActions)
      .map((one, i) => <Fragment key={one.key ?? i}>{one}</Fragment>),
  };
}

/** The scope of a record's `BlockActions`, and their buttons. */
export function useBlockActions<T extends AnyRecord>(reading: RecordReading<T>) {
  const { entity } = reading;
  const subject = reading.status === "ready" && !reading.isNew ? reading.record : undefined;
  const scope = useActionScope<T>({
    name: `RecordScreen.BlockActions(${entity.key})`,
    keyOf: () => "record",
    subjects: subject === undefined ? [] : [subject],
    meta: reading.meta,
    entity,
    record: true,
    afterRun: useReloadUntyped(reading),
  });
  // Typed into, its save comes first.
  const busy = reading.edit.dirty || reading.edit.saving;
  return {
    scope,
    buttons: (subject === undefined ? [] : scope.offered(subject)).map((one) => (
      <Button
        key={one.id}
        size="sm"
        role={one.danger ? "danger" : "ghost"}
        icon={one.icon}
        disabled={one.disabled || busy}
        onClick={one.start}
      >
        {one.label}
      </Button>
    )),
  };
}

/** How a record stands, as its header says it: its state in the model's words, and its tone.
 *  Nothing while it is not read, or when its model has no state. */
export function useStatus<T extends AnyRecord>(
  reading: RecordReading<T>,
): { label: string; tone?: Tone | undefined } | undefined {
  const { entity, record, meta } = reading;
  const summarize = useSummaryOf(entity);
  if (reading.status !== "ready" || record === null) return undefined;
  const { state } = summarize(record, meta);
  if (state == null) return undefined;
  const field = summaryFieldsOf(meta, record, entity.summary).state;
  const tones = presentationOf(entity).tones?.[field as keyof T & string];
  return { label: state, tone: tones?.[String(record[field as keyof T & string])] };
}

/** The screen's state as a block about ANOTHER record gives it to what is written in it: a
 *  component there reads its own record by `useScreenRecord`, the same as on that record's screen. */
export function stateWithin<T extends AnyRecord>(
  state: RecordScreenState,
  reading: ReadyRecord<T>,
): RecordScreenState {
  const { entity, meta, record } = reading;
  const layout = formOf(meta, entity.summary);
  // Its state is said beside its name.
  const { state: said } = summaryFieldsOf(meta, record, entity.summary);
  return {
    ...state,
    reading: reading as unknown as ReadyRecord<AnyRecord>,
    fields: layout.fields.filter((name) => name !== said),
    sections: layout.sections,
    pages: [],
  };
}
