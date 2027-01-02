"use client";

import type { Entity, OperationTransport } from "@sincpro/client-framework";
import { joinedModules } from "@sincpro/client-framework/composition";
import { processContext } from "@sincpro/client-framework/context";
import { boundedContextOperations } from "@sincpro/client-framework/core";
import type { DateStyle } from "@sincpro/client-framework/fields";
import { reportError } from "@sincpro/client-framework/observability";
import {
  type CachedOperations,
  cachedOperations,
  type CacheOptions,
} from "@sincpro/client-framework/queries";
import { GlobalContext, type GlobalContextProps } from "@sincpro/client-framework/react";
import {
  AdditionsProvider,
  type GlobalContextValue,
  ModelDefinitions,
  useGlobalContextIfAny,
  useSameList,
} from "@sincpro/client-framework/screens";
import { type ChangeFeed, processChanges } from "@sincpro/client-framework/server";
import type { Meta } from "@sincpro/criteria";
import {
  Composer,
  type ComposerSkin,
  installComposerCopy,
  type OnViewError,
  type ResourceRef,
  SPANISH_COMPOSER_COPY,
  useWorkspace,
  type ViewSpec,
  type WorkspaceStore,
} from "@sincpro/web-composer";
import { createRegistry, formatRef } from "@sincpro/web-composer/domain";
import { PublishedActionsProvider } from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
  SPANISH_FRAMEWORK_COPY_TU,
} from "@sincpro/web-framework/domains/common/entrypoints";
import { useSearchRecords } from "@sincpro/web-framework/domains/relations/entrypoints";
import {
  actionsIn,
  createViewActions,
  useWindowPhone,
  ViewActionsContext,
} from "@sincpro/web-framework/domains/views/entrypoints/internal";
import {
  WorkspaceSearch,
  WorkspaceViewsProvider,
} from "@sincpro/web-framework/domains/workspace/components/entityView";
import { printed } from "@sincpro/web-framework/domains/workspace/components/printed";
import { WorkspaceShortcuts } from "@sincpro/web-framework/domains/workspace/components/shortcuts";
import { webUiSkin } from "@sincpro/web-framework/domains/workspace/components/skin";
import {
  type ApplicationModule,
  type ModuleView,
  workspaceViewsOf,
} from "@sincpro/web-framework/domains/workspace/domain/applicationModules";
import {
  searchedIn,
  type WorkspaceAnswers,
} from "@sincpro/web-framework/domains/workspace/services/viewSearch";
import {
  installCopy,
  SearchProvider,
  type ShortcutGroup,
  SPANISH_COPY,
  SPANISH_COPY_TU,
  ToastProvider,
  useSearchSettings,
} from "@sincpro/web-ui";
import { type ReactNode, useEffect, useMemo, useState } from "react";

/**
 * The framework's search of a relation's records for every web-ui bar and builder below — a
 * screen's own `SearchBar` included —, unless the application put its own around the app.
 * Inside the `GlobalContext`: it searches through the screens' operations.
 */
function FrameworkSearch({ children }: { children: ReactNode }) {
  const framework = useSearchRecords();
  const outer = useSearchSettings();
  return (
    <SearchProvider searchRecords={outer.searchRecords ?? framework}>
      {children}
    </SearchProvider>
  );
}

/** A view that broke while drawing, told to the process's error reporter: `view <ref>`. */
const reportViewError: OnViewError = (error, { resource }) =>
  reportError(error, `view ${formatRef(resource)}`);

const NO_VIEWS: readonly ViewSpec[] = [];
const NO_MODULES: readonly ApplicationModule[] = [];

/** What a workspace that brings its own operations takes from the `GlobalContext` around it: how
 *  the business reads and writes its values, and the ports of the application. */
function settingsOf(around: GlobalContextValue) {
  const { transport, currency, region, timeZone, uploads, savedViews, notices } = around;
  return { transport, currency, region, timeZone, uploads, savedViews, notices };
}

/**
 * What a `<UserWorkspace>` takes: everything a `GlobalContext` does, and what the workspace is made
 * of.
 */
export type UserWorkspaceProps = Omit<
  GlobalContextProps,
  "operations" | "language" | "children" | "metas" | "entities" | "dateStyle" | "changes"
> & {
  /** Who carries a server's operations for its screens. Without them, the bounded contexts of its
   *  modules; with neither, the `GlobalContext` around it — one for every face of a product. An
   *  application whose entities are answered by its own use cases needs none of the three. */
  operations?: OperationTransport;
  /**
   * What the workspace is made of, one value per area: its views, its entities and their models,
   * its events, and what it adds to the others' screens. The list may change while the
   * application runs — another plan, another role —: a module added is there whole, and the
   * screens that are open keep what was typed.
   */
  modules?: readonly ApplicationModule[];
  /** The views of no module, before theirs — `entityView(…)`, `screenView(…)`. */
  views?: readonly ViewSpec[];
  /** The application's entities, beside its modules': a form draws a many2one of any of them
   *  without being told. */
  entities?: readonly Entity[];
  /** What opens first: a list, usually — `invoices.ref()`. */
  start?: ResourceRef;
  /** The interface's language: web-ui's, the composer's and the framework's words. Without it,
   *  the one of the `GlobalContext` around, else Spanish. */
  language?: "es" | "en";
  /**
   * How the Spanish addresses the person: `vos` («Elegí», «podés») — the default —, or `tú`
   * («Elige», «puedes»), what most of the region writes. Web-ui's and the framework's tables in
   * the same voice: two voices on one screen read as two authors. The composer's Spanish never
   * addresses the person, so it has one table.
   */
  voice?: "vos" | "tú";
  /** Definitions known before any request, by entity key, over its modules'. */
  metas?: Readonly<Record<string, Meta>>;
  /** Drawn when nothing is open. */
  empty?: ReactNode;
  /** How the workspace looks. web-ui's by default (`webUiSkin`); any piece can be replaced. */
  skin?: ComposerSkin;
  /**
   * Repeated reads served from memory — the list gone back to, the record reopened — and
   * forgotten the moment a write touches their entity (`cachedOperations`). 30 s by default;
   * `false` asks the server every time.
   */
  cache?: CacheOptions | false;
  /** How dates are written. Without it, numeric — «16/11/2026» — and the month in words on a
   *  phone, where a word reads better than a column of digits. */
  dateStyle?: DateStyle;
  /** The workspace, when the app needs to reach it (a menu of its bar): composer's
   *  `useWorkspace()`. Without it, the app keeps one of its own. */
  workspace?: WorkspaceStore;
  /** The application's bar, above the workspace and inside the providers: its menus may read
   *  the framework (`useGlobalContext`) and open views through `workspace`. */
  bar?: ReactNode;
  /**
   * Told when a view breaks while drawing. By default it reaches the process's error reporter
   * (`reportError`, @sincpro/client-framework) — the one the use cases report to — as
   * `view <ref>`; without a reporter configured, nothing is sent.
   */
  onViewError?: OnViewError;
  /**
   * Where writes are announced — the process's (`processChanges`, @sincpro/client-framework),
   * which every operation adapter of the framework writes to, whoever sends: a screen, or a use case's
   * generated client. The cache forgets what each write touches, and the screens read it again.
   */
  changes?: ChangeFeed;
  /** The application's own keys, listed with the screen's and the workspace's when «?» is pressed
   *  — saying one binds nothing: that is web-ui's `Shortcut`. `false`: no such list. */
  shortcuts?: readonly ShortcutGroup[] | false;
};

/**
 * The application context in one place: who answers (the operations), in which language, which
 * model definitions are already known, the toasts, and the workspace with its views, ⌘K and
 * shortcuts — which «?» lists.
 *
 * Context: forge's `main.tsx` + `console.tsx` installed three copy tables, a toast provider, a
 * context of its own and a composer by hand. This is that, once. It is a convenience, not the
 * only door: everything it mounts is exported, and an app with its own shell mounts them itself.
 * What it does NOT own: the session (the app builds the operations with its headers) and what the
 * application bar says. The bar is the app's (`bar`), drawn above the workspace inside every
 * provider; a menu in it opens views through the workspace the app holds (`workspace`, from
 * composer's `useWorkspace()`) — a workspace owned in here could not be reached from outside.
 *
 *     const workspace = useWorkspace();
 *     <UserWorkspace workspace={workspace} bar={<Menu onOpen={(ref) => workspace.push(ref)} />} … />
 *
 * Inside a product with several faces it is ONE of them: without `operations` it joins the
 * `GlobalContext` around it — its operations and cache, its context, its zone and currency —
 * and brings only what is its own: its entities, the definitions of their models and their facts
 * (`ModelDefinitions`). What configures a provider (`timeZone`, `currency`, `uploads`,
 * `savedViews`, `notices`…) and the `cache` over it are then the provider's: said once.
 *
 *     <GlobalContext operations={operations} timeZone="America/La_Paz" currency="BOB">
 *       <Site />
 *       <UserWorkspace modules={[members, billing]} />
 *     </GlobalContext>
 */
export function UserWorkspace({
  operations: givenOperations,
  modules = NO_MODULES,
  views = NO_VIEWS,
  start,
  language: asked,
  voice = "vos",
  metas,
  entities,
  events,
  people,
  empty,
  skin = webUiSkin,
  cache = {},
  dateStyle,
  workspace: given,
  bar,
  onViewError = reportViewError,
  changes = processChanges,
  shortcuts,
  // What the provider reads and the workspace does not: handed on whole, so whatever it takes
  // next is taken here too.
  ...settings
}: UserWorkspaceProps) {
  const around = useGlobalContextIfAny();
  const language = asked ?? (around?.locale === "en" ? "en" : "es");
  // Installed once, before anything draws: the three tables are module state of their packages.
  useState(() => {
    if (language === "es") {
      installCopy(voice === "tú" ? SPANISH_COPY_TU : SPANISH_COPY);
      installComposerCopy(SPANISH_COMPOSER_COPY);
      installFrameworkCopy(
        voice === "tú" ? SPANISH_FRAMEWORK_COPY_TU : SPANISH_FRAMEWORK_COPY,
      );
    }
    return null;
  });
  const brought = useSameList(modules);
  const joined = useMemo(() => joinedModules<ModuleView>(brought), [brought]);
  const boundedContexts = useSameList(joined.boundedContexts);
  const operations = useMemo(
    () =>
      givenOperations ??
      (boundedContexts.length === 0
        ? undefined
        : boundedContextOperations(...boundedContexts)),
    [givenOperations, boundedContexts],
  );
  const cached = useMemo(
    () =>
      operations === undefined || cache === false
        ? operations
        : cachedOperations(operations, cache),
    // The options are read once: a cache that changes shape mid-session forgets everything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [operations],
  );
  // What was read in one company is not the other's, and what anyone wrote is no longer what was
  // read: a change of context forgets every answer, a write what it touched — whoever wrote it, a
  // use case's client as much as a screen — before the screens read again.
  useEffect(() => {
    if (cached === undefined || cache === false) return;
    const forgetting = cached as CachedOperations;
    const unwatch = processContext.watch(() => forgetting.invalidate());
    const unfollow = changes.follow((change) => forgetting.changed(change));
    return () => {
      unwatch();
      unfollow();
    };
    // The cache is read once, as `cached` is.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cached, changes]);
  const phone = useWindowPhone();
  const own = useWorkspace();
  const workspace = given ?? own;
  // Each view as this workspace searches, acts on and prints it, one for as long as it is mounted:
  // the composer keeps a view's screen by its spec, and another one would draw it from nothing.
  const [{ answers, screens, ownView }] = useState(() => {
    const answers: WorkspaceAnswers = { metas: null, operations: null };
    const screens = createViewActions();
    const made = new WeakMap<ViewSpec, ViewSpec>();
    const ownView = (spec: ViewSpec): ViewSpec => {
      const kept = made.get(spec) ?? printed(actionsIn(searchedIn(spec, answers), screens));
      made.set(spec, kept);
      return kept;
    };
    return { answers, screens, ownView };
  });
  const registry = useMemo(
    () => createRegistry([...views, ...workspaceViewsOf(joined.views)].map(ownView)),
    [views, joined, ownView],
  );
  const known = useMemo(
    () => ({
      entities: [...new Set([...(entities ?? []), ...joined.entities])],
      metas: { ...joined.metas, ...metas },
      events: { ...joined.events, ...events },
    }),
    [entities, metas, events, joined],
  );
  useEffect(() => {
    if (start !== undefined) workspace.push(start);
    // The first screen only: a re-render must not push it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace]);

  const shell = (
    <AdditionsProvider additions={joined.additions}>
      <PublishedActionsProvider actions={joined.actions}>
        <FrameworkSearch>
          <WorkspaceSearch answers={answers} />
          {shortcuts === false ? null : (
            <WorkspaceShortcuts workspace={workspace} groups={shortcuts} />
          )}
          <ToastProvider>
            <div className="flex h-dvh min-h-0 flex-col bg-ground">
              {bar}
              <div className="flex min-h-0 flex-1 flex-col">
                <WorkspaceViewsProvider value={registry}>
                  <ViewActionsContext.Provider value={screens}>
                    <Composer
                      workspace={workspace}
                      registry={registry}
                      skin={skin}
                      onViewError={onViewError}
                      empty={empty ?? undefined}
                    />
                  </ViewActionsContext.Provider>
                </WorkspaceViewsProvider>
              </div>
            </div>
          </ToastProvider>
        </FrameworkSearch>
      </PublishedActionsProvider>
    </AdditionsProvider>
  );

  // One face of a product: the provider around it is the app's, and this brings only its own.
  if (cached === undefined && around !== null)
    return (
      <ModelDefinitions {...known} people={people}>
        {shell}
      </ModelDefinitions>
    );
  return (
    <GlobalContext
      {...(around === null ? {} : settingsOf(around))}
      {...settings}
      {...known}
      {...(cached === undefined ? {} : { operations: cached })}
      language={language}
      changes={changes}
      dateStyle={dateStyle ?? (phone ? "literal" : "numeric")}
      people={people ?? around?.people}
    >
      {shell}
    </GlobalContext>
  );
}
