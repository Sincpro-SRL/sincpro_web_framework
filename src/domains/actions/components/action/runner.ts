"use client";

import { type Records, type RetryKeys, retryKeys } from "@sincpro/client-framework";
import type { Rehearsal } from "@sincpro/client-framework/react";
import { useGlobalContextIfAny } from "@sincpro/client-framework/react";
import {
  asGesture,
  defineAction,
  type RecordAction,
} from "@sincpro/client-framework/records";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import type { RegisteredAction } from "@sincpro/web-framework/domains/actions/components/action/registry";
import type { Asked } from "@sincpro/web-framework/domains/actions/components/ActionButton";
import { useRef, useState } from "react";

/** What a scope says of its subjects, for its actions to be run on them. */
export type ActionRunnerOptions<Subject> = {
  /** The scope's name, for an error («EntityList.RowActions»). */
  name: string;
  /** What tells one subject from another: busy and refused are per action AND subject. */
  keyOf: (subject: Subject) => string;
  meta: Meta | null;
  /** Whose records `command` is sent on, and whose fields `ask` reads. */
  entity?: Records | undefined;
  /** Whether the subject is a record of `entity`: what `ask` fills from and `command` targets. */
  record: boolean;
  /** After an action ran — the list reads again. */
  afterRun?: (() => void) | undefined;
};

/** How an action goes on one subject. */
export type ActionRun = { busy: boolean; error: unknown; rehearsal: Rehearsal | null };

const IDLE: ActionRun = { busy: false, error: null, rehearsal: null };

/** How a run ended; what failed is in its `ActionRun`, never thrown. */
export type ActionOutcome = { ok: true; answer: unknown } | { ok: false };

/** Runs a scope's actions, and says how each one goes on each subject. */
export type ActionRunner<Subject> = {
  runOf: (id: string, subject: Subject) => ActionRun;
  run: (action: RegisteredAction, subject: Subject, asked?: Asked) => Promise<ActionOutcome>;
  /** The same, dry: what it would do. */
  rehearse: (
    action: RegisteredAction,
    subject: Subject,
    asked?: Asked,
  ) => Promise<ActionOutcome>;
  /** Forgets a refusal, and what it would have done. */
  settle: (id: string, subject: Subject) => void;
};

/**
 * Runs the actions of one scope: busy and refused per action AND per subject — a receipt asked on
 * one row does not turn off the others —, a Command or a function of the application's own with
 * the idempotency key of its gesture.
 */
export function useActionRunner<Subject>(
  scope: ActionRunnerOptions<Subject>,
): ActionRunner<Subject> {
  const { keyOf, meta, afterRun } = scope;
  const framework = useGlobalContextIfAny();
  const [runs, setRuns] = useState<ReadonlyMap<string, ActionRun>>(() => new Map());
  const keys = useRef(new Map<string, RetryKeys>());

  const gestureOf = (id: string, subject: Subject) => `${id}\u0000${keyOf(subject)}`;
  const change = (gesture: string, to: Partial<ActionRun>) =>
    setRuns((now) => new Map(now).set(gesture, { ...(now.get(gesture) ?? IDLE), ...to }));

  /** The key a real run keeps until it is answered; a dry one touches nothing: one of its own. */
  const retryOf = (gesture: string, dry: boolean): RetryKeys => {
    if (dry) return retryKeys();
    const kept = keys.current.get(gesture) ?? retryKeys();
    keys.current.set(gesture, kept);
    return kept;
  };

  /** Sends the Command the action names, on the subject record. */
  const send = async (
    action: RegisteredAction,
    subject: Subject,
    asked: Asked,
    dry: boolean,
  ): Promise<unknown> => {
    const { operation, inputFor } = action.published ?? writtenHere(action, scope);
    if (framework === null)
      throw new Error(`Action "${action.id}" runs a command outside a GlobalContext.`);
    if (dry && operation.dryRunnable !== true)
      throw new Error(`${operation.identity} does not declare dry-run support`);
    const input = inputFor(
      subject as AnyRecord,
      meta,
      dry ? { ...asked, dry_run: true } : asked,
    );
    if (dry && input["dry_run"] !== true)
      throw new Error(`${operation.identity} lost its dry-run flag`);
    const retry = retryOf(gestureOf(action.id, subject), dry);
    try {
      const answer = await framework.operations.call(operation, input, {
        idempotencyKey: retry.keyFor(input),
      });
      retry.settle(null);
      return answer;
    } catch (failure) {
      retry.settle(failure);
      throw failure;
    }
  };

  /** What the application runs, or its dry run; the entity's Command when it says neither. */
  const performed = (
    action: RegisteredAction,
    subject: Subject,
    asked: Asked,
    dry: boolean,
  ): unknown => {
    const { run, rehearse } = action.props.current;
    if (dry && rehearse !== undefined) return rehearse(subject, asked);
    if (!dry && run !== undefined)
      return asGesture(retryOf(gestureOf(action.id, subject), dry), asked, (gesture) =>
        run(subject, asked, gesture),
      );
    return send(action, subject, asked, dry);
  };

  const perform = async (
    action: RegisteredAction,
    subject: Subject,
    asked: Asked,
    dry: boolean,
  ): Promise<ActionOutcome> => {
    const gesture = gestureOf(action.id, subject);
    change(gesture, { busy: true, error: null, ...(dry ? { rehearsal: null } : {}) });
    try {
      const answer = await performed(action, subject, asked, dry);
      change(
        gesture,
        dry
          ? { busy: false, rehearsal: (answer as Rehearsal | undefined) ?? null }
          : { busy: false },
      );
      if (!dry) afterRun?.();
      return { ok: true, answer };
    } catch (failure) {
      change(gesture, { busy: false, error: failure });
      return { ok: false };
    }
  };

  return {
    runOf: (id, subject) => runs.get(gestureOf(id, subject)) ?? IDLE,
    run: (action, subject, asked = {}) => perform(action, subject, asked, false),
    rehearse: (action, subject, asked = {}) => perform(action, subject, asked, true),
    settle: (id, subject) => change(gestureOf(id, subject), { error: null, rehearsal: null }),
  };
}

/** The action written here with `command`, as the client sends one; an error that says what is
 *  missing. */
function writtenHere<Subject>(
  { id, props }: RegisteredAction,
  { name, entity, record }: ActionRunnerOptions<Subject>,
): RecordAction {
  if (entity === undefined || !record)
    throw new Error(
      `Action "${id}" in ${name} sends a command: only a row or a record has one.`,
    );
  const { command, body } = props.current;
  // A method of the client says which operation it calls; a function of one's own is a `run`.
  const operation = typeof command === "function" ? command.operation : command;
  if (operation === undefined)
    throw new Error(
      `Action "${id}" in ${name} has nothing to run: give it a \`run\`, or as its \`command\` a method of a client (clientOf(…)) or an operation of ${entity.key}.`,
    );
  return defineAction(entity, { id, label: id, command: operation, body });
}
