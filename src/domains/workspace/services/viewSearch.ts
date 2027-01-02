import type { OperationTransport } from "@sincpro/client-framework";
import type { MetaStore } from "@sincpro/client-framework/contracts";
import type { SearchHit, ViewSpec } from "@sincpro/web-composer";
import { redefinedView } from "@sincpro/web-framework/domains/views/entrypoints/internal";

/**
 * What a mounted workspace answers the searches of its views with: the models it knows — the
 * contract's, and what its screens learned — and who answers it.
 *
 * Context: ⌘K searches outside React, before any screen of the view is open, so the view cannot
 * read them from a provider. Two workspaces may be on one page, each with its own server: what one
 * answers with is its own, never the page's.
 */
export type WorkspaceAnswers = {
  metas: MetaStore | null;
  operations: OperationTransport | null;
};

type Search = (query: string, workspace: WorkspaceAnswers) => Promise<readonly SearchHit[]>;

const SEARCH: unique symbol = Symbol("searched in a workspace");
type SearchedView = ViewSpec & { readonly [SEARCH]?: Search };

const NOBODY: WorkspaceAnswers = { metas: null, operations: null };

/** `spec`, whose search asks the workspace it is mounted in for what it was not given. */
export function searchedByWorkspace(
  spec: Omit<ViewSpec, "search">,
  search: Search,
): ViewSpec {
  return redefinedView(spec, {
    search: (query: string) => search(query, NOBODY),
    [SEARCH]: search,
  });
}

/** `spec` as `workspace` searches it; one that asks a workspace for nothing, as it is. */
export function searchedIn(spec: ViewSpec, workspace: WorkspaceAnswers): ViewSpec {
  const search = (spec as SearchedView)[SEARCH];
  if (search === undefined) return spec;
  return redefinedView(spec, {
    search: (query: string) => search(query, workspace),
  });
}
