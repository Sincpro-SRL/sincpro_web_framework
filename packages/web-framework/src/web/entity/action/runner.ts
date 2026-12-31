"use client";

import {
  type Entity,
  type Operation,
  type RetryKeys,
  retryKeys,
  targeted,
} from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { withTargetsOf } from "@sincpro/web-framework/core/edit";
import { asGesture } from "@sincpro/web-framework/core/gesture";
import { recordKeyOf } from "@sincpro/web-framework/core/identity";
import { useGlobalContextIfAny } from "@sincpro/web-framework/react/globalContext";
import type { Rehearsal } from "@sincpro/web-framework/react/useCommand";
import type { ActionProps } from "@sincpro/web-framework/web/entity/action/props";
import type { RegisteredAction } from "@sincpro/web-framework/web/entity/action/registry";
import type { Asked } from "@sincpro/web-framework/web/entity/ActionButton";
import { useRef, useState } from "react";

/** What a scope says of its subjects, for its actions to be run on them. */
export type ActionRunnerOptions<Subject> = {
  /** The scope's name, for an error («EntityList.RowActions»). */
  name: string;
  /** What tells one subject from another: busy and refused are per action AND subject. */
  keyOf: (subject: Subject) => string;
  meta: Meta | null;
  /** Whose records `command` is sent on, and whose fields `ask` reads. */
  entity?: Entity | undefined;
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
    props: ActionProps<unknown>,
    subject: Subject,
    asked: Asked,
    dry: boolean,
  ): Promise<unknown> => {
    const { entity, operation } = commandOf(props, scope);
    if (framework === null)
      throw new Error(`Action "${props.id}" runs a command outside a GlobalContext.`);
    const row = subject as AnyRecord;
    const body = {
      ...(props.body?.(subject) ?? {}),
      ...asked,
      ...(dry ? { dry_run: true } : {}),
    };
    const input = withTargetsOf(
      operation,
      row,
      targeted(entity, operation, recordKeyOf(meta, row), body),
    );
    refuseAimless(props.id, operation, input);
    const retry = retryOf(gestureOf(props.id, subject), dry);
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
    props: ActionProps<unknown>,
    subject: Subject,
    asked: Asked,
    dry: boolean,
  ): unknown => {
    const { run, rehearse } = props;
    if (dry && rehearse !== undefined) return rehearse(subject, asked);
    if (!dry && run !== undefined)
      return asGesture(retryOf(gestureOf(props.id, subject), dry), asked, (gesture) =>
        run(subject, asked, gesture),
      );
    return send(props, subject, asked, dry);
  };

  const perform = async (
    { id, props }: RegisteredAction,
    subject: Subject,
    asked: Asked,
    dry: boolean,
  ): Promise<ActionOutcome> => {
    const gesture = gestureOf(id, subject);
    change(gesture, { busy: true, error: null });
    try {
      const answer = await performed(props.current, subject, asked, dry);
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

/** Refuses an operation that acts on a record nobody named: another entity's Command on this one's
 *  row, with nothing in its body that says whose. The server would be asked about none. */
function refuseAimless(id: string, operation: Operation, input: AnyRecord): void {
  const targets = Object.entries(operation.targets);
  if (targets.length === 0 || targets.some(([, field]) => input[field] !== undefined)) return;
  throw new Error(
    `Action "${id}" sends ${operation.identity}, which acts on ${targets.map(([model]) => model).join(" or ")}: neither the record nor its \`body\` says which.`,
  );
}

/** The operation an action sends, on a record of its scope's entity; an error that says what is
 *  missing. */
function commandOf<Subject>(
  { id, command }: ActionProps<unknown>,
  { name, entity, record }: ActionRunnerOptions<Subject>,
): { entity: Entity; operation: Operation } {
  if (entity === undefined || !record)
    throw new Error(
      `Action "${id}" in ${name} sends a command: only a row or a record has one.`,
    );
  // A method of the client says which operation it calls; a function of one's own is a `run`.
  const operation = typeof command === "function" ? command.operation : command;
  if (operation === undefined)
    throw new Error(
      `Action "${id}" in ${name} has nothing to run: give it a \`run\`, or as its \`command\` a method of a client (clientOf(…)) or an operation of ${entity.key}.`,
    );
  return { entity, operation };
}
