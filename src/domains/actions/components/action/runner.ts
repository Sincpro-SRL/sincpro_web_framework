"use client";

import { defineRecord, type RecordDefinition } from "@sincpro/client-framework";
import { rehearseOnChosen, runOnChosen } from "@sincpro/client-framework/collections";
import type { Rehearsal } from "@sincpro/client-framework/contracts";
import { keyFieldOf, recordKeyOf } from "@sincpro/client-framework/fields";
import { asGesture } from "@sincpro/client-framework/queries";
import type { Collection, ListSelection } from "@sincpro/client-framework/react";
import {
  type CommandOfRecord,
  type RecordCall,
  rehearseOnRecord,
  runOnRecord,
} from "@sincpro/client-framework/records";
import { BATCH_LIMIT, useGlobalContextIfAny } from "@sincpro/client-framework/screens";
import { type RetryKeys, retryKeys } from "@sincpro/client-framework/server";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import type { CommandBody } from "@sincpro/web-framework/domains/actions/components/action/props";
import type { RegisteredAction } from "@sincpro/web-framework/domains/actions/components/action/registry";
import type { Asked } from "@sincpro/web-framework/domains/actions/components/ActionButton";
import { useRef, useState } from "react";

/** What a scope says of its subjects, for its actions to be run on them. */
export type ActionRunnerOptions<Subject> = {
  /** The scope's name, for an error («CollectionList.RowActions»). */
  name: string;
  /** What tells one subject from another: busy and refused are per action AND subject. */
  keyOf: (subject: Subject) => string;
  meta: Meta | null;
  /** Who answers for a record, when the subjects are: what `command` is told when it is over. */
  definition?: RecordDefinition | undefined;
  /** Whether the subject is a record: what `ask` fills from and `command` is run on. */
  record: boolean;
  /** The collection on screen, when the subject is what is chosen of it: `command` is one of its
   *  own, and takes them at once. */
  chosenOf?: Pick<Collection, "definition" | "params"> | undefined;
  /** After an action ran — the list reads again. */
  afterRun?: (() => void) | undefined;
};

/** How an action goes on one subject. */
export type ActionRun = { isRunning: boolean; error: unknown; rehearsal: Rehearsal | null };

const IDLE: ActionRun = { isRunning: false, error: null, rehearsal: null };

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

/** One that has no definition: its rows are of nobody in particular. */
const NOBODY_IN_PARTICULAR = defineRecord({ key: "action" }) as RecordDefinition;

/**
 * Runs the actions of one scope: busy and refused per action AND per subject — a receipt asked on
 * one row does not turn off the others —, a command of the record or a function of the screen's own
 * with the idempotency key of its gesture.
 */
export function useActionRunner<Subject>(
  scope: ActionRunnerOptions<Subject>,
): ActionRunner<Subject> {
  const { keyOf, meta, afterRun, chosenOf, definition = NOBODY_IN_PARTICULAR } = scope;
  const framework = useGlobalContextIfAny();
  const [runs, setRuns] = useState<ReadonlyMap<string, ActionRun>>(() => new Map());
  const keys = useRef(new Map<string, RetryKeys>());

  const gestureOf = (id: string, subject: Subject) => `${id}\u0000${keyOf(subject)}`;
  const change = (gesture: string, to: Partial<ActionRun>) =>
    setRuns((now) => new Map(now).set(gesture, { ...(now.get(gesture) ?? IDLE), ...to }));

  /** The key a run keeps until it is answered. */
  const retryOf = (gesture: string): RetryKeys => {
    const kept = keys.current.get(gesture) ?? retryKeys();
    keys.current.set(gesture, kept);
    return kept;
  };

  /** Runs a command of the collection on what is chosen of it. */
  const sendChosen = (
    { definition: many, params }: NonNullable<typeof chosenOf>,
    command: CommandOfRecord,
    { selection }: ListSelection,
    input: AnyRecord,
    { call, keys, dry }: { call: RecordCall; keys: RetryKeys; dry: boolean },
  ): Promise<unknown> => {
    const identity = keyFieldOf(meta ?? many);
    const own = { ...call, params, meta, identity, limit: BATCH_LIMIT };
    if (dry) return rehearseOnChosen(many, command, selection, input, own);
    return asGesture(keys, { selection, input }, (gesture) =>
      runOnChosen(many, command, selection, input, { ...own, ...gesture }),
    );
  };

  /** Runs the command the action names, on its subject. */
  const send = async (
    action: RegisteredAction,
    subject: Subject,
    asked: Asked,
    dry: boolean,
  ): Promise<unknown> => {
    const record = subject as AnyRecord;
    const { operations, changes } = framework ?? {};
    const call = { operations, changes };
    const keys = retryOf(gestureOf(action.id, subject));
    const { published } = action;
    if (published !== undefined)
      return dry
        ? published.rehearse(record, { ...call, meta, asked })
        : published.run(record, { ...call, meta, asked, keys });
    const command = commandOf(action, scope);
    const body = action.props.current.body as CommandBody<AnyRecord, Subject> | undefined;
    const input = { ...(typeof body === "function" ? body(subject) : body), ...asked };
    if (chosenOf !== undefined)
      return sendChosen(chosenOf, command, subject as ListSelection, input, {
        call,
        keys,
        dry,
      });
    const on = { id: recordKeyOf(meta ?? definition, record), record };
    if (dry) return rehearseOnRecord(definition, command, on, input, call);
    return asGesture(keys, input, (gesture) =>
      runOnRecord(definition, command, on, input, { ...call, ...gesture }),
    );
  };

  /** What the screen runs, or its dry run; the record's command when it says neither. */
  const performed = (
    action: RegisteredAction,
    subject: Subject,
    asked: Asked,
    dry: boolean,
  ): unknown => {
    const { run, rehearse } = action.props.current;
    if (dry && rehearse !== undefined) return rehearse(subject, asked);
    if (!dry && run !== undefined)
      return asGesture(retryOf(gestureOf(action.id, subject)), asked, (gesture) =>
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
    change(gesture, { isRunning: true, error: null, ...(dry ? { rehearsal: null } : {}) });
    try {
      const answer = await performed(action, subject, asked, dry);
      change(
        gesture,
        dry
          ? { isRunning: false, rehearsal: (answer as Rehearsal | undefined) ?? null }
          : { isRunning: false },
      );
      if (!dry) afterRun?.();
      return { ok: true, answer };
    } catch (failure) {
      change(gesture, { isRunning: false, error: failure });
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

/** The command of an action written here, as it is run; an error that says what is missing. */
function commandOf<Subject>(
  { id, props }: RegisteredAction,
  { name, record, chosenOf }: ActionRunnerOptions<Subject>,
): CommandOfRecord {
  if (!record && chosenOf === undefined)
    throw new Error(
      `Action "${id}" in ${name} runs a command: only a row, a record or what is chosen takes one.`,
    );
  const { command } = props.current;
  if (command === undefined)
    throw new Error(
      `Action "${id}" in ${name} has nothing to run: give it a \`run\`, or a \`command\`.`,
    );
  // A method of a client says which operation it calls.
  return "operation" in command ? command.operation : command;
}
