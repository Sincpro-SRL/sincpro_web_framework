"use client";

import type { Entity, EntityOperations, Operation } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import {
  type BodyOf,
  callFor,
  type CommandAnswer,
  type CommandName,
} from "@sincpro/web-framework/core/command";
import { useFramework } from "@sincpro/web-framework/react/context";
import {
  type BatchOptions,
  type BatchState,
  useBatch,
} from "@sincpro/web-framework/react/useBatch";
import { useCallback } from "react";

export type BatchCommandState<
  R,
  B extends AnyRecord = AnyRecord,
  T extends AnyRecord = AnyRecord,
> = BatchState<R, B, T>;

/**
 * One Command of an entity, run once per record of a selection — «Confirmar» on the invoices
 * ticked, «Aprobar» on every payment a filter shows —, one outcome per record.
 *
 *     const confirm = useBatchCommand(invoices, "confirm");
 *     <Button onPress={() => confirm.run(chosen.selection)}>Confirmar</Button>
 *     <BatchProgress batch={confirm} />      // «2 de 3», then «2 hechos · 1 falló: F-7 — …»
 *
 * Context: `for rec in self` from a screen. The keys come from the selection (`keysOf`: in
 * hand, or read once as references — never more than `limit`); each record is the Command sent
 * through the screens' operations — a use case of its own, traced — with an idempotency key of
 * its own, kept while it goes unanswered (`retryKeys`): a retry after a dropped request is the
 * same confirmation, never a second one. A failure is that record's (`runBatch`); the lists
 * follow every write as they do for one.
 *
 * In order, one at a time, by default: a server is not asked for two hundred writes at once
 * because a person ticked them. `concurrency` changes that.
 *
 * Not here: a batch the server runs in one request («everything matching» as a criteria) —
 * sincpro_framework#185.
 */
export function useBatchCommand<
  T extends AnyRecord,
  R = unknown,
  O extends EntityOperations = EntityOperations,
  N extends CommandName<O> = CommandName<O>,
>(
  entity: Entity<T, O>,
  name: N,
  options: BatchOptions = {},
): BatchCommandState<CommandAnswer<R, O, N>, BodyOf<O, N>, T> {
  const operation: Operation | undefined = entity.operations.commands?.[name];
  if (operation === undefined) throw new Error(`${entity.key} declares no command "${name}"`);
  const { operations } = useFramework();
  const send = useCallback(
    (key: string, body: AnyRecord, idempotencyKey: string) =>
      callFor<CommandAnswer<R, O, N>>(operations, entity, operation, key, body, {
        idempotencyKey,
      }),
    [operations, entity, operation],
  );
  return useBatch(entity, send, options);
}
