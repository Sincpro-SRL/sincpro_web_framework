import type { Entity } from "@sincpro/client-framework";
import * as client from "@sincpro/client-framework/composition";
import type {
  RecordAction,
  RecordActionLook,
} from "@sincpro/web-framework/domains/actions/entrypoints";

/**
 * An action on a record, written once by the module that knows it: the record's screen, the rows of
 * its lists and ⌘K offer the same one, and run the same command.
 *
 *     export const charge = defineAction(dueEntity, {
 *       id: "register.charge",
 *       label: "Charge",
 *       command: (due, { amount }, call) => register.execute(new ChargeDue(due.id, amount), call),
 *       when: ["state", "=", "open"],
 *       look: { icon: Coins, ask: ["amount"] },
 *     });
 *     export const register: ApplicationModule = { name: "register", actions: [charge] };
 *
 * It is the client's `defineAction`, whose `look` is the web's. One a screen writes itself with the
 * same `id` — `<Action id="register.charge" …>` — takes its place there.
 */
export const defineAction: <
  Record extends object,
  Command extends client.ActionCommand<Record> = client.ActionCommand<Record>,
>(
  entity: Entity<Record>,
  spec: client.RecordActionSpec<Record, RecordActionLook<Command>, Command>,
) => RecordAction = client.defineAction;
