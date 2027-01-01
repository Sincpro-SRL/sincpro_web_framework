"use client";

import type { RecordAction } from "@sincpro/client-framework/records";
import type { Meta } from "@sincpro/criteria";
import type { ActionProps } from "@sincpro/web-framework/domains/actions/components/action/props";
import { inDocumentOrder } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { createContext, type RefObject } from "react";

/** One action as its scope keeps it: its latest props, and its mark in the document. */
export type RegisteredAction = {
  id: string;
  props: Readonly<RefObject<ActionProps<unknown>>>;
  marker: RefObject<Element | null>;
  /** The one a module publishes (`defineAction`), when nobody wrote it here. */
  published?: RecordAction | undefined;
};

/** What the scope's root has on screen, for an action to know whether it changed on any of it. */
export type ScopeView = { subjects: readonly unknown[]; meta: Meta | null };

/** The actions written in one scope, as each one registers itself. */
export type ActionRegistry = {
  /** The scope's name, for an error. */
  name: string;
  view: Readonly<RefObject<ScopeView>>;
  /** Two written with one id, or two published, is an error, never a silent overwrite: one written
   *  here takes the place of the published one it is named as. Answers how to leave. */
  register: (action: RegisteredAction) => () => void;
  /** What an action offers changed: the root draws again. */
  changed: () => void;
  subscribe: (listener: () => void) => () => void;
  /** Another number each time something changed. */
  version: () => number;
  get: (id: string) => RegisteredAction | undefined;
  /** In the order they are written, wherever each one is wrapped; what modules publish, after. */
  ordered: () => RegisteredAction[];
};

const inOrder = (actions: Iterable<RegisteredAction>): RegisteredAction[] =>
  [...actions].sort((one, other) =>
    inDocumentOrder(one.marker.current, other.marker.current),
  );

/** The registry of one scope; `view` is what its root has on screen now. */
export function createActionRegistry(
  name: string,
  view: Readonly<RefObject<ScopeView>>,
): ActionRegistry {
  let version = 0;
  const written = new Map<string, RegisteredAction>();
  const published = new Map<string, RegisteredAction>();
  const listeners = new Set<() => void>();
  const changed = () => {
    version += 1;
    listeners.forEach((listener) => listener());
  };
  return {
    name,
    view,
    register(action) {
      const kind = action.published === undefined ? written : published;
      const there = kind.get(action.id);
      if (there !== undefined && there !== action)
        throw new Error(
          `Two actions named "${action.id}" in ${name}: an id is unique in its scope.`,
        );
      kind.set(action.id, action);
      changed();
      return () => {
        if (kind.get(action.id) !== action) return;
        kind.delete(action.id);
        changed();
      };
    },
    changed,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    version: () => version,
    get: (id) => written.get(id) ?? published.get(id),
    ordered: () => [
      ...inOrder(written.values()),
      ...inOrder(published.values()).filter((one) => !written.has(one.id)),
    ],
  };
}

/** The scope an `<Action>` is written in; `null` outside one. */
export const ActionScopeContext = createContext<ActionRegistry | null>(null);
