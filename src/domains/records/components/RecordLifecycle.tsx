"use client";

import type { BoundCommand, RecordReading } from "@sincpro/client-framework/react";
import type { RecordMove } from "@sincpro/client-framework/records";
import { actionsOf } from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  type ButtonAction,
  useDockedAction,
} from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { Button, type DockAction } from "@sincpro/web-ui";
import { Archive, RotateCcw, Trash2 } from "lucide-react";
import type { ReactNode } from "react";

/** What was done with the record: after `remove` and `archive` it is out of every reading. */
export type LifecycleDone = RecordMove;

/** What moves the record, as a button starts it: one that is not there is never offered. */
const startedBy = (move: BoundCommand<null, never> | undefined): ButtonAction<null> => ({
  isRunning: move?.isRunning ?? false,
  error: move?.error ?? null,
  rehearsal: move?.rehearsal ?? null,
  run: async () => move?.run(),
  reset: () => move?.reset(),
});

/** What a `<RecordLifecycle>` takes: the record, and what is done once it changed. */
export type RecordLifecycleProps<T extends object> = {
  /** The record on screen, as `useRecord` answers it. */
  record: RecordReading<T>;
  /** Which of them was done: the screen leaves a record that is gone. */
  onDone?: (done: LifecycleDone) => void;
};

/**
 * The record's own lifecycle as buttons — «Mover a la papelera» / «Restaurar» and «Eliminar»,
 * each when somebody answers it (`defineRecord({ archive, restore, remove })`) — a deletion
 * asking first what it would do, when who answers says so, and doing it on «Hacerlo», the trash's
 * two on the click (they can be undone). Nothing when nobody does, or the record is new.
 *
 *     <Record.Actions>
 *       <RecordLifecycle record={member} onDone={() => api.close()} />
 *     </Record.Actions>
 *
 * Context: `RecordScreen` draws it; a screen of its own draws it the same, or takes them as a
 * dock's actions (`useRecordLifecycleActions`), or draws its own over the record's: `record.remove`,
 * `record.archive`, `record.restore`. What happens after is the screen's (`onDone`): in a workspace the surface closes — the
 * record is gone —, and every list that showed it reads again by itself (the write is announced).
 */
export function RecordLifecycle<T extends object>({
  record,
  onDone,
}: RecordLifecycleProps<T>) {
  const lifecycle = useRecordLifecycleActions(record, onDone);
  return (
    <>
      <LifecycleButtons actions={lifecycle.actions} />
      {lifecycle.dialog}
    </>
  );
}

/** The lifecycle's actions as the rail's buttons — beside actions a screen drew by hand. */
export function LifecycleButtons({ actions }: { actions: readonly DockAction[] }) {
  return (
    <>
      {actions.map((one) => (
        <Button
          key={one.id}
          size="sm"
          role="secondary"
          disabled={one.disabled ?? false}
          onClick={() => one.onSelect?.()}
        >
          {one.label}
        </Button>
      ))}
    </>
  );
}

/**
 * The record's own lifecycle as actions of a dock (web-ui's `Record.Dock`) — what
 * `RecordLifecycle` draws as buttons: the view style draws them (the rail's buttons, or the
 * modern style's floating pill, «Eliminar» apart and in red), and their window — what a deletion
 * would do, a refusal — is put on the screen by whoever uses them.
 *
 *     const lifecycle = useRecordLifecycleActions(member, () => api.close());
 *     <Record.Dock actions={[...own, ...lifecycle.actions]} />
 *     {lifecycle.dialog}
 */
export function useRecordLifecycleActions<T extends object>(
  record: RecordReading<T>,
  onDone?: (done: LifecycleDone) => void,
): { actions: readonly DockAction[]; dialog: ReactNode } {
  const { remove: gone, archive: trashed, restore: back } = record;
  const copy = frameworkCopy().record;
  // Always the three, in this order: a hook is not skipped. One nobody answers is not offered.
  const archive = useDockedAction(
    {
      action: startedBy(trashed),
      label: copy.archive,
      onDone: () => onDone?.("archive"),
    },
    { id: "archive", icon: Archive },
  );
  const restore = useDockedAction(
    {
      action: startedBy(back),
      label: copy.restore,
      onDone: () => onDone?.("restore"),
    },
    { id: "restore", icon: RotateCcw },
  );
  const remove = useDockedAction(
    {
      // What goes is said first: the one of the three that cannot be undone.
      action: { ...startedBy(gone), rehearse: async () => gone?.rehearse() },
      label: copy.delete,
      onDone: () => onDone?.("remove"),
    },
    { id: "remove", icon: Trash2, danger: true },
  );
  const { dock, dialogs } = actionsOf([trashed && archive, back && restore, gone && remove]);
  return { actions: dock, dialog: dialogs };
}
