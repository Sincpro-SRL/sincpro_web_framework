"use client";

import type { RecordDefinition } from "@sincpro/client-framework";
import type { Piece } from "@sincpro/client-framework/composition";
import type { RecordReading } from "@sincpro/client-framework/react";
import { nameOf } from "@sincpro/criteria";
import {
  actionsOf,
  PublishedActions,
  type ScreenActions,
} from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  dockActionOf,
  useActionScope,
} from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import { useRecordLifecycleActions } from "@sincpro/web-framework/domains/records/entrypoints";
import { LifecycleButtons } from "@sincpro/web-framework/domains/records/entrypoints/internal";
import { AddedActions } from "@sincpro/web-framework/domains/screens/components/recordScreen/added";
import type { RecordAddition } from "@sincpro/web-framework/domains/screens/components/recordScreen/addition";
import { useStatus } from "@sincpro/web-framework/domains/screens/components/recordScreen/blocks";
import { besideTheScreens } from "@sincpro/web-framework/domains/screens/components/recordScreen/dock";
import type { ScreenState } from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import type { DockAction } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** What may be done to a record from its screen, as its root puts it there. */
export type RecordActions = Pick<ScreenState, "docked" | "drawn" | "hostActions"> & {
  /** What goes on the screen beside the record: where the written `<Action>`s register from, and
   *  the windows that asking, rehearsing or being refused open. */
  hosted: ReactNode;
};

/**
 * Everything that is done to a record from its screen, in the order the dock draws it:
 *
 * 1. The screen's own: its `actions`, then the `<Action>`s written in it.
 * 2. What the modules publish on its records (`defineAction`), but one written here by its name.
 * 3. What other bounded contexts add to the record (`recordPoint`).
 * 4. The steps of the other records on the screen (`Aggregate`) — then each action says whose it is.
 * Final: the record's lifecycle; out of every reading, its surface closes.
 *
 * Actions the screen draws by hand stay in the rail, with the lifecycle's buttons beside them.
 */
export function useRecordActions<T extends object>(
  reading: RecordReading<T>,
  {
    actions,
    written,
    offersPublished,
    added,
    others,
    close,
  }: {
    actions: ((record: RecordReading<T>) => ScreenActions) | undefined;
    written: ReactNode;
    /** Whether what the modules publish on its records is offered too. */
    offersPublished: boolean;
    added: readonly Piece<RecordAddition<T>>[];
    others: readonly DockAction[];
    close: () => void;
  },
): RecordActions {
  const { definition, meta, locale } = reading;
  const ready = reading.status === "ready";
  const stored = ready && !reading.isNew ? reading.record : undefined;
  const lifecycle = useRecordLifecycleActions(reading, (done) =>
    done === "restore" ? reading.reload() : close(),
  );
  const onTheRecord = {
    keyOf: () => "record",
    subjects: stored === undefined ? [] : [stored],
    meta: ready ? meta : null,
    definition: definition as RecordDefinition,
    record: true,
    afterRun: () => reading.reload(),
  };
  const recordScope = useActionScope<T>({ name: "RecordScreen.Actions", ...onTheRecord });
  // Other contexts' are a scope of their own: a name they repeat is not the screen's mistake.
  const addedScope = useActionScope<T>({ name: "RecordScreen.Added", ...onTheRecord });
  const status = useStatus(reading);

  const own = actionsOf(ready ? actions?.(reading) : undefined);
  // With another record's beside them, each says whose it is: «More» reads by record.
  const name = others.length === 0 ? "" : nameOf(meta, locale);
  const named = (one: DockAction): DockAction =>
    name === "" || one.group !== undefined ? one : { ...one, group: { label: name, status } };
  const offered =
    stored === undefined
      ? []
      : [
          ...recordScope.offered(stored).map(dockActionOf),
          // After the screen's own: the dock calls for the first that asks for it.
          ...addedScope
            .offered(stored)
            .map((one) => ({ ...dockActionOf(one), id: `added/${one.id}` })),
        ].map(named);
  const mine = [...own.dock.map(named), ...offered];
  const steps = [...mine, ...besideTheScreens(mine, others)];
  const isByHand = own.drawn !== null;
  return {
    docked: isByHand ? steps : [...steps, ...lifecycle.actions.map(named)],
    drawn: isByHand ? (
      <>
        {own.drawn}
        <LifecycleButtons actions={lifecycle.actions} />
      </>
    ) : null,
    hostActions: recordScope.host,
    hosted: (
      <>
        {lifecycle.dialog}
        {own.dialogs}
        {recordScope.host(
          <>
            {written}
            {offersPublished ? <PublishedActions on={definition} /> : null}
          </>,
        )}
        {recordScope.window}
        {addedScope.host(<AddedActions pieces={added} />)}
        {addedScope.window}
      </>
    ),
  };
}
