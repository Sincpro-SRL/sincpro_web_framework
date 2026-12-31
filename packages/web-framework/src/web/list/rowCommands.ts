"use client";

import {
  type EntityOperations,
  retryKeys,
  targeted,
  timeZoneNow,
} from "@sincpro/client-framework";
import { type AnyRecord, type Expression, matches } from "@sincpro/criteria";
import type { BodyOf, CommandName } from "@sincpro/web-framework/core/command";
import { withTargetsOf } from "@sincpro/web-framework/core/edit";
import { recordKeyOf } from "@sincpro/web-framework/core/identity";
import { useGlobalContext } from "@sincpro/web-framework/react/globalContext";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import type { RowAction } from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";
import { useCallback, useState } from "react";

/**
 * One Command offered on a row: its words, its look, when it is offered and what it is sent
 * with.
 */
export type RowCommand<T, Operations extends EntityOperations = EntityOperations> = {
  [Name in CommandName<Operations>]: {
    /** A Command the entity declares (`entity({ commands })`); a typed entity, only its own. */
    command: Name;
    label: string;
    icon: LucideIcon;
    tone?: RowAction["tone"];
    /** Offered only on rows that hold it — a hint, not protection: the server decides. */
    when?: Expression<T>;
    /** What the Command is sent with — checked against its operation's input. Without it, an
     *  empty body: the row's key goes where the operation names it. */
    body?: (row: T) => BodyOf<Operations, Name>;
  };
}[CommandName<Operations>];

/** The row action of the trash (`trashOf`): the entity's `restore`, run from the row. */
export const RESTORE = "restore";

/** The actions of each row, for `EntityList rowActions`, and why the last one was refused. */
export type RowCommands<T> = {
  rowActions: (row: T) => readonly RowAction[];
  /** The last refusal, until `dismiss`. */
  error: unknown;
  dismiss: () => void;
};

/**
 * An entity's Commands as the actions of a row: «Confirmar» on each invoice, without opening it.
 *
 * Context: web-ui draws a row's actions (`rowActions`) and knows nothing of what they do; the
 * entity knows its Commands and their routes. This joins them, with the rules a Command keeps
 * everywhere: sent once per gesture with its `Idempotency-Key` (a retry is the same Command),
 * the row's action disabled while it runs, and the list read again when it is done — the server
 * says what the row became. `when` is a condition over the row, evaluated the way the server's
 * hints are (`matches`): «Confirmar» only on drafts.
 *
 * Only Commands that can be undone belong on a row. One that destroys is confirmed by its dry
 * run, and that is the record's `CommandButton`, where the consequence has room to be read.
 *
 *     const commands = useRowCommands(listing, [
 *       { command: "confirmar", label: "Confirmar", icon: Check,
 *         when: { field: "state", operator: "=", value: "draft" } },
 *     ]);
 *     <EntityList listing={listing} rowActions={commands.rowActions} />
 */
export function useRowCommands<
  T extends AnyRecord,
  Operations extends EntityOperations = EntityOperations,
>(
  listing: Listing<T, Operations>,
  commands: readonly RowCommand<T, Operations>[],
): RowCommands<T> {
  const { operations } = useGlobalContext();
  const [running, setRunning] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<unknown>(null);
  // One key per row and Command, kept while it goes unanswered: retrying is the same gesture.
  const [keys] = useState(() => new Map<string, ReturnType<typeof retryKeys>>());
  const { entity, meta } = listing;

  const run = useCallback(
    async (one: RowCommand<T>, row: T) => {
      // «Restore» on a row of the trash runs the entity's own `restore` (`trashOf`), unless the
      // entity declares a Command of that name.
      const operation =
        entity.operations.commands?.[one.command] ??
        (one.command === RESTORE ? entity.operations.restore : undefined);
      if (operation === undefined)
        throw new Error(`${entity.key} declares no command "${one.command}"`);
      const id = recordKeyOf(meta, row);
      const gesture = `${one.command}\u0000${id}`;
      const retry = keys.get(gesture) ?? retryKeys();
      keys.set(gesture, retry);
      // The row's id where the operation names its record; what else it names (`tenant_id`)
      // is the row's, unless the body says it.
      const body = withTargetsOf(
        operation,
        row,
        targeted(entity, operation, id, one.body?.(row) ?? {}),
      );
      setRunning((now) => new Set(now).add(gesture));
      setError(null);
      try {
        await operations.call(operation, body, { idempotencyKey: retry.keyFor(body) });
        retry.settle(null);
        listing.reload();
      } catch (failure) {
        retry.settle(failure);
        setError(failure);
      } finally {
        setRunning((now) => {
          const next = new Set(now);
          next.delete(gesture);
          return next;
        });
      }
    },
    [operations, entity, meta, keys, listing],
  );

  const rowActions = (row: T): readonly RowAction[] =>
    commands
      .filter(
        (one) =>
          meta === null ||
          one.when === undefined ||
          matches(row, one.when, meta, { timeZone: timeZoneNow() }),
      )
      .map((one) => ({
        id: one.command,
        label: one.label,
        icon: one.icon,
        tone: one.tone,
        disabled: running.has(`${one.command}\u0000${recordKeyOf(meta, row)}`),
        onSelect: () => void run(one, row),
      }));

  return { rowActions, error, dismiss: () => setError(null) };
}
