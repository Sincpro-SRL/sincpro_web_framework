import { useViewOrNull, type ViewProps } from "@sincpro/web-composer";

/**
 * The view a framework piece is drawn in: the `api` and `resource` it was handed, or else the
 * view's (`useView()`), so a screen inside a view writes neither. Outside a view, and given
 * neither, it says which piece needs them.
 *
 * Context: only the pieces that are the view itself, or that need its workspace to work at all
 * (`RecordScreen`, `ListScreen`, `RelatedRecord`), fall back. `EntityList` does not: `api` on
 * it makes it the view's list — it publishes its selection and answers a pick —, and a list
 * drawn inside a record must not become that silently; the view's own list is `ListScreen`.
 */
export function useViewOf(
  piece: string,
  api: ViewProps["api"] | undefined,
  resource?: ViewProps["resource"] | undefined,
): ViewProps {
  const view = useViewOrNull();
  const shownApi = api ?? view?.api;
  const shownResource = resource ?? view?.resource;
  if (shownApi === undefined || shownResource === undefined)
    throw new Error(
      `${piece} is drawn inside a view (it reads useView()), or receives api and resource`,
    );
  return { api: shownApi, resource: shownResource };
}

/** The workspace alone — for a piece that opens records but shows none of its own. */
export function useViewApi(
  piece: string,
  api: ViewProps["api"] | undefined,
): ViewProps["api"] {
  const view = useViewOrNull();
  const shown = api ?? view?.api;
  if (shown === undefined)
    throw new Error(`${piece} is drawn inside a view (it reads useView()), or receives api`);
  return shown;
}
