"use client";

import type { Command } from "@sincpro/client-framework";
import type { QueryBoundedContext, ResponseOf } from "@sincpro/web-framework/core/queries";
import { useRunning } from "@sincpro/web-framework/react/useRunning";
import { useCallback } from "react";

/**
 * What a screen keeps of executing a Command on a gesture.
 *
 * `execute` returns the use case's Response, or `undefined` when it failed — the failure is in
 * `error`, for the screen to say (`explain`, `Refused`); it never throws at the screen. So a use
 * case that returns nothing returns `null`, never `undefined`: a `DELETE` the server answers
 * with 204 resolves `null` through the transport, and a Feature hands that on instead of typing
 * itself `void` — or «done» and «failed» look the same to the screen
 * (Sincpro-SRL/sincpro_client_framework#51).
 */
export type ServiceCommand<CommandType, Answer> = {
  execute: (command: CommandType) => Promise<Answer | undefined>;
  /** One is on its way. */
  busy: boolean;
  /** The last one's Response, until another starts or `reset`. */
  response: Answer | undefined;
  error: unknown;
  reset: () => void;
};

/**
 * A Command of the application executed on a gesture — a press, a submit —, never on mount.
 *
 *     const order = useServiceCommand(shopBoundedContext, CommandOrder);
 *     <Button disabled={order.busy} onPress={() => order.execute(new CommandOrder(id, quantity))}>
 *       Pedir
 *     </Button>
 *     {order.error ? <Refused error={order.error} /> : null}
 *
 * Context: all of an application's logic lives in its services (client-framework's `Feature` and
 * `ApplicationService`, reached through their bounded context), traced and reported there; what a
 * screen adds is the state of executing one — busy, the Response, the failure. The class says
 * which Command this is, so the Response is typed by it and executing another is refused; the
 * values are the ones of the moment it is executed. What it changed every screen hears by itself
 * (the operations announce their writes): refetching is never this hook's.
 *
 * The last one wins: a Response that arrives after a newer one started is dropped, so a slow
 * first click never overwrites the second. None is aborted — the server may have done it — but
 * its Response does not land on a screen that left.
 */
export function useServiceCommand<CommandType extends Command<unknown>>(
  boundedContext: QueryBoundedContext,
  command: abstract new (...given: never[]) => CommandType,
): ServiceCommand<CommandType, ResponseOf<CommandType>> {
  const running = useRunning(async (given: CommandType): Promise<ResponseOf<CommandType>> => {
    if (!(given instanceof command))
      throw new TypeError(
        `This screen executes ${command.name}; it was handed another Command`,
      );
    return (await boundedContext.execute(given)) as ResponseOf<CommandType>;
  });
  const { run } = running;
  const execute = useCallback((given: CommandType) => run(given), [run]);
  return {
    execute,
    busy: running.busy,
    response: running.answer,
    error: running.error,
    reset: running.reset,
  };
}
