"use client";

import type { Meta } from "@sincpro/criteria";
import { inDocumentOrder } from "@sincpro/web-framework/web/documentOrder";
import type { ActionProps } from "@sincpro/web-framework/web/entity/action/props";
import { createContext, type RefObject } from "react";

/** One action as its scope keeps it: its latest props, and its mark in the document. */
export type RegisteredAction = {
  id: string;
  props: Readonly<RefObject<ActionProps<unknown>>>;
  marker: RefObject<Element | null>;
};

/** What the scope's root has on screen, for an action to know whether it changed on any of it. */
export type ScopeView = { subjects: readonly unknown[]; meta: Meta | null };

/** The actions written in one scope, as each one registers itself. */
export type ActionRegistry = {
  /** The scope's name, for an error. */
  name: string;
  view: Readonly<RefObject<ScopeView>>;
  /** Two with one id is an error, never a silent overwrite. Answers how to leave. */
  register: (action: RegisteredAction) => () => void;
  /** What an action offers changed: the root draws again. */
  changed: () => void;
  subscribe: (listener: () => void) => () => void;
  /** Another number each time something changed. */
  version: () => number;
  get: (id: string) => RegisteredAction | undefined;
  /** In the order they are written, wherever each one is wrapped. */
  ordered: () => RegisteredAction[];
};

/** The registry of one scope; `view` is what its root has on screen now. */
export function createActionRegistry(
  name: string,
  view: Readonly<RefObject<ScopeView>>,
): ActionRegistry {
  let version = 0;
  const actions = new Map<string, RegisteredAction>();
  const listeners = new Set<() => void>();
  const changed = () => {
    version += 1;
    listeners.forEach((listener) => listener());
  };
  return {
    name,
    view,
    register(action) {
      const there = actions.get(action.id);
      if (there !== undefined && there !== action)
        throw new Error(
          `Two actions named "${action.id}" in ${name}: an id is unique in its scope.`,
        );
      actions.set(action.id, action);
      changed();
      return () => {
        if (actions.get(action.id) !== action) return;
        actions.delete(action.id);
        changed();
      };
    },
    changed,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    version: () => version,
    get: (id) => actions.get(id),
    ordered: () =>
      [...actions.values()].sort((one, other) =>
        inDocumentOrder(one.marker.current, other.marker.current),
      ),
  };
}

/** The scope an `<Action>` is written in; `null` outside one. */
export const ActionScopeContext = createContext<ActionRegistry | null>(null);
