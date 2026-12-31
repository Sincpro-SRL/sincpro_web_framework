"use client";

import {
  type Call,
  type Command,
  type RetryKeys,
  retryKeys,
} from "@sincpro/client-framework";
import {
  isMethod,
  type QueryBoundedContext,
  type ResponseOf,
} from "@sincpro/web-framework/core/queries";
import { useRunning } from "@sincpro/web-framework/react/useRunning";
import { useCallback, useState } from "react";

/**
 * What a screen keeps of executing a Command, or an operation, on a gesture.
 *
 * `execute` returns the use case's Response, or `undefined` when it failed — the failure is in
 * `error`, for the screen to say (`explain`, `Refused`); it never throws at the screen. So a use
 * case that returns nothing returns `null`, never `undefined`: a `DELETE` the server answers
 * with 204 resolves `null` through the transport, and a Feature hands that on instead of typing
 * itself `void` — or «done» and «failed» look the same to the screen
 * (Sincpro-SRL/sincpro_client_framework#51).
 */
export type ServiceCommand<CommandType, Answer> = {
  /** With the Command, or with the operation's input — left out when nothing of it is required. */
  execute: (
    ...given: undefined extends CommandType ? [command?: CommandType] : [command: CommandType]
  ) => Promise<Answer | undefined>;
  /** One is on its way. */
  busy: boolean;
  /** The last one's Response, until another starts or `reset`. */
  response: Answer | undefined;
  error: unknown;
  reset: () => void;
};

/** `method` called for one gesture: the same idempotency key while nobody knows whether it ran,
 *  so pressing again after a dropped request is not a second write. */
async function asGesture(
  method: Call<unknown, unknown>,
  input: unknown,
  keys: RetryKeys,
): Promise<unknown> {
  const idempotencyKey = keys.keyFor(input);
  try {
    const answer = await method(input, { idempotencyKey });
    keys.settle(null);
    return answer;
  } catch (failure) {
    keys.settle(failure);
    throw failure;
  }
}

/**
 * An operation or a Command of the application, executed on a gesture — a press, a submit —,
 * never on mount. An operation is its method on the client, given its input; what the
 * application wrote itself is its bounded context and its Command.
 *
 *     const charge = useServiceCommand(paymentsClient.due.charge);
 *     <Button disabled={charge.busy} onPress={() => charge.execute({ due_id, amount })}>Cobrar</Button>
 *     {charge.error ? <Refused error={charge.error} /> : null}
 *
 *     const order = useServiceCommand(shopBoundedContext, CommandOrder);
 *     order.execute(new CommandOrder(id, quantity));
 *
 * Context: all of an application's logic lives in its services (client-framework's `Feature` and
 * `ApplicationService`, reached through their bounded context), traced and reported there; what a
 * screen adds is the state of executing one — busy, the Response, the failure. The class says
 * which Command this is, so the Response is typed by it and executing another is refused; the
 * values are the ones of the moment it is executed. What it changed every screen hears by itself
 * (the operations announce their writes): refetching is never this hook's. An operation carries
 * one idempotency key per gesture, kept while it goes unanswered (`retryKeys`).
 *
 * The last one wins: a Response that arrives after a newer one started is dropped, so a slow
 * first click never overwrites the second. None is aborted — the server may have done it — but
 * its Response does not land on a screen that left.
 */
export function useServiceCommand<Input, Answer>(
  method: Call<Input, Answer>,
): ServiceCommand<Input, Answer>;
export function useServiceCommand<CommandType extends Command<unknown>>(
  boundedContext: QueryBoundedContext,
  command: abstract new (...given: never[]) => CommandType,
): ServiceCommand<CommandType, ResponseOf<CommandType>>;
export function useServiceCommand(
  asked: Call<unknown, unknown> | QueryBoundedContext,
  command?: abstract new (...given: never[]) => Command<unknown>,
): ServiceCommand<unknown, unknown> {
  const [keys] = useState(() => retryKeys());
  const running = useRunning(async (given: unknown): Promise<unknown> => {
    if (isMethod(asked)) return asGesture(asked, given, keys);
    if (command === undefined || !(given instanceof command))
      throw new TypeError(
        `This screen executes ${command?.name ?? "a Command it was not told of"}; it was handed another`,
      );
    return asked.execute(given);
  });
  const { run } = running;
  const execute = useCallback((given?: unknown) => run(given), [run]);
  return {
    execute,
    busy: running.busy,
    response: running.answer,
    error: running.error,
    reset: running.reset,
  };
}
