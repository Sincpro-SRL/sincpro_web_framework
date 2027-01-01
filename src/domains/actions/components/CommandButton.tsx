"use client";

import { useGlobalContext, useRecordCommand } from "@sincpro/client-framework/react";
import {
  type CommandAnswer,
  type CommandInput,
  type CommandOfRecord,
  knownModelOf,
  type RecordDefinition,
  recordKeyOf,
} from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import {
  ActionButton,
  type ActionDialog,
  type Asked,
  type OfferedGesture,
  useDockedAction,
} from "@sincpro/web-framework/domains/actions/components/ActionButton";
import {
  type AskField,
  useAskFormOf,
} from "@sincpro/web-framework/domains/actions/components/ask";
import type {
  ActionLook,
  DockedAction,
} from "@sincpro/web-framework/domains/actions/components/dock";

/** What a command's button and dock action are given. */
export type CommandActionProps<Command extends CommandOfRecord> = {
  /** Who answers for the record it acts on: `defineRecord(…)`, or an entity's `record`. */
  definition: RecordDefinition<AnyRecord, unknown>;
  /** What is done with the record: one of its commands, or any use case that takes one. The value
   *  itself — `due.commands.settle` —, never its name. */
  command: Command;
  /** The record it acts on, by its key. Without it, the one of `record`. */
  id?: string;
  /** The record it acts on, when it is in hand: a use case is handed it as it is, and what it is
   *  asked starts with what the record holds. */
  record?: AnyRecord;
  /** What it is asked with: what the command says it takes. */
  body?: CommandInput<Command>;
  /** What the button says. */
  label: string;
  /** Asks what it would do before doing it. */
  destructive?: boolean;
  /** Not offered right now — «Mover» with no other tenant chosen. Who answers still decides. */
  disabled?: boolean;
  /** The fields it asks for before it runs, sent in its body: `["areas"]`. */
  ask?: readonly AskField[];
  /** What its window says — its title (the label without «…» by default), a sentence under it. */
  dialog?: ActionDialog;
  /** It was done: what it answered. */
  onDone?: (answer: CommandAnswer<Command>) => void;
};

/** What a `<CommandButton>` takes: which command of which record, its words, and its role. */
export type CommandButtonProps<Command extends CommandOfRecord> =
  CommandActionProps<Command> & {
    /** How much it stands out among the others, as web-ui's `Button`. */
    role?: "primary" | "secondary" | "ghost";
  };

/**
 * A command of a record as a button: it is run on the record, whoever answers it.
 *
 *     <CommandButton definition={due} command={due.commands.settle} id="c-7"
 *       body={{ method: "cash" }} label="Settle" />
 *
 * Context: the gesture is `ActionButton`'s — run on the click, or (`destructive`) ask the dry run
 * first and show what it would do; a refusal where it happened. What is not done with one record —
 * a use case of the application's own, composed — is a `ServiceButton`.
 *
 * One that needs input names the fields it asks for (`ask`): a dialog draws them as the
 * record's fields of the same name, filled from `record`, and what is filled goes in the body
 * beside `body`.
 */
export function CommandButton<Command extends CommandOfRecord>({
  role,
  ...props
}: CommandButtonProps<Command>) {
  return <ActionButton {...useCommandGesture(props)} role={role} />;
}

/**
 * A command of a record as an action of a dock — what `CommandButton` is as a button, for web-ui's
 * `Record.Dock`: the view style draws it, and its window is put on the screen by whoever uses
 * it. One that destroys (`destructive`: asked first what it would do) is drawn as such — apart,
 * in red — unless `danger` says otherwise.
 *
 *     const cancel = useCommandAction({
 *       definition: invoice, command: invoice.commands.cancel, id, label: "Cancel", destructive: true,
 *     });
 *     <Record.Dock actions={[confirm.action, cancel.action]} />
 *     {cancel.dialog}
 */
export function useCommandAction<Command extends CommandOfRecord>({
  icon,
  primary,
  danger,
  tucked,
  shortcut,
  hint,
  actionId,
  ...props
}: CommandActionProps<Command> &
  Omit<ActionLook, "id"> & {
    /** The dock's id for it — the record's is `id`. Defaults to the label. */
    actionId?: string;
  }): DockedAction {
  return useDockedAction(useCommandGesture(props), {
    id: actionId,
    icon,
    primary,
    danger: danger ?? props.destructive,
    tucked,
    shortcut,
    hint,
  });
}

/** A command as an action to offer: sending it, its dry run, what it asks. */
function useCommandGesture<Command extends CommandOfRecord>({
  definition,
  command,
  id,
  record,
  body,
  destructive = false,
  ask,
  label,
  dialog,
  disabled,
  onDone,
}: CommandActionProps<Command>): OfferedGesture<CommandAnswer<Command>> {
  const sending = useRecordCommand(definition, command);
  const askForm = useAskFormOf();
  const { metas } = useGlobalContext();
  const bodyWith = (asked?: Asked) =>
    (asked === undefined ? body : { ...(body as object | undefined), ...asked }) as
      CommandInput<Command> | undefined;
  const on = () => ({
    id:
      id ??
      (record === undefined
        ? ""
        : recordKeyOf(knownModelOf(metas, definition) ?? definition, record)),
    record,
  });
  return {
    action: {
      run: (asked) => sending.run(on(), bodyWith(asked)),
      ...(destructive
        ? { rehearse: (asked) => sending.rehearse(on(), bodyWith(asked)) }
        : {}),
      busy: sending.busy,
      error: sending.error,
      rehearsal: sending.rehearsal,
      reset: sending.reset,
    },
    ask: ask && askForm(ask, { of: definition, record }),
    label,
    dialog,
    disabled,
    onDone,
  };
}
