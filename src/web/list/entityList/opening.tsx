"use client";

import type { Entity, EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord, Criteria } from "@sincpro/criteria";
import type { WorkspaceApi } from "@sincpro/web-composer";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { canCreate } from "@sincpro/web-framework/core/edit";
import { filled, type Hole } from "@sincpro/web-framework/core/holes";
import { keyFieldOf } from "@sincpro/web-framework/core/identity";
import { trailKeyOf } from "@sincpro/web-framework/core/trail";
import { useFramework } from "@sincpro/web-framework/react/context";
import { useLatest } from "@sincpro/web-framework/react/useLatest";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import type { ListSelection } from "@sincpro/web-framework/react/useSelection";
import { dockActionOf, type OfferedAction } from "@sincpro/web-framework/web/entity/action";
import { type DockedAction, isDocked } from "@sincpro/web-framework/web/entity/dock";
import { actionsOf, type ScreenActions } from "@sincpro/web-framework/web/list/dock";
import { RowOpenIn, rowRefOf } from "@sincpro/web-framework/web/list/entityList/RowLink";
import { useListExport } from "@sincpro/web-framework/web/list/export";
import { openOptions, targetsFor } from "@sincpro/web-framework/web/list/openIn";
import type { DockAction, OpenTarget } from "@sincpro/web-ui";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useId, useMemo } from "react";

/** How many lists' trails are kept: the records opened from the last fifty lists page on. */
const TRAILS = 50;

/**
 * The trail a record opened from this list walks on: «3 / 64» and its neighbours.
 *
 * Kept current with the page on screen, so the row and its name (`RecordLink`) open the same
 * reference and the record finds where it came from. Never forgotten when the list unmounts —
 * the record it opened replaced it and still walks on it — so the oldest go past a ceiling
 * instead: one per list ever shown, fifty at most.
 */
export function useListTrail<T extends AnyRecord, O extends EntityOperations>(
  listing: Listing<T, O>,
  api: WorkspaceApi | undefined,
  idOf: (row: T) => string,
): string {
  const { trails } = useFramework();
  const trailKey = trailKeyOf(useId());
  useEffect(() => {
    if (api === undefined) return;
    const pages = listing.paging === "pages";
    trails.set(trailKey, {
      entity: listing.entity as Entity,
      input: listing.input,
      question: listing.question as Criteria,
      key: keyFieldOf(listing.meta),
      ids: listing.rows.map(idOf),
      offset: pages ? Math.max(0, listing.page.from - 1) : 0,
      size: listing.page.size,
      cursors: pages ? listing.page.cursors : [null],
      after: pages ? listing.page.after : null,
      total: pages ? (listing.count?.value ?? null) : listing.rows.length,
    });
    for (const old of trails.keys()) {
      if (trails.size <= TRAILS) break;
      if (old !== trailKey) trails.delete(old);
    }
    // The page on screen is what the trail is: its rows, its cursors, its count.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    api,
    trails,
    trailKey,
    listing.rows,
    listing.count,
    listing.page.from,
    listing.page.after,
  ]);
  return trailKey;
}

/**
 * What a row does, and where its record may open.
 *
 * A press opens the page — the composer's one predictable gesture —, answers whoever asked
 * (a chooser), or ticks the row (a chooser of several). Every other place the record may open is
 * among the row's ways in, web-ui's (`openTargets` + `onOpenIn`): 👁 for a look, and «Abrir en…»
 * with the rest, in ONE place at the row's end. A chooser only chooses.
 */
export function useListOpening<T extends AnyRecord, O extends EntityOperations>({
  listing,
  api,
  idOf,
  chosen,
  choosing,
  choosingMany,
  embedded,
  create,
  actions,
  onOpen,
  onPeek,
  openTargets,
  onOpenIn,
  contributed,
}: {
  listing: Listing<T, O>;
  api: WorkspaceApi | undefined;
  idOf: (row: T) => string;
  chosen: ListSelection<T>;
  choosing: boolean;
  choosingMany: boolean;
  embedded: boolean;
  create: boolean | string;
  actions: ScreenActions | readonly (DockAction | DockedAction | Hole)[] | undefined;
  onOpen: ((row: T) => void) | undefined;
  onPeek: ((row: T) => void) | undefined;
  openTargets: readonly OpenTarget[] | undefined;
  onOpenIn: ((row: T, to: OpenTarget) => void) | undefined;
  /** The `<Action>`s written in `EntityList.Actions`. */
  contributed?: { any: boolean; offered: () => readonly OfferedAction[] } | undefined;
}) {
  const trailKey = useListTrail(listing, api, idOf);
  const refOf = (row: T) => rowRefOf(listing.entity, idOf(row), trailKey);
  const openWithTrail = (row: T) => api?.open(refOf(row));
  const opening =
    onOpen ??
    (api === undefined
      ? undefined
      : choosingMany
        ? (row: T) => chosen.toggle(idOf(row))
        : choosing
          ? (row: T) => api.answer(listing.entity.ref(idOf(row)))
          : openWithTrail);

  // «Nuevo» opens the record's form with no id, where the entity can be created — or where the
  // application said it creates one, naming the button.
  const creating =
    create &&
    api !== undefined &&
    !choosing &&
    !embedded &&
    (typeof create === "string" || canCreate(listing.entity, listing.meta))
      ? () => api.open(listing.entity.newRef())
      : undefined;
  // What the list starts, as data: «Nuevo» — the primary — and the screen's, drawn by the view
  // style (`List.Dock`). Actions drawn by hand stay in the bar, with «Nuevo» beside them.
  // An action that brings its own window: its action to the dock, its window to the root.
  const given = Array.isArray(actions) ? filled(actions) : null;
  const docked = given === null ? [] : given.filter(isDocked);
  const started = actionsOf(
    given !== null
      ? given.map((one) => (isDocked(one) ? one.action : one))
      : (actions as ScreenActions),
  );
  const written = contributed === undefined ? [] : contributed.offered().map(dockActionOf);
  // «Exportar», tucked: the list's question as a spreadsheet, when the entity declares its export.
  const exporting = useListExport(listing, !embedded && !choosing);
  const startDock: readonly DockAction[] =
    started.drawn !== null
      ? []
      : [
          ...(creating === undefined
            ? []
            : [
                {
                  id: "create",
                  label: typeof create === "string" ? create : frameworkCopy().record.create,
                  icon: Plus,
                  primary: true,
                  onSelect: creating,
                },
              ]),
          ...started.dock,
          ...written,
          ...(exporting === null ? [] : [exporting]),
        ];

  const openingIn =
    onOpenIn ??
    (api === undefined
      ? undefined
      : (row: T, to: OpenTarget) =>
          to === "page" ? openWithTrail(row) : api.open(refOf(row), openOptions(to)));
  const targets: readonly OpenTarget[] =
    choosing || openingIn === undefined
      ? []
      : (openTargets ?? (api === undefined ? [] : targetsFor(api)));
  const places = targets.filter((to) => to !== "page").join();
  const elsewhere = useMemo(
    () => (places === "" ? [] : (places.split(",") as OpenTarget[])),
    [places],
  );
  const peeking =
    onPeek ??
    (targets.includes("peek") && openingIn !== undefined
      ? (row: T) => openingIn(row, "peek")
      : undefined);
  // One function for the life of the list: a screen's inline `onOpenIn` is always the current
  // one, and no row is drawn again for it.
  const openingNow = useLatest(openingIn);
  const openIn = useCallback(
    (row: T, to: OpenTarget) => openingNow.current?.(row, to),
    [openingNow],
  );

  return {
    trailKey,
    /** Whether a row may open elsewhere at all (the cells' link depends on it). */
    opens: openingIn !== undefined,
    /** The places other than the page a row's record may open in. */
    elsewhere,
    /** The rows face takes «Abrir en…» as its row's actions. */
    openInOf: (row: T) =>
      elsewhere.length === 0 || openingIn === undefined ? null : (
        <RowOpenIn row={row} name={idOf(row)} targets={elsewhere} onOpenIn={openIn} />
      ),
    /** What the bar starts: drawn by hand, «Nuevo» beside it; as data, in the dock. */
    started: {
      drawn: started.drawn,
      creating,
      // Drawn by hand, the bar holds the screen's node: the written `<Action>`s still float.
      dock: started.drawn !== null && written.length > 0 ? written : startDock,
      dialogs: docked.map((one) => one.dialog),
    },
    /** web-ui `List`'s props for what a row does. */
    ways: {
      ...(opening === undefined ? {} : { onOpen: opening }),
      ...(peeking === undefined ? {} : { onPeek: peeking, rowClick: "open" as const }),
      ...(elsewhere.length === 0 || openingIn === undefined
        ? {}
        : { openTargets: elsewhere, onOpenIn: openIn }),
    },
  };
}
