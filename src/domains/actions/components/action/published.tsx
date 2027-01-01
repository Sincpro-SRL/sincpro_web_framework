"use client";

import type { Entity, Records } from "@sincpro/client-framework";
import { useSameList } from "@sincpro/client-framework/react";
import * as client from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import type { ActionProps } from "@sincpro/web-framework/domains/actions/components/action/props";
import { useRegisteredAction } from "@sincpro/web-framework/domains/actions/components/action/registered";
import { ActionScopeContext } from "@sincpro/web-framework/domains/actions/components/action/registry";
import { Isolated } from "@sincpro/web-framework/domains/common/entrypoints";
import { createContext, type ReactNode, useContext, useMemo } from "react";

/** How the web draws an action a module publishes: the `look` of `defineAction`. */
export type RecordActionLook = Pick<
  ActionProps,
  "icon" | "tucked" | "shortcut" | "ask" | "dialog"
> & {
  /** On the rows of its entity's lists too — a row draws icons: it needs one. On by default. */
  onRows?: boolean | undefined;
};

/** An action on the records of an entity, as a module of the web publishes it. */
export type RecordAction = client.RecordAction<RecordActionLook>;

/**
 * An action on a record, written once by the module that knows it: the record's screen, the rows of
 * its lists and ⌘K offer the same one, and execute the same use case.
 *
 *     export const charge = defineAction(dues, {
 *       id: "register.charge",
 *       label: "Charge",
 *       command: registerClient.due.charge,
 *       when: { field: "state", operator: "=", value: "open" },
 *       look: { icon: Coins, ask: ["amount"] },
 *     });
 *     export const register: ApplicationModule = { name: "register", actions: [charge] };
 *
 * It is the client's `defineAction`, whose `look` is the web's. One a screen writes itself with the
 * same `id` — `<Action id="register.charge" …>` — takes its place there.
 */
export const defineAction: <Record extends AnyRecord>(
  entity: Records<Record>,
  spec: client.RecordActionSpec<Record, RecordActionLook>,
) => RecordAction = client.defineAction;

const NONE: readonly RecordAction[] = [];
const Published = createContext<readonly RecordAction[]>(NONE);

/**
 * The actions modules publish, for the screens under it — with those a provider above gave.
 * `UserWorkspace` mounts it with its modules'; a page of the application's own writes it:
 *
 *     <PublishedActionsProvider actions={joinedModules(modules).actions}>
 *       <RecordScreen entity={dues} />
 *     </PublishedActionsProvider>
 */
export function PublishedActionsProvider({
  actions,
  children,
}: {
  actions: readonly client.RecordAction[];
  children?: ReactNode;
}) {
  const above = useContext(Published);
  const own = useSameList(actions);
  const all = useMemo(
    // What a module says of the look is the web's where the web draws it.
    () => [...new Set([...above, ...(own as readonly RecordAction[])])],
    [above, own],
  );
  return <Published.Provider value={all}>{children}</Published.Provider>;
}

/** The actions the modules publish on an entity's records, for a drawing of one's own. */
export function usePublishedActions(entity: Pick<Entity, "key">): readonly RecordAction[] {
  const all = useContext(Published);
  const { key } = entity;
  return useMemo(() => all.filter((one) => one.entity.key === key), [all, key]);
}

/**
 * The actions the modules publish on an entity's records, written where `<Action>`s are: a record's
 * screen and a list have them by themselves; a scope of one's own (`useActions`) writes it.
 *
 *     const actions = useActions({ name: "DueCards", children: <PublishedActions entity={dues} />, … });
 *
 * Each one alone: one that breaks is reported and is not offered, and the rest are.
 */
export function PublishedActions({
  entity,
  onRows = false,
}: {
  entity: Pick<Entity, "key">;
  /** Drawn as a row's: only those with an icon, which is what a row draws. */
  onRows?: boolean | undefined;
}) {
  return usePublishedActions(entity)
    .filter(({ look }) => !onRows || (look?.icon !== undefined && look.onRows !== false))
    .map((action) => (
      <Isolated key={action.id} id={action.id} fallback={null}>
        <PublishedAction action={action} />
      </Isolated>
    ));
}

function PublishedAction({ action }: { action: RecordAction }) {
  const scope = useContext(ActionScopeContext);
  if (scope === null)
    throw new Error(
      `<PublishedActions> is written inside an action scope, and "${action.id}" is in none: EntityList.RowActions, RecordScreen.Actions, or a component of the application's that holds \`useActions\`.`,
    );
  const { look, primary, destructive, hint, operation } = action;
  return useRegisteredAction(
    scope,
    {
      ...look,
      id: action.id,
      label: (record) => action.labelOn(record as AnyRecord),
      when: (record) => action.isOfferedOn(record as AnyRecord, scope.view.current.meta),
      disabled: (record) => action.isDisabledOn(record as AnyRecord),
      primary,
      danger: destructive,
      destructive,
      hint,
      command: operation,
    },
    action,
  );
}
