"use client";

import type { RecordReading } from "@sincpro/client-framework/react";
import type { ReadyRecord } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import type { NoProps } from "@sincpro/web-framework/domains/common/entrypoints";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { recordPart } from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Button, Record } from "@sincpro/web-ui";
import { type ComponentProps, type ReactNode, useState } from "react";

/**
 * What happened to the edit itself, as web-ui's notices of the record — never among the fields:
 * someone else saved first (`bad`: it blocks, so it stays in view between the rail and the
 * paper, with «Read it again»), or a kept draft came back (`info`: into the rail's indicator,
 * and it can be put away). Elements of web-ui's slot, written straight into `Record` or its paper.
 */
function noticesOf(
  reading: RecordReading<AnyRecord>,
  restoredAway: boolean,
  putRestoredAway: () => void,
): ReactNode[] {
  const copy = frameworkCopy().record;
  const { conflict, restored, takeTheirs } = reading.edit;
  return [
    conflict ? (
      <Record.Notice
        key="conflict"
        tone="bad"
        action={
          <Button size="sm" role="secondary" onClick={takeTheirs}>
            {copy.reload}
          </Button>
        }
      >
        {copy.conflict}
      </Record.Notice>
    ) : null,
    restored && !restoredAway ? (
      <Record.Notice key="restored" tone="info" onDismiss={putRestoredAway}>
        {copy.restored}
      </Record.Notice>
    ) : null,
  ];
}

/**
 * What the server advised about the record or one of its fields, as notices of the record: one
 * the save will refuse while it holds is a warning. A line's warning goes on its line.
 */
function adviceOf(reading: RecordReading<AnyRecord>): ReactNode[] {
  return reading.edit.advice
    .filter((one) => (one.path?.length ?? 0) <= 1)
    .map((one) => (
      <Record.Notice key={one.message} tone={one.blocks_save === true ? "warn" : "info"}>
        {one.message}
      </Record.Notice>
    ));
}

/** The edit's notices, at the top of the screen or inside the paper (`noticesOf`). */
export const Notices = recordPart<NoProps>("Notices", (_props, state) =>
  noticesOf(state.reading, state.restoredAway, state.putRestoredAway),
);

/** What a `<RecordScreen.Notice>` takes: web-ui's notice, and when it is shown. */
export type RecordNoticeProps<T> = ComponentProps<typeof Record.Notice> & {
  /** Asked of the record on screen. Without it, always. */
  when?: ((record: T) => boolean) | undefined;
};

/**
 * A notice of the screen's own about the record — «Cuenta desactivada» —, written once in the
 * tree and shown while `when` holds on the record read. web-ui's `Record.Notice` is a slot read
 * as data, so a component of the application cannot decide it; this part does, with the record.
 *
 *     <RecordScreen.Notice tone="warn" title="Cuenta desactivada" when={(c: Cuenta) => !c.activo}>
 *       No puede ingresar al portal.
 *     </RecordScreen.Notice>
 */
const NoticePart = recordPart<RecordNoticeProps<never>>(
  "Notice",
  ({ when, ...notice }, { reading }) =>
    when === undefined || when(reading.record as never) ? (
      <Record.Notice {...notice} />
    ) : null,
);

/** Typed by its `when`: the record is what the condition written asks for. */
export const Notice: (<T>(props: RecordNoticeProps<T>) => null) & { displayName: string } =
  NoticePart;

/** The server's advice, as notices of the record (`adviceOf`). */
export const Advice = recordPart<NoProps>("Advice", (_props, { reading }) =>
  adviceOf(reading),
);

/**
 * The record's notices for a screen that writes web-ui's `Record` itself (`useRecordScreen`):
 * the edit's and the server's advice, as `RecordScreen.Notices` and `.Advice` draw them —
 * elements of web-ui's slot, written straight among `Record`'s children. Nothing while the record
 * is not read.
 *
 *     const notices = useRecordNotices(screen.reading);
 *     <Record {...screen.record}>{notices}<Record.Rail>…</Record.Rail>…</Record>
 *
 * Context: a screen at the hooks level copied the framework's notices — as `Callout`s among the
 * fields, which web-ui says not to do (#112).
 */
export function useRecordNotices<T extends object>(reading: RecordReading<T>): ReactNode[] {
  const [restoredAway, setRestoredAway] = useState(false);
  if (reading.status !== "ready") return [];
  const read = reading as ReadyRecord<AnyRecord>;
  return [...noticesOf(read, restoredAway, () => setRestoredAway(true)), ...adviceOf(read)];
}
