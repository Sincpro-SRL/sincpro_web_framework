"use client";

import type { EntityOperations, Records } from "@sincpro/client-framework";
import { useCommand } from "@sincpro/client-framework/react";
import type { BodyOf, CommandAnswer, CommandName } from "@sincpro/client-framework/records";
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

/** What a Command's button and dock action are given. */
export type CommandActionProps<
  T extends AnyRecord,
  Answer,
  Operations extends EntityOperations,
  Name extends CommandName<Operations>,
> = {
  /** Whose Command it is. */
  entity: Records<T, Operations>;
  /** One the entity declares; a typed entity takes only its own names. */
  command: Name;
  /** The record it acts on, by its key. Without it, a Command of the entity as a whole. */
  id?: string;
  /** What it is sent with — checked against what a typed entity's Command takes. */
  body?: BodyOf<Operations, Name>;
  /** What the button says. */
  label: string;
  /** Asks the server what it would do before doing it. */
  destructive?: boolean;
  /** Not offered right now — «Mover» with no other tenant chosen. The server still decides. */
  disabled?: boolean;
  /** The fields it asks for before it runs, sent in its body: `["areas"]`. */
  ask?: readonly AskField[];
  /** The record it acts on: what the asked fields start with. */
  record?: AnyRecord;
  /** What its window says — its title (the label without «…» by default), a sentence under it. */
  dialog?: ActionDialog;
  /** It was done: the server's answer. */
  onDone?: (answer: CommandAnswer<Answer, Operations, Name>) => void;
};

/** What a `<CommandButton>` takes: which Command of which record, its words, and its role. */
export type CommandButtonProps<
  T extends AnyRecord,
  Answer = unknown,
  Operations extends EntityOperations = EntityOperations,
  Name extends CommandName<Operations> = CommandName<Operations>,
> = CommandActionProps<T, Answer, Operations, Name> & {
  /** How much it stands out among the others, as web-ui's `Button`. */
  role?: "primary" | "secondary" | "ghost";
};

/**
 * An entity's Command as a button: sent as it is, over the screens' transport.
 *
 * Context: the gesture is `ActionButton`'s — run on the click, or (`destructive`) ask the
 * server's dry run first and show what it would do; a refusal where it happened. An action that is
 * one of the application's own use cases — logic of its own, composed, traced as
 * `<context>/<Service>` — is a `ServiceButton`.
 *
 * One that needs input names the fields it asks for (`ask`): a dialog draws them as the
 * record's fields of the same name, filled from `record`, and what is filled goes in the body
 * beside `body`.
 */
export function CommandButton<
  T extends AnyRecord,
  Answer = unknown,
  Operations extends EntityOperations = EntityOperations,
  Name extends CommandName<Operations> = CommandName<Operations>,
>({ role, ...props }: CommandButtonProps<T, Answer, Operations, Name>) {
  return <ActionButton {...useCommandGesture(props)} role={role} />;
}

/**
 * An entity's Command as an action of a dock — what `CommandButton` is as a button, for web-ui's
 * `Record.Dock`: the view style draws it, and its window is put on the screen by whoever uses
 * it. One that destroys (`destructive`: asked first what it would do) is drawn as such — apart,
 * in red — unless `danger` says otherwise.
 *
 *     const anular = useCommandAction({
 *       entity: invoices, command: "cancel", id: invoice.id, label: "Anular", destructive: true,
 *     });
 *     <Record.Dock actions={[confirmar.action, anular.action]} />
 *     {anular.dialog}
 */
export function useCommandAction<
  T extends AnyRecord,
  Answer = unknown,
  Operations extends EntityOperations = EntityOperations,
  Name extends CommandName<Operations> = CommandName<Operations>,
>({
  icon,
  primary,
  danger,
  tucked,
  shortcut,
  hint,
  actionId,
  ...props
}: CommandActionProps<T, Answer, Operations, Name> &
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

/** A Command as an action to offer: sending it, its dry run, what it asks. */
function useCommandGesture<
  T extends AnyRecord,
  Answer,
  Operations extends EntityOperations,
  Name extends CommandName<Operations>,
>({
  entity,
  command,
  id,
  body,
  destructive = false,
  ask,
  record,
  label,
  dialog,
  disabled,
  onDone,
}: CommandActionProps<T, Answer, Operations, Name>): OfferedGesture<
  CommandAnswer<Answer, Operations, Name>
> {
  const sending = useCommand<T, Answer, Operations, Name>(entity, command);
  const askForm = useAskFormOf();
  const bodyWith = (asked?: Asked) =>
    (asked === undefined ? body : { ...body, ...asked }) as
      BodyOf<Operations, Name> | undefined;
  return {
    action: {
      run: (asked) => sending.run(id, bodyWith(asked)),
      ...(destructive ? { rehearse: (asked) => sending.rehearse(id, bodyWith(asked)) } : {}),
      busy: sending.busy,
      error: sending.error,
      rehearsal: sending.rehearsal,
      reset: sending.reset,
    },
    ask: ask && askForm(ask, { entity, record }),
    label,
    dialog,
    disabled,
    onDone,
  };
}
