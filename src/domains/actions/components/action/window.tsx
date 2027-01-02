"use client";

import type { Rehearsal } from "@sincpro/client-framework/contracts";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import {
  labelOn,
  rehearses,
} from "@sincpro/web-framework/domains/actions/components/action/offer";
import type { ActionProps } from "@sincpro/web-framework/domains/actions/components/action/props";
import type { RegisteredAction } from "@sincpro/web-framework/domains/actions/components/action/registry";
import type { ActionRunner } from "@sincpro/web-framework/domains/actions/components/action/runner";
import {
  AskDialog,
  type ButtonAction,
  ConsequenceDialog,
  wordsOf,
} from "@sincpro/web-framework/domains/actions/components/ActionButton";
import { useAskFormOf } from "@sincpro/web-framework/domains/actions/components/ask";
import { Dialog } from "@sincpro/web-ui";
import { createContext, useContext } from "react";

/** What an action's own window (its children) acts on and how it ends. */
type ActionWindow = {
  subject: unknown;
  /** Closes it — nothing done. */
  close: () => void;
  /** Closes it as done: the scope reads again what it shows, and `onDone` hears `answer`. */
  done: (answer?: unknown) => void;
};

const ActionWindowContext = createContext<ActionWindow | null>(null);

/** Inside an action's own window: what it acts on — the row, the record, the selection. */
export function useActionSubject<Subject = AnyRecord>(): Subject {
  const window = useContext(ActionWindowContext);
  if (window === null)
    throw new Error("useActionSubject is called inside an <Action>'s window.");
  return window.subject as Subject;
}

/** Inside an action's own window: close it, or close it as done. */
export function useActionWindow(): Pick<ActionWindow, "close" | "done"> {
  const window = useContext(ActionWindowContext);
  if (window === null)
    throw new Error("useActionWindow is called inside an <Action>'s window.");
  return { close: window.close, done: window.done };
}

/** What a press opens: the action's own window, what it asks, or what it would do — where a
 *  refusal is said too. */
export type ActionWindowKind = "content" | "ask" | "consequence";

/** The window a press opens before anything runs; `undefined` when it runs at once. */
export function windowBefore(props: ActionProps<unknown>): ActionWindowKind | undefined {
  if (props.children !== undefined) return "content";
  if (props.ask !== undefined) return "ask";
  return rehearses(props) ? "consequence" : undefined;
}

/** The window of the action open on one subject. */
export function OpenActionWindow<Subject>({
  action,
  subject,
  kind,
  runner,
  meta,
  record,
  onClose,
  onDoneInside,
}: {
  action: RegisteredAction;
  subject: Subject;
  kind: ActionWindowKind;
  runner: ActionRunner<Subject>;
  meta: Meta | null;
  /** Whether the subject is a record: what the asked fields start from. */
  record: boolean;
  onClose: () => void;
  /** Done in its own window: what it changed is to be read again, as after a run. */
  onDoneInside: () => void;
}) {
  const askForm = useAskFormOf();
  const props = action.props.current;
  const words = wordsOf(labelOn(props, subject), props.dialog);
  const done = (answer: unknown) => {
    onClose();
    props.onDone?.(answer, subject);
  };

  if (kind === "content") {
    const window: ActionWindow = {
      subject,
      close: onClose,
      done: (answer) => {
        onDoneInside();
        done(answer);
      },
    };
    return (
      <Dialog open {...words} onClose={onClose}>
        <ActionWindowContext.Provider value={window}>
          {props.children}
        </ActionWindowContext.Provider>
      </Dialog>
    );
  }

  const gesture: ButtonAction<unknown> = {
    run: async (asked) => {
      const outcome = await runner.run(action, subject, asked);
      return outcome.ok ? (outcome.answer ?? null) : undefined;
    },
    rehearse: rehearses(props)
      ? async (asked) => {
          const outcome = await runner.rehearse(action, subject, asked);
          return outcome.ok ? (outcome.answer as Rehearsal | undefined) : undefined;
        }
      : undefined,
    ...runner.runOf(action.id, subject),
    reset: () => runner.settle(action.id, subject),
  };
  if (kind === "ask" && props.ask !== undefined)
    return (
      <AskDialog
        action={gesture}
        form={askForm(props.ask, {
          meta,
          record: record ? (subject as AnyRecord) : undefined,
        })}
        words={words}
        onClose={onClose}
        onDone={done}
      />
    );
  return (
    <ConsequenceDialog
      action={gesture}
      words={words}
      destructive={rehearses(props)}
      onClose={onClose}
      onConfirm={() =>
        void gesture.run().then((answer) => {
          if (answer !== undefined) done(answer);
        })
      }
    />
  );
}
