"use client";

import {
  defineRecord,
  type RecordDefinition,
  type Selection,
} from "@sincpro/client-framework";
import type { CommandAnswer, CommandInput } from "@sincpro/client-framework/contracts";
import { knownModelOf, recordKeyOf } from "@sincpro/client-framework/fields";
import {
  type BoundCommand,
  useGlobalContext,
  useRecordCommand,
} from "@sincpro/client-framework/react";
import type { CommandOfRecord } from "@sincpro/client-framework/records";
import type { CollectionCommandState } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import {
  ActionButton,
  type ActionDialog,
  type Asked,
  type ButtonAction,
  type OfferedGesture,
  useDockedAction,
} from "@sincpro/web-framework/domains/actions/components/ActionButton";
import {
  type AskField,
  type AskOf,
  type Described,
  useAskFormOf,
} from "@sincpro/web-framework/domains/actions/components/ask";
import type {
  ActionLook,
  DockedAction,
} from "@sincpro/web-framework/domains/actions/components/dock";

/** What a command's button says, and what follows it, whatever the command is run on. */
type CommandWords<Answer> = {
  /** What the button says. */
  label: string;
  /** Asks what it would do before doing it. */
  destructive?: boolean;
  /** Not offered right now — «Mover» with no other tenant chosen. Who answers still decides. */
  disabled?: boolean;
  /** What its window says — its title (the label without «…» by default), a sentence under it. */
  dialog?: ActionDialog;
  /** It was done: what it answered. */
  onDone?: (answer: Answer) => void;
};

/**
 * What the command is asked with, as it says it takes: said where the button is written (`body`),
 * asked of the person first — the fields of a window, `["method"]` —, or part and part. One that
 * needs something takes one of the two, and what is asked for is something it takes.
 */
type CommandGiven<Input> =
  Partial<Input> extends Input
    ? { body?: NoInfer<Input>; ask?: readonly AskOf<Input>[] }
    : | { body: NoInfer<Input>; ask?: readonly AskOf<Input>[] }
      | { body?: Partial<NoInfer<Input>>; ask: readonly AskOf<Input>[] };

/** A command of the record on screen: `record.commands.settle`, which already knows which one. */
export type BoundCommandProps<Answer, Input> = CommandWords<Answer> &
  CommandGiven<Input> & { command: BoundCommand<Answer, Input> };

/** A command of the collection on screen, run on the ones chosen: `collection.commands.remind`. */
export type ChosenCommandProps<Answer, Input, T extends object> = CommandWords<Answer> &
  CommandGiven<Input> & {
    command: CollectionCommandState<Answer, Input, T>;
    /** The ones chosen: `useSelection(collection).selection`. */
    chosen: Selection<T>;
  };

/** A command of a record that is not the one on screen — a row's, one known by its key —. */
export type CommandActionProps<Command extends CommandOfRecord> = CommandWords<
  CommandAnswer<Command>
> &
  CommandGiven<CommandInput<Command>> & {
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
  };

/** How much a button stands out among the others, as web-ui's `Button`. */
type Standing = { role?: "primary" | "secondary" | "ghost" };

/** What a `<CommandButton>` takes for a record that is not the one on screen. */
export type CommandButtonProps<Command extends CommandOfRecord> =
  CommandActionProps<Command> & Standing;

/**
 * A command as a button, whoever answers it. Of the record on screen, of the ones chosen of a list,
 * or of any other record:
 *
 *     <CommandButton command={record.commands.settle} body={{ method: "cash" }} label="Settle" />
 *     <CommandButton command={dues.commands.remind} chosen={chosen.selection} ask={["text"]}
 *       label="Remind…" />
 *     <CommandButton definition={due} command={due.commands.settle} id="c-7"
 *       body={{ method: "cash" }} label="Settle" />
 *
 * Context: the gesture is `ActionButton`'s — run on the click, or (`destructive`) ask the dry run
 * first and show what it would do; a refusal where it happened. What is done with no record — a use
 * case of the application's own, composed — is a `ServiceButton`.
 *
 * One that needs input names the fields it asks for (`ask`): a dialog draws them as the
 * record's fields of the same name, filled from the record, and what is filled goes in the body
 * beside `body`.
 */
export function CommandButton<Answer, Input, T extends object>(
  props: ChosenCommandProps<Answer, Input, T> & Standing,
): React.JSX.Element;
export function CommandButton<Command extends CommandOfRecord>(
  props: CommandButtonProps<Command>,
): React.JSX.Element;
export function CommandButton<Answer, Input>(
  props: BoundCommandProps<Answer, Input> & Standing,
): React.JSX.Element;
export function CommandButton(given: CommandWords<never> & Standing) {
  const { role, ...props } = given as AnyCommand & Standing;
  return <ActionButton {...useCommandGesture(props)} role={role} />;
}

/** How a dock draws a command, and by which id: the record's is `id`. Defaults to the label. */
type CommandLook = Omit<ActionLook, "id"> & { actionId?: string };

/**
 * A command as an action of a dock — what `CommandButton` is as a button, for web-ui's
 * `Record.Dock`: the view style draws it, and its window is put on the screen by whoever uses
 * it. One that destroys (`destructive`: asked first what it would do) is drawn as such — apart,
 * in red — unless `danger` says otherwise.
 *
 *     const cancel = useCommandAction({
 *       command: record.commands.cancel, label: "Cancel", destructive: true,
 *     });
 *     <Record.Dock actions={[confirm.action, cancel.action]} />
 *     {cancel.dialog}
 */
export function useCommandAction<Answer, Input, T extends object>(
  props: ChosenCommandProps<Answer, Input, T> & CommandLook,
): DockedAction;
export function useCommandAction<Command extends CommandOfRecord>(
  props: CommandActionProps<Command> & CommandLook,
): DockedAction;
export function useCommandAction<Answer, Input>(
  props: BoundCommandProps<Answer, Input> & CommandLook,
): DockedAction;
export function useCommandAction(given: CommandWords<never> & CommandLook): DockedAction {
  const { icon, primary, danger, tucked, shortcut, hint, actionId, ...props } =
    given as AnyCommand & CommandLook;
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

/** Any of the three, as the gesture reads it. */
type AnyCommand = CommandWords<unknown> & {
  body?: AnyRecord;
  ask?: readonly AskField[];
} & (
    | { command: CollectionCommandState; chosen: Selection<AnyRecord> }
    | {
        command: CommandOfRecord;
        definition: RecordDefinition;
        id?: string;
        record?: AnyRecord;
      }
    | { command: BoundCommand }
  );

/** A command on what it is run on: what it takes is all there is left to say. */
type Running = Omit<ButtonAction<unknown>, "run" | "rehearse"> & {
  run: (asked: AnyRecord) => Promise<unknown>;
  rehearse: NonNullable<ButtonAction<unknown>["rehearse"]>;
  /** What the fields it asks for are of, and the record they start with. */
  of: Described;
  record?: AnyRecord;
};

/** Of nobody: a command that is already on its record follows itself. */
const NO_RECORD = defineRecord({ key: "command" }) as RecordDefinition;

/** The command on what it is run on. */
function useRunning(props: AnyCommand): Running {
  const isLoose = "definition" in props;
  const { metas } = useGlobalContext();
  const definition = isLoose ? props.definition : NO_RECORD;
  const loose = useRecordCommand(definition, isLoose ? props.command : undefined);
  if ("chosen" in props) {
    const { command, chosen } = props;
    return {
      ...command,
      run: (asked) => command.run(chosen, asked),
      rehearse: (asked) => command.rehearse(chosen, asked),
      of: command.definition,
    };
  }
  if (!isLoose) {
    const { command } = props;
    const record = (command.record ?? undefined) as AnyRecord | undefined;
    return { ...command, of: command.definition, record };
  }
  const { id, record } = props;
  const keyOf = (one: AnyRecord) =>
    recordKeyOf(knownModelOf(metas, definition) ?? definition, one);
  const on = { id: id ?? (record === undefined ? "" : keyOf(record)), record };
  return {
    ...loose,
    run: (asked) => loose.run(on, asked),
    rehearse: (asked) => loose.rehearse(on, asked),
    of: definition,
    record,
  };
}

/** A command as an action to offer: sending it, its dry run, what it asks. */
function useCommandGesture(props: AnyCommand): OfferedGesture<unknown> {
  const { body, ask, destructive = false, label, dialog, disabled, onDone } = props;
  const { run, rehearse, of, record, ...standing } = useRunning(props);
  const askForm = useAskFormOf();
  const bodyWith = (asked?: Asked) => ({ ...body, ...asked });
  return {
    action: {
      ...standing,
      run: (asked) => run(bodyWith(asked)),
      rehearse: destructive ? (asked) => rehearse(bodyWith(asked)) : undefined,
    },
    ask: ask && askForm(ask, { of, record }),
    label,
    dialog,
    disabled,
    onDone,
  };
}
