"use client";

import type { ResourceRef } from "@sincpro/client-framework";
import type { ApplicationRouter } from "@sincpro/client-framework/composition";
import { scopeNameOf } from "@sincpro/client-framework/entities";
import { type PageOnScreen, usePageOnScreen } from "@sincpro/client-framework/screens";
import type { Crumb, ViewProps, WorkspaceApi } from "@sincpro/web-composer";
import { Surface } from "@sincpro/web-composer/domain";
import { pageCopy } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import type { PlacesOfPage } from "@sincpro/web-framework/domains/entities/entrypoints/internal";
import {
  type RecordOpening,
  RecordOpeningProvider,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import { isPhone, onPhone } from "@sincpro/web-framework/domains/views/adapters/phone";
import type { OpenTarget } from "@sincpro/web-ui";
import { type ReactNode, useMemo } from "react";

/**
 * What a screen asks of where it is drawn, on a page of the application's own: the workspace's
 * interface, answered by the application's router (`GlobalContext routes`).
 *
 * | It asks                       | On a page                                                  |
 * | ----------------------------- | ---------------------------------------------------------- |
 * | `open`, `replace`             | the path of the page that shows it                         |
 * | `close`, `back`               | the application's `back`, else the entity's list           |
 * | `crumbs`                      | the entity's list, when its page has a name                |
 * | `setTitle`, `setDirty`        | told to the application; the tab is held while it is dirty |
 * | `pick`: choose in a window    | nothing offers it: there are no windows                    |
 */
export type PageApi = WorkspaceApi & PlacesOfPage;

const PLACES: readonly OpenTarget[] = ["page"];
const NONE: readonly ResourceRef[] = [];
const nothing = () => undefined;

function holdTab(event: BeforeUnloadEvent): void {
  event.preventDefault();
}

function pageApi(router: ApplicationRouter, self: ResourceRef): PageApi {
  let isDirty = false;
  let title: string | null = null;
  const following = new Set<() => void>();

  const mayLeave = () =>
    !isDirty || router.holdsUnsaved || window.confirm(pageCopy().leaving);
  const open = (ref: ResourceRef) => {
    if (mayLeave()) router.go(ref);
  };
  const leave = () => {
    if (mayLeave()) router.leave(self);
  };
  /** The whole list, from a record of it or from the list under a cut («Rosa's»). */
  const crumbsNow = (): readonly Crumb[] => {
    const label = title ?? self.id ?? scopeNameOf(self);
    const list = label === undefined ? undefined : router.listOf(self);
    if (label === undefined || list?.name === undefined) return [];
    return [{ label: list.name, onClick: () => open(list.ref) }, { label }];
  };
  let crumbs = crumbsNow();

  return {
    self,
    surface: Surface.Page,
    over: null,
    places: PLACES,
    holds: (ref) => {
      const isAnyRecord = ref.id === undefined && ref.params === undefined;
      return router.pathOf(isAnyRecord ? { ...ref, id: "-" } : ref) !== undefined;
    },
    hrefOf: (ref) => router.hrefOf(ref),
    open,
    navigate: open,
    // What a form became, in its place: with no page for it, the form goes on showing it.
    replace: (ref) => {
      if (router.pathOf(ref) !== undefined) router.go(ref, { replace: true });
    },
    setParams: (params) => {
      const all = Object.entries({ ...self.params, ...params }).filter(
        ([, one]) => one !== "",
      );
      router.go({ ...self, params: Object.fromEntries(all) }, { replace: true });
    },
    back: leave,
    close: leave,
    expand: nothing,
    focus: nothing,
    crumbs: () => crumbs,
    setTitle: (name) => {
      if (name === title) return;
      title = name;
      crumbs = crumbsNow();
      router.sayTitle(name);
      for (const heard of following) heard();
    },
    setDirty: (dirty) => {
      if (dirty === isDirty) return;
      isDirty = dirty;
      if (dirty) window.addEventListener("beforeunload", holdTab);
      else window.removeEventListener("beforeunload", holdTab);
      router.sayUnsaved(dirty);
    },
    select: nothing,
    context: {
      focused: () => self,
      selection: () => NONE,
      subscribe: (heard) => {
        following.add(heard);
        return () => following.delete(heard);
      },
    },
    layout: { phone: isPhone, subscribe: onPhone },
    pick: () => {
      throw new Error("A page of the application's own has no window to choose in");
    },
    choosing: null,
    answer: nothing,
  };
}

/** The page of each router now: every piece drawn on it shares one interface, so the name the
 *  record gives itself is the one its crumbs say. */
const PAGES = new WeakMap<ApplicationRouter, { page: PageOnScreen; api: PageApi }>();

/** A page that is no entity's: what is drawn there may still open the others. */
const NO_RESOURCE: ResourceRef = { domain: "application", kind: "page" };

function apiOf(page: PageOnScreen): PageApi {
  const known = PAGES.get(page.router);
  if (known?.page === page) return known.api;
  const api = pageApi(page.router, page.resource ?? NO_RESOURCE);
  PAGES.set(page.router, { page, api });
  return api;
}

/**
 * The page of the application's own a piece is drawn on, as a view of the workspace: `resource`
 * is what its path names, `undefined` when it is no entity's. `null` with no `routes`.
 */
export function usePageView(): {
  api: PageApi;
  resource: ViewProps["resource"] | undefined;
} | null {
  const page = usePageOnScreen();
  return page === null ? null : { api: apiOf(page), resource: page.resource };
}

/**
 * What is drawn inside a screen opens where the screen is: on a page of the application's own, by
 * its paths — a many2one is a link where a page shows it, and a value where none does. In a
 * workspace the view said it already (`InWorkspace`).
 */
export function OpensOnPage({ api, children }: { api: WorkspaceApi; children: ReactNode }) {
  const { places, holds } = api as Partial<PageApi>;
  const opening = useMemo<RecordOpening | null>(
    () =>
      places === undefined ? null : { open: (ref) => api.open(ref), holds, targets: places },
    [api, holds, places],
  );
  return opening === null ? (
    children
  ) : (
    <RecordOpeningProvider value={opening}>{children}</RecordOpeningProvider>
  );
}
