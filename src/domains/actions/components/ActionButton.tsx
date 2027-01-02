"use client";
import type { Rehearsal } from "@sincpro/client-framework/contracts";
import { isEmptyValue } from "@sincpro/client-framework/fields";
import {
  AskFields,
  type AskForm,
  unansweredOf,
} from "@sincpro/web-framework/domains/actions/components/ask";
import type {
  ActionLook,
  DockedAction,
} from "@sincpro/web-framework/domains/actions/components/dock";
import { frameworkCopy, Refused } from "@sincpro/web-framework/domains/common/entrypoints";
import { useCursorOnOpen } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { Button, Dialog, FormSection } from "@sincpro/web-ui";
import { type ReactNode, useState } from "react";

/** What a person filled in before the action runs, by field name. */
export type Asked = Readonly<Record<string, unknown>>;

/** What an action's window says, when the screen says it its way. */
export type ActionDialog = {
  /** Its title — the button's label without the «…» that said a window would open. */
  title?: string;
  /** One sentence under the title: what the action does, or what it takes. */
  subtitle?: string;
};

/**
 * The words of an action's window. A button that opens one says so with «…» — «Agregar a un
 * tenant…» —; the window is already open, so its title says it once, without them.
 */
export function wordsOf(
  label: string,
  dialog: ActionDialog | undefined,
): { title: string; subtitle?: string } {
  return {
    title: dialog?.title ?? label.replace(/\s*(?:…|\.\.\.)$/u, ""),
    subtitle: dialog?.subtitle,
  };
}

/**
 * What a button needs of an action to draw it — whatever runs behind: a record's command
 * (`useCommand`) or one of the application's use cases (`useServiceCommand`).
 */
export type ButtonAction<Answer> = {
  /** Does it — with what was asked, when it asks —; `undefined` when it failed: the failure is
   *  in `error`. */
  run: (asked?: Asked) => Promise<Answer | undefined>;
  /** Asks first what it would do — a dry run: the action destroys something. */
  rehearse?: ((asked?: Asked) => Promise<Rehearsal | undefined>) | undefined;
  isRunning: boolean;
  error: unknown;
  /** What the last dry run said it would do. */
  rehearsal: Rehearsal | null;
  reset: () => void;
};

/** What an action's window says and asks, and what is done once it ran. */
type GestureWords<Answer> = {
  label: string;
  /** What it asks for before it runs — `askFormOf`. */
  ask?: AskForm | undefined;
  /** What its window says, over the default. */
  dialog?: ActionDialog | undefined;
  onDone?: ((answer: Answer) => void) | undefined;
};

/** An action as a screen offers it, whatever draws it: a button, or one of a dock. */
export type OfferedGesture<Answer> = GestureWords<Answer> & {
  action: ButtonAction<Answer>;
  /** Not offered right now. */
  disabled?: boolean | undefined;
};

/** The fields of an action that asks, its refusal over them and what its dry run said. Internal:
 *  `useActionGesture` and the action scopes (`OpenActionWindow`) draw it. */
export function AskDialog<Answer>({
  action,
  form,
  words,
  onClose,
  onDone,
}: {
  action: ButtonAction<Answer>;
  form: AskForm;
  words: { title: string; subtitle?: string };
  onClose: () => void;
  onDone: (answer: Answer) => void;
}) {
  const copy = frameworkCopy().command;
  const [values, setValues] = useState<Record<string, unknown>>(() => ({ ...form.initial }));
  const rehearsing = action.rehearse !== undefined;
  // A required answer left empty keeps it from running — the server would only refuse it.
  const unanswered = unansweredOf(form, values);
  const first = form.fields.find((one) => isEmptyValue(values[one.name])) ?? form.fields[0];
  const asked = useCursorOnOpen<HTMLDivElement>(first?.name);
  const confirm = async () => {
    if (unanswered.length > 0) return;
    if (rehearsing && action.rehearsal === null) {
      await action.rehearse?.(values);
      return;
    }
    const answer = await action.run(values);
    if (answer !== undefined) onDone(answer);
  };
  return (
    <Dialog
      open
      {...words}
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-2">
          {unanswered.length === 0 ? null : (
            <p className="mr-auto text-meta text-muted">
              {frameworkCopy().record.missing(unanswered)}
            </p>
          )}
          <Button size="sm" role="secondary" onClick={onClose}>
            {copy.cancel}
          </Button>
          <Button
            size="sm"
            role="primary"
            disabled={action.isRunning || unanswered.length > 0}
            onClick={() => void confirm()}
          >
            {rehearsing && action.rehearsal !== null ? copy.confirm : copy.send}
          </Button>
        </div>
      }
    >
      {action.error === null ? null : <Refused error={action.error} />}
      <div ref={asked}>
        <FormSection>
          <AskFields
            fields={form.fields}
            values={values}
            set={(name, next) => {
              setValues((now) => ({ ...now, [name]: next }));
              // What the dry run said was about the values before this one. A refusal stays until it
              // is sent again: an amount says its value as the cursor leaves it, which is as
              // «Confirmar» is pressed, and taking the notice away then moved the button from under
              // the pointer — it had to be pressed twice.
              if (action.rehearsal !== null) action.reset();
            }}
          />
        </FormSection>
      </div>
      {action.rehearsal === null ? null : (
        <p className="mt-3 text-ink">{action.rehearsal.text}</p>
      )}
    </Dialog>
  );
}

/**
 * An action as a button — the gesture `CommandButton` and `ServiceButton` share.
 *
 * Context: two kinds of action, two gestures. One that can be undone runs on the click — asking
 * «are you sure?» before every confirm teaches people to click «yes» without reading. One that
 * destroys (it can `rehearse`) asks FIRST what it would do and shows THAT in the window: the
 * confirmation is the consequence, in the server's words, not a question. A refusal is shown
 * where it happened, with what to do. Off while it runs: a click twice is one action.
 *
 * One that needs input (`ask`) opens its fields first, filled from the record, and sends them on
 * «Confirmar»; when it can rehearse, the first «Confirmar» asks what it would do with them and
 * the second does it. A refusal stays in the dialog over the fields, so they can be put right.
 *
 * Its window is titled by the label without its «…», and says more only when the screen does
 * (`dialog`: its own title, a sentence under it).
 *
 * Internal: the gesture is drawn here once; what runs behind is each button's own.
 */
export function ActionButton<Answer>({
  role = "secondary",
  disabled = false,
  ...offered
}: OfferedGesture<Answer> & {
  role?: "primary" | "secondary" | "ghost" | undefined;
}) {
  const { action, ask, label } = offered;
  const gesture = useActionGesture(action, offered);
  // One that destroys is never the gold button: what it would do is read first.
  const destructive = ask === undefined && action.rehearse !== undefined;
  return (
    <>
      <Button
        size="sm"
        role={destructive ? "secondary" : role}
        disabled={disabled || gesture.isRunning}
        onClick={gesture.start}
      >
        {label}
      </Button>
      {gesture.dialog}
    </>
  );
}

/** The dock's action started by a gesture: off while it runs. */
export function dockedOf(
  gesture: ActionGesture,
  label: string,
  { id = label, ...look }: ActionLook,
  disabled = false,
): DockedAction {
  return {
    action: {
      ...look,
      id,
      label,
      disabled: disabled || gesture.isRunning,
      onSelect: gesture.start,
    },
    dialog: gesture.dialog,
  };
}

/** An action as one of a dock: the same gesture, started by what the view style draws. */
export function useDockedAction<Answer>(
  { disabled, ...offered }: OfferedGesture<Answer>,
  look: ActionLook,
): DockedAction {
  const gesture = useActionGesture(offered.action, offered);
  return dockedOf(gesture, offered.label, look, disabled);
}

/** An action's gesture, for whatever starts it — a button, a dock's action, a shortcut. */
export type ActionGesture = {
  /** Starts it: opens what it asks, asks first what it would do (it destroys), or runs. */
  start: () => void;
  /** It runs: not offered again until it ends. */
  isRunning: boolean;
  /** Its window — what it asks, what it would do, a refusal —; `null` while closed. Put it
   *  anywhere on the screen: it opens over everything. */
  dialog: ReactNode;
};

/**
 * `ActionButton`'s gesture without the button: started by anything, its window put where the
 * screen puts it.
 *
 * Context: web-ui's dock (`Record.Dock`, the modern style's floating pill) takes actions as
 * data — a label and an `onSelect` —, not buttons. The gesture is the same: `start` is the
 * button's click, and `dialog` the window it opened.
 */
export function useActionGesture<Answer>(
  action: ButtonAction<Answer>,
  { label, ask: form, dialog, onDone }: GestureWords<Answer>,
): ActionGesture {
  const [open, setOpen] = useState(false);
  const words = wordsOf(label, dialog);
  const close = () => {
    setOpen(false);
    action.reset();
  };
  const done = (answer: Answer) => {
    close();
    onDone?.(answer);
  };
  if (form !== undefined)
    return {
      start: () => setOpen(true),
      isRunning: action.isRunning,
      dialog: open ? (
        <AskDialog action={action} form={form} words={words} onClose={close} onDone={done} />
      ) : null,
    };
  const destructive = action.rehearse !== undefined;
  const run = async () => {
    const answer = await action.run();
    if (answer !== undefined) done(answer);
    else setOpen(true);
  };
  const rehearse = async () => {
    setOpen(true);
    await action.rehearse?.();
  };
  return {
    start: () => void (destructive ? rehearse() : run()),
    isRunning: action.isRunning,
    dialog: open ? (
      <ConsequenceDialog
        action={action}
        words={words}
        destructive={destructive}
        onClose={close}
        onConfirm={() => void run()}
      />
    ) : null,
  };
}

/**
 * The window of an action that asks nothing: what it would do (it destroys — «Confirmar» does
 * it), or why it was refused. Internal: `useActionGesture` and the action scopes draw it.
 */
export function ConsequenceDialog<Answer>({
  action,
  words,
  destructive,
  onClose,
  onConfirm,
}: {
  action: ButtonAction<Answer>;
  words: { title: string; subtitle?: string };
  destructive: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const copy = frameworkCopy().command;
  return (
    <Dialog
      open
      {...words}
      onClose={onClose}
      footer={
        destructive && action.error === null ? (
          <div className="flex justify-end gap-2">
            <Button size="sm" role="secondary" onClick={onClose}>
              {copy.cancel}
            </Button>
            <Button
              size="sm"
              role="primary"
              disabled={action.isRunning || action.rehearsal === null}
              onClick={onConfirm}
            >
              {copy.confirm}
            </Button>
          </div>
        ) : undefined
      }
    >
      {action.error !== null ? (
        <Refused error={action.error} />
      ) : action.rehearsal === null ? (
        <p className="text-meta text-muted">{copy.rehearsing}</p>
      ) : (
        <p className="text-ink">{action.rehearsal.text}</p>
      )}
    </Dialog>
  );
}
