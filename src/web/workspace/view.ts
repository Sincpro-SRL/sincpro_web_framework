import { useViewOrNull, type ViewProps, type WorkspaceApi } from "@sincpro/web-composer";
import { useCallback } from "react";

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

/**
 * How a block opens a place of the workspace — a list under a cut, a new record, a record —
 * without its screen handing it the workspace:
 *
 *     function PorAprobar() {
 *       const open = useOpen();
 *       return <Metric label="Por aprobar" onClick={() => open(pagos.listRef(EN_REVISION, "En revisión"))} />;
 *     }
 *
 * Context: an application's components import no composer (`sincpro-client check`), so a block
 * received `api` from every layer above only to open something. The view it is drawn in knows its
 * workspace, and the framework hands its `open`. Outside a view the block still draws; opening
 * from it says where it must be.
 */
export function useOpen(): WorkspaceApi["open"] {
  const api = useViewOrNull()?.api;
  return useCallback(
    (ref, options) => {
      if (api === undefined)
        throw new Error("useOpen opens from inside a view: it reads the view's workspace");
      api.open(ref, options);
    },
    [api],
  );
}

/**
 * How a block puts another place where its view is — the record a form just registered, in place
 * of the form —, as `useOpen()` opens one beside it:
 *
 *     function Registrado({ id }: { id: string }) {
 *       const replace = useReplace();
 *       return <Button onClick={() => replace(colegiados.ref(id))}>Ver el colegiado</Button>;
 *     }
 *
 * Outside a view the block still draws; replacing from it says where it must be.
 */
export function useReplace(): WorkspaceApi["replace"] {
  const api = useViewOrNull()?.api;
  return useCallback(
    (ref) => {
      if (api === undefined)
        throw new Error(
          "useReplace replaces from inside a view: it reads the view's workspace",
        );
      api.replace(ref);
    },
    [api],
  );
}

/**
 * Where a record drawn by hand sits in the view it is drawn in: a modal is already a card, and
 * anywhere else the record lies on its paper — the rule `useRecordScreen` follows for its own.
 *
 *     <Record placement={useRecordPlacement()} identity={{ title: "Colegiado registrado" }}>
 *
 * Context: a screen that is not a stored record (what a form registered, a summary) still mounts
 * web-ui's `Record`, and every application wrote `api.surface === "modal" ? "card" : "page"`
 * — receiving `api` only for that. Outside a view it is a page.
 */
export function useRecordPlacement(): "page" | "card" {
  return placementIn(useViewOrNull()?.api);
}

/** A record's place in a workspace: a card in a modal, a page anywhere else. */
export function placementIn(api: ViewProps["api"] | undefined): "page" | "card" {
  return api?.surface === "modal" ? "card" : "page";
}
