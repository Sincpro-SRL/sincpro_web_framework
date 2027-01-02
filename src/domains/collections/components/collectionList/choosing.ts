"use client";

import type { Collection } from "@sincpro/client-framework/react";
import { type ListSelection, useSelection } from "@sincpro/client-framework/react";
import type {
  FieldName,
  RecordDefinition,
  Selection,
} from "@sincpro/client-framework/records";
import type { AskField } from "@sincpro/web-framework/domains/actions/entrypoints";
import {
  actionsOf,
  type OfferedAction,
  type ScreenActions,
} from "@sincpro/web-framework/domains/actions/entrypoints";
import { dockActionOf } from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import { useChangeMany } from "@sincpro/web-framework/domains/collections/components/changeMany";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { useEffect, useRef } from "react";

/**
 * The rows that are chosen, and what is done with them.
 *
 * The list holds its own selection unless the screen holds it (`held`). What is chosen is TOLD
 * (`onSelect`), so who follows it needs not know this list. Its actions — answering whoever asked
 * for several (`onChooseMany`), else the screen's — go to the dock as data, or into the bar when
 * drawn by hand.
 */
export function useListChoosing<T extends object>({
  collection,
  record,
  idOf,
  held,
  selectable,
  selectionActions,
  changeMany,
  onChooseMany,
  onSelect,
  compare = false,
  contributed,
}: {
  collection: Collection<T>;
  record: RecordDefinition<T, unknown> | undefined;
  idOf: (row: T) => string;
  held: ListSelection<T> | undefined;
  selectable: boolean;
  selectionActions:
    | ScreenActions
    | ((selection: ListSelection<T>, collection: Collection<T>) => ScreenActions)
    | undefined;
  /** The fields changed on every chosen record. */
  changeMany: readonly AskField<FieldName<T>>[] | undefined;
  /** It is open to choose several: what was chosen is answered with it. */
  onChooseMany: ((chosen: Selection<T>) => void) | undefined;
  /** Told what is chosen, by key, each time it changes. */
  onSelect: ((keys: readonly string[]) => void) | undefined;
  /** The compare face reads the selection: rows are choosable when it is offered. */
  compare?: boolean;
  /** The `<Action>`s written in `CollectionList.SelectionActions`. */
  contributed?:
    | { any: boolean; offered: (chosen: ListSelection<T>) => readonly OfferedAction[] }
    | undefined;
}) {
  const isChoosing = onChooseMany !== undefined;
  const own = useSelection(collection);
  const chosen = held ?? own;
  const changing = useChangeMany(
    collection,
    record,
    chosen,
    isChoosing ? undefined : changeMany,
  );
  // Actions for the chosen rows make the rows choosable: given without `selectable` they were
  // silently never shown — no ticks, nothing to act on.
  const ticking =
    selectable ||
    isChoosing ||
    compare ||
    selectionActions !== undefined ||
    changing.dock.length > 0 ||
    contributed?.any === true;

  // Whoever follows hears what is chosen: the keys, or — «all that match» — the ones on screen.
  const told = (
    chosen.selection.by === "keys"
      ? chosen.selection.keys
      : collection.rows.map((row) => idOf(row)).filter((id) => chosen.isChosen(id))
  ).join("\u0000");
  const heard = useRef(told);
  useEffect(() => {
    if (!ticking || heard.current === told) return;
    heard.current = told;
    onSelect?.(told === "" ? [] : told.split("\u0000"));
    // What is told is what is chosen: another function to tell it with says nothing new.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticking, told]);

  // «Elegir los 187 que coinciden» only past the page, and only with an exact count.
  // Not over a tree: what the list's question matches there is its first level, never the rows
  // open under it.
  const total =
    collection.count?.exact === true && collection.tree?.isShown !== true
      ? collection.count.value
      : null;
  const onChosen: ScreenActions = isChoosing
    ? [
        {
          id: "add-chosen",
          label: frameworkCopy().picker.addChosen(chosen.size),
          primary: true,
          onSelect: () => onChooseMany(chosen.selection),
        },
      ]
    : typeof selectionActions === "function"
      ? selectionActions(chosen, collection)
      : selectionActions;
  const forChosen = actionsOf(onChosen);
  // The ones written as `<Action>`s follow the screen's, while answering a chooser is not asked.
  const written =
    isChoosing || contributed === undefined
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
          ...(total !== null && total > collection.rows.length
            ? { matching: { total, onSelect: chosen.chooseAllMatching } }
            : {}),
          ...(forChosen.drawn === null ? {} : { actions: forChosen.drawn }),
        }
      : undefined,
  };
}
