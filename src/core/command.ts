import {
  type Entity,
  type Operation,
  type OperationOptions,
  type OperationTransport,
  targeted,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";

/** What an operation takes, as its contract types it. */
export type InputOf<O> =
  O extends Operation<infer I, unknown> ? Exclude<I, undefined> : AnyRecord;

/** What an operation answers, as its contract types it. */
export type AnswerOf<O> = O extends Operation<unknown, infer A> ? A : unknown;

/**
 * An operation of an entity called for one record — what a button runs once (`useCommand`) and a
 * batch once per record (`useBatchCommand`): the record's id where the operation names it
 * (`targeted`), beside what the person gave.
 *
 *     await callFor(operations, invoices, invoices.operations.commands.confirm, "F-7", {}, { idempotencyKey })
 *
 * The idempotency key is the caller's: one per gesture and record, kept while it goes unanswered
 * (`retryKeys`).
 */
export function callFor<A>(
  transport: OperationTransport,
  entity: Pick<Entity, "model">,
  operation: Operation,
  id: string | undefined,
  input: AnyRecord,
  options: OperationOptions = {},
): Promise<A> {
  return transport.call<A>(operation, targeted(entity, operation, id, input), options);
}

/** An entity's Commands by name, as its operations declare them. */
export type CommandsOf<O> = O extends { readonly commands?: infer C }
  ? NonNullable<C>
  : never;

/** The names of an entity's Commands. */
export type CommandName<O> = keyof CommandsOf<O> & string;

/**
 * What a screen gives a Command of an entity: its input, each field optional — the record's key
 * is put where the operation names it (`targeted`), and the server says what is missing.
 */
export type BodyOf<O, N> = N extends keyof CommandsOf<O>
  ? Partial<InputOf<CommandsOf<O>[N]>>
  : AnyRecord;

/** What a Command answers: `R` when the screen writes it, else what its operation answers. */
export type CommandAnswer<R, O, N> = unknown extends R
  ? N extends keyof CommandsOf<O>
    ? AnswerOf<CommandsOf<O>[N]>
    : unknown
  : R;
