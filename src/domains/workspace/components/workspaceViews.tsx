"use client";

import { useGlobalContext } from "@sincpro/client-framework/react";
import { useSameList } from "@sincpro/client-framework/screens";
import type { Registry, ViewSpec } from "@sincpro/web-composer";
import { createRegistry } from "@sincpro/web-composer/domain";
import {
  actionsIn,
  createViewActions,
  type ViewActions,
  ViewActionsContext,
} from "@sincpro/web-framework/domains/views/entrypoints/internal";
import { printed } from "@sincpro/web-framework/domains/workspace/components/printed";
import {
  type ModuleView,
  workspaceViewsOf,
} from "@sincpro/web-framework/domains/workspace/domain/applicationModules";
import {
  searchedIn,
  type WorkspaceAnswers,
} from "@sincpro/web-framework/domains/workspace/services/viewSearch";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

/** What the views of one workspace share: who answers their searches, and what their screens offer in
 *  ⌘K. */
type Shared = { answers: WorkspaceAnswers; screens: ViewActions };

/** What the views of a registry share: composer's registry has no place for it. */
const SHARED = new WeakMap<Registry, Shared>();

const Views = createContext<Registry | null>(null);

/** The views the workspace around holds; `null` outside one. */
export const useViewsAround = (): Registry | null => useContext(Views);

/**
 * The views of a workspace, for the `Composer` that opens them and the `WorkspaceViewsProvider` around
 * it. In ⌘K each one is searched by who answers this workspace, and offers what its screen does to what
 * it shows; Ctrl+P prints the one the person is on.
 *
 *     const VIEWS = [entityView(dueEntity, { name: "Dues" }), settingsView];
 *
 *     function Shell() {
 *       const workspace = useWorkspace();
 *       const registry = useWorkspaceViews(VIEWS);
 *       return (
 *         <WorkspaceViewsProvider value={registry}>
 *           <Composer workspace={workspace} registry={registry} skin={webUiSkin} />
 *         </WorkspaceViewsProvider>
 *       );
 *     }
 *
 * Context: two workspaces may be on one page, each with its own server, so each has its own of the same
 * views. And it has ONE of each for as long as it is mounted: the composer keeps a screen by its view,
 * and another one would draw it from nothing.
 */
export function useWorkspaceViews(given: readonly ModuleView[]): Registry {
  const views = useSameList(given);
  const [{ shared, ownView }] = useState(() => {
    const shared: Shared = {
      answers: { metas: null, operations: null },
      screens: createViewActions(),
    };
    const made = new WeakMap<ViewSpec, ViewSpec>();
    const ownView = (view: ViewSpec): ViewSpec => {
      const own =
        made.get(view) ??
        printed(actionsIn(searchedIn(view, shared.answers), shared.screens));
      made.set(view, own);
      return own;
    };
    return { shared, ownView };
  });
  return useMemo(() => {
    const registry = createRegistry(workspaceViewsOf(views).map(ownView));
    SHARED.set(registry, shared);
    return registry;
  }, [views, ownView, shared]);
}

/**
 * The views the mounted workspace holds, for what is drawn in them: `useWorkspaceViews`, or a registry
 * of composer's own.
 *
 * Context: «Buscar más…» over a named list chooses in the list's own view (`listView`) when the
 * workspace has one, and in the entity's list when it does not — a reference to a kind nobody
 * registered opens nothing. Only the registry knows which; the views read it, nothing writes it.
 */
export function WorkspaceViewsProvider({
  value,
  children,
}: {
  value: Registry;
  children: ReactNode;
}) {
  const shared = SHARED.get(value);
  return (
    <Views.Provider value={value}>
      {shared === undefined ? (
        children
      ) : (
        <ViewActionsContext.Provider value={shared.screens}>
          <AnswersOf answers={shared.answers} />
          {children}
        </ViewActionsContext.Provider>
      )}
    </Views.Provider>
  );
}

/** Hands the searches of its views, which run outside React, the models and who answers now. */
function AnswersOf({ answers }: { answers: WorkspaceAnswers }) {
  const { metas, operations } = useGlobalContext();
  useEffect(() => {
    Object.assign(answers, { metas, operations });
  }, [answers, metas, operations]);
  return null;
}
