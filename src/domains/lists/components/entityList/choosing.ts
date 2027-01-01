"use client";

import { type EntityOperations, PICK_PARAM } from "@sincpro/client-framework";
import type { Listing } from "@sincpro/client-framework/react";
import { type ListSelection, useSelection } from "@sincpro/client-framework/react";
import { choosesMany } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import type { WorkspaceApi } from "@sincpro/web-composer";
import type { AskField } from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  actionsOf,
  type OfferedAction,
  type ScreenActions,
} from "@sincpro/web-framework/domains/actions/entrypoints";
import { dockActionOf } from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { useChangeMany } from "@sincpro/web-framework/domains/lists/components/changeMany";
import { useEffect, useRef } from "react";

/**
 * Why the list is open: to browse, or to answer whoever asked for one record or several.
 *
 * Opened by `api.pick` (`entity.chooserRef()`), a row ANSWERS whoever asked, it does not open.
 * Asked for SEVERAL (`CHOOSE_MANY`, a many2many's «Buscar más…»), a row press ticks it, and
 * «Agregar (N)» answers what was chosen — the keys, or every record the list matches.
 */
export function purposeOf(api: WorkspaceApi | undefined): {
  choosing: boolean;
  choosingMany: boolean;
} {
  const choosing = api?.self.params?.[PICK_PARAM] !== undefined;
  return { choosing, choosingMany: choosing && choosesMany(api?.choosing?.question) };
}

/**
 * The rows that are chosen, and what is done with them.
 *
 * The list holds its own selection unless the screen holds it (`held`). With `api`, what is
 * chosen is PUBLISHED to the workspace (`api.select`), so a panel beside it follows the selection
 * without knowing this list. Its actions — answering whoever asked for several, else the
 * screen's — go to the dock as data, or into the bar when drawn by hand.
 */
export function useListChoosing<T extends AnyRecord, Operations extends EntityOperations>({
  listing,
  api,
  idOf,
  held,
  selectable,
  selectionActions,
  changeMany,
  choosingMany,
  compare = false,
  contributed,
}: {
  listing: Listing<T, Operations>;
  api: WorkspaceApi | undefined;
  idOf: (row: T) => string;
  held: ListSelection<T> | undefined;
  selectable: boolean;
  selectionActions:
    ScreenActions | ((selection: ListSelection<T>) => ScreenActions) | undefined;
  /** The fields changed on every chosen record. */
  changeMany: readonly AskField[] | undefined;
  choosingMany: boolean;
  /** The compare face reads the selection: rows are choosable when it is offered. */
  compare?: boolean;
  /** The `<Action>`s written in `EntityList.SelectionActions`. */
  contributed?:
    | { any: boolean; offered: (chosen: ListSelection<T>) => readonly OfferedAction[] }
    | undefined;
}) {
  const own = useSelection(listing);
  const chosen = held ?? own;
  const changing = useChangeMany(listing, chosen, choosingMany ? undefined : changeMany);
  // Actions for the chosen rows make the rows choosable: given without `selectable` they were
  // silently never shown — no ticks, nothing to act on.
  const ticking =
    selectable ||
    choosingMany ||
    compare ||
    selectionActions !== undefined ||
    changing.dock.length > 0 ||
    contributed?.any === true;

  // The workspace hears what is chosen: the keys, or — «all that match» — the ones on screen.
  const published = (
    chosen.selection.by === "keys"
      ? chosen.selection.keys
      : listing.rows.map((row) => idOf(row)).filter((id) => chosen.isChosen(id))
  ).join("\u0000");
  const heard = useRef(published);
  useEffect(() => {
    if (!ticking || heard.current === published) return;
    heard.current = published;
    api?.select(
      published === "" ? [] : published.split("\u0000").map((id) => listing.entity.ref(id)),
    );
  }, [api, ticking, published, listing.entity]);

  // «Elegir los 187 que coinciden» only past the page, and only with the server's exact count.
  // Not over a tree: what the list's question matches there is its first level, never the rows
  // open under it.
  const total =
    listing.count?.exact === true && listing.tree?.isShown !== true
      ? listing.count.value
      : null;
  const onChosen: ScreenActions = choosingMany
    ? [
        {
          id: "add-chosen",
          label: frameworkCopy().picker.addChosen(chosen.size),
          primary: true,
          onSelect: () => api?.answer(chosen.selection),
        },
      ]
    : typeof selectionActions === "function"
      ? selectionActions(chosen)
      : selectionActions;
  const forChosen = actionsOf(onChosen);
  // The ones written as `<Action>`s follow the screen's, while answering a chooser is not asked.
  const written =
    choosingMany || contributed === undefined
      ? []
      : contributed.offered(chosen).map(dockActionOf);
  return {
    chosen,
    /** What the chosen rows start, floating in the dock. */
    dock: [...forChosen.dock, ...written, ...changing.dock],
    /** The windows of the ones that bring their own (`DockedAction`). */
    dialogs: forChosen.dialogs,
    /** The window of «Change a field…», while it is open. */
    window: changing.window,
    /** web-ui `List`'s `selection`, when the rows can be ticked. */
    selection: ticking
      ? {
          has: chosen.isChosen,
          toggle: chosen.toggle,
          count: chosen.size ?? 0,
          clear: chosen.clear,
          ...(total !== null && total > listing.rows.length
            ? { matching: { total, onSelect: chosen.chooseAllMatching } }
            : {}),
          ...(forChosen.drawn === null ? {} : { actions: forChosen.drawn }),
        }
      : undefined,
  };
}
