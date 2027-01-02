"use client";

import { useLatest } from "@sincpro/client-framework/screens";
import type { Action, ResourceRef, ViewSpec, WorkspaceApi } from "@sincpro/web-composer";
import { sameRef } from "@sincpro/web-composer/domain";
import { redefinedView } from "@sincpro/web-framework/domains/views/domain/redefinedView";
import type { DockAction } from "@sincpro/web-ui";
import { createContext, useContext, useEffect } from "react";

/**
 * What the screens of a workspace offer on what each one shows, for ⌘K: it asks outside React, by
 * the reference of the view the person is on.
 *
 * Context: ⌘K opened and found, and what could be done to the record on screen was only in its
 * dock. Offered here it is the same action: pressed in the search, it runs in its screen — the
 * window that asks, what it would do, the refusal.
 */
export type ViewActions = {
  /** The screen of `ref` offers what `offered` answers at the time. Answers how to take it back. */
  offer: (ref: ResourceRef, offered: () => readonly DockAction[]) => () => void;
  /** What may be done now to what `ref` shows. */
  on: (ref: ResourceRef) => readonly Action[];
};

/** A dock's actions as the search lists them: its sub-actions by their whole name, whose each one
 *  is when the screen shows several records, and none that cannot be pressed now. */
function searchedOf(actions: readonly DockAction[]): Action[] {
  return actions
    .filter((one) => one.disabled !== true)
    .flatMap(({ id, label, icon, shortcut, group, items, onSelect }) => {
      if (items !== undefined)
        return searchedOf(items).map((one) => ({
          ...one,
          id: `${id}/${one.id}`,
          label: `${label}: ${one.label}`,
        }));
      const whose = typeof group === "object" ? group.label : group;
      return [
        {
          id,
          label: whose === undefined ? label : `${label} · ${whose}`,
          icon,
          shortcut,
          run: () => onSelect?.(),
        },
      ];
    });
}

export function createViewActions(): ViewActions {
  const screens = new Set<{ ref: ResourceRef; offered: () => readonly DockAction[] }>();
  return {
    offer(ref, offered) {
      const screen = { ref, offered };
      screens.add(screen);
      return () => void screens.delete(screen);
    },
    on(ref) {
      // The same record in two places: whichever was opened last answers.
      const screen = [...screens].findLast((one) => sameRef(one.ref, ref));
      return screen === undefined ? [] : searchedOf(screen.offered());
    },
  };
}

/** `spec`, whose actions in ⌘K are its own and what its screen offers; of one `id`, its own. */
export function actionsIn(spec: ViewSpec, screens: ViewActions): ViewSpec {
  return redefinedView(spec, {
    actions: (ref: ResourceRef) => {
      const own = spec.actions?.(ref) ?? [];
      const named = new Set(own.map((one) => one.id));
      return [...own, ...screens.on(ref).filter((one) => !named.has(one.id))];
    },
  });
}

/** The actions of the workspace around; `null` on a page of the application's own: it has no ⌘K. */
export const ViewActionsContext = createContext<ViewActions | null>(null);

const NOTHING: readonly DockAction[] = [];

/** Offers in ⌘K what the dock of this view offers: nothing while something is typed — the dock
 *  only saves or discards then. */
export function useOfferedInSearch(
  api: Pick<WorkspaceApi, "self"> | undefined,
  { docked, isTyped }: { docked: readonly DockAction[]; isTyped: boolean },
): void {
  const screens = useContext(ViewActionsContext);
  const latest = useLatest(isTyped ? NOTHING : docked);
  const self = api?.self;
  useEffect(
    () => (self === undefined ? undefined : screens?.offer(self, () => latest.current)),
    [screens, self, latest],
  );
}
