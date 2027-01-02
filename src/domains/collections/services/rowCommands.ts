"use client";

import type { RecordDefinition } from "@sincpro/client-framework";
import type { CommandInput } from "@sincpro/client-framework/contracts";
import { recordKeyOf } from "@sincpro/client-framework/fields";
import { asGesture } from "@sincpro/client-framework/queries";
import { type Collection, useGlobalContext } from "@sincpro/client-framework/react";
import {
  moveRecord,
  type RecordCall,
  type RecordCommands,
  type RecordMove,
  runOnRecord,
} from "@sincpro/client-framework/records";
import { retryKeys } from "@sincpro/client-framework/server";
import { timeZoneNow } from "@sincpro/client-framework/values";
import { type AnyRecord, type Filter, matches, readFilter } from "@sincpro/criteria";
import type { CommandBody } from "@sincpro/web-framework/domains/actions/entrypoints";
import type { RowAction } from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";
import { useCallback, useState } from "react";

/** How what is offered on a row reads, and on which ones. */
type RowOffer<T> = {
  label: string;
  icon: LucideIcon;
  tone?: RowAction["tone"];
  /** Offered only on rows that hold it — a hint, not protection: who answers decides. */
  when?: Filter<T>;
};

/** What the command of a row is asked with. One that needs nothing besides the row may say nothing;
 *  one that needs something, and is not told, does not compile. */
type RowBody<Input, T> =
  Partial<Input> extends Input
    ? { body?: CommandBody<Input, T> }
    : { body: CommandBody<Input, T> };

/**
 * One command offered on a row: the value itself — `due.commands.settle` —, its words, its look,
 * when it is offered and what it is asked with.
 */
export type RowCommand<T, Commands = RecordCommands> = {
  [Name in keyof Commands]: RowOffer<T> & {
    /** One of the commands of the row's record. */
    command: Commands[Name];
  } & RowBody<CommandInput<Commands[Name]>, T>;
}[keyof Commands];

/** What takes a row away or brings it back: «Restaurar» on the ones of a trash. */
export type RowMove<T> = RowOffer<T> & { move: RecordMove };

/** The actions of each row, for `CollectionList rowActions`, and why the last one was refused. */
export type RowCommands<T> = {
  rowActions: (row: T) => readonly RowAction[];
  /** The last refusal, until `reset`. */
  error: unknown;
  reset: () => void;
};

const NO_MOVES: readonly never[] = [];

/** What a row is asked, run on it: told apart from the others by its place in what was offered. */
type Offered<T> = RowOffer<T> & {
  id: string;
  run: (on: { id: string; record: object }, call: RecordCall) => Promise<unknown>;
  input: (row: T) => AnyRecord;
};

/**
 * The commands of a record as the actions of a row: «Confirmar» on each invoice, without opening it.
 *
 * Context: web-ui draws a row's actions (`rowActions`) and knows nothing of what they do; the
 * record knows its commands. This joins them, with the rules a command follows
 * everywhere: run once per gesture with its `Idempotency-Key` (a retry is the same one),
 * the row's action disabled while it runs, and the list read again when it is done — whoever
 * answers says what the row became. `when` is a condition over the row, evaluated the way the
 * structure's hints are (`matches`): «Confirmar» only on drafts.
 *
 * Only commands that can be undone belong on a row. One that destroys is confirmed by its dry
 * run, and that is the record's `CommandButton`, where the consequence has room to be read.
 *
 *     const commands = useRowCommands(collection, due, [
 *       { command: due.commands.settle, label: "Settle", icon: Check,
 *         when: ["state", "=", "open"] },
 *     ]);
 *     <CollectionList collection={collection} rowActions={commands.rowActions} />
 */
export function useRowCommands<T extends object, Commands = RecordCommands>(
  collection: Collection<T>,
  /** Who answers for one of its rows. */
  record: RecordDefinition<T, Commands> | undefined,
  commands: readonly RowCommand<T, Commands>[],
  moves: readonly RowMove<T>[] = NO_MOVES,
): RowCommands<T> {
  const { operations, changes } = useGlobalContext();
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<unknown>(null);
  // One key per row and command, held while it goes unanswered: retrying is the same gesture.
  const [keys] = useState(() => new Map<string, ReturnType<typeof retryKeys>>());
  const { definition, meta, reload } = collection;
  const own = record as RecordDefinition | undefined;

  const run = useCallback(
    async (one: Offered<T>, row: T) => {
      const id = recordKeyOf(meta ?? definition, row);
      const gesture = `${one.id}\u0000${id}`;
      const retry = keys.get(gesture) ?? retryKeys();
      keys.set(gesture, retry);
      setRunning((now) => new Set(now).add(gesture));
      setError(null);
      try {
        await asGesture(retry, one.input(row), (sent) =>
          one.run({ id, record: row }, { operations, changes, ...sent }),
        );
        reload();
      } catch (failure) {
        setError(failure);
      } finally {
        setRunning((now) => {
          const next = new Set(now);
          next.delete(gesture);
          return next;
        });
      }
    },
    [operations, changes, definition, meta, keys, reload],
  );

  const offered: Offered<T>[] =
    own === undefined
      ? []
      : [
          ...(commands as readonly RowCommand<T>[]).map(
            ({ command, body, ...look }, index) => {
              const said = body as CommandBody<AnyRecord, T> | undefined;
              const input = (row: T) =>
                typeof said === "function" ? said(row) : (said ?? {});
              return {
                ...look,
                id: `command-${index}`,
                input,
                run: (on: { id: string; record: object }, call: RecordCall) =>
                  runOnRecord(own, command, on, input(on.record as T), call),
              };
            },
          ),
          ...moves.map(({ move, ...look }) => ({
            ...look,
            id: move,
            input: () => ({ move }),
            run: (on: { id: string; record: object }, call: RecordCall) =>
              moveRecord(own, move, on, call),
          })),
        ];

  const rowActions = (row: T): readonly RowAction[] =>
    offered
      .filter(
        (one) =>
          meta === null ||
          one.when === undefined ||
          matches(row, readFilter(one.when), meta, { timeZone: timeZoneNow() }),
      )
      .map((one) => ({
        id: one.id,
        label: one.label,
        icon: one.icon,
        tone: one.tone,
        disabled: running.has(`${one.id}\u0000${recordKeyOf(meta ?? definition, row)}`),
        onSelect: () => void run(one, row),
      }));

  return { rowActions, error, reset: () => setError(null) };
}
