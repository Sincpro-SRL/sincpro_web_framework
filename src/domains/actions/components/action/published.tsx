"use client";

import type * as client from "@sincpro/client-framework/composition";
import { useSameList } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import type { ActionProps } from "@sincpro/web-framework/domains/actions/components/action/props";
import { useRegisteredAction } from "@sincpro/web-framework/domains/actions/components/action/registered";
import { ActionScopeContext } from "@sincpro/web-framework/domains/actions/components/action/registry";
import type { AskField } from "@sincpro/web-framework/domains/actions/components/ask";
import { Isolated } from "@sincpro/web-framework/domains/common/entrypoints";
import { createContext, type ReactNode, useContext, useMemo } from "react";

/** How the web draws an action a module publishes: the `look` of `defineAction`. What a person is
 *  asked for is what its command takes. */
export type RecordActionLook<Command extends client.ActionCommand = client.ActionCommand> =
  Pick<
    ActionProps<AnyRecord, unknown, readonly AskField[], Command>,
    "icon" | "tucked" | "shortcut" | "ask" | "dialog"
  > & {
    /** On the rows of its entity's lists too — a row draws icons: it needs one. On by default. */
    onRows?: boolean | undefined;
  };

/** An action on a record, as a module of the web publishes it. */
export type RecordAction = client.RecordAction<RecordActionLook>;

/** What a published action is found by: the key of what its records are. */
type PublishedOn = { readonly key: string };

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

/** The actions the modules publish on these records, for a drawing of one's own. */
export function usePublishedActions(on: PublishedOn): readonly RecordAction[] {
  const all = useContext(Published);
  const { key } = on;
  return useMemo(() => all.filter((one) => one.entity.key === key), [all, key]);
}

/**
 * The actions the modules publish on these records, written where `<Action>`s are: a record's
 * screen and an entity's list have them by themselves; a scope of one's own (`useActions`) writes it.
 *
 *     const actions = useActions({ name: "DueCards", children: <PublishedActions on={dueEntity} />, … });
 *
 * Each one alone: one that breaks is reported and is not offered, and the rest are.
 */
export function PublishedActions({
  on,
  onRows = false,
}: {
  /** What the records are: an entity, or anything that has its key. */
  on: PublishedOn;
  /** Drawn as a row's: only those with an icon, which is what a row draws. */
  onRows?: boolean | undefined;
}) {
  return usePublishedActions(on)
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
      `<PublishedActions> is written inside an action scope, and "${action.id}" is in none: CollectionList.RowActions, RecordScreen.Actions, or a component of the application's that holds \`useActions\`.`,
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
