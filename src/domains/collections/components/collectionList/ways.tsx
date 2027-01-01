"use client";

import type { ListSelection } from "@sincpro/client-framework/react";
import { useLatest } from "@sincpro/client-framework/react";
import type { AnyRecord } from "@sincpro/criteria";
import {
  actionsOf,
  type OfferedAction,
  type ScreenActions,
} from "@sincpro/web-framework/domains/actions/entrypoints";
import { dockActionOf } from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import type { CollectionListProps } from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { OpenInMenu } from "@sincpro/web-framework/domains/collections/components/OpenInMenu";
import { useListExport } from "@sincpro/web-framework/domains/collections/services/export";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import type { DockAction, OpenTarget } from "@sincpro/web-ui";
import { Plus } from "lucide-react";
import { useCallback, useMemo } from "react";

/** «Abrir en…» of a row, for the faces that take it as the row's own action. */
function RowOpenIn<T>({
  row,
  name,
  targets,
  onOpenIn,
}: {
  row: T;
  name: string;
  targets: readonly OpenTarget[];
  onOpenIn: (row: T, to: OpenTarget) => void;
}) {
  return <OpenInMenu targets={targets} name={name} onOpen={(to) => onOpenIn(row, to)} />;
}

/**
 * What a row does, and what the list starts.
 *
 * A press opens the row, answers whoever asked (`onChoose`), or ticks it (`onChooseMany`). Every
 * other place it may open is among the row's ways in, web-ui's (`openTargets` + `onOpenIn`): 👁 for
 * a look, and «Abrir en…» with the rest, in ONE place at the row's end. A list open to choose only
 * chooses.
 *
 * Context: where a record opens is not this one's to know — a page, a window, a modal —: it is told.
 * What opens the records of an entity in a workspace is `EntityList`.
 */
export function useListWays<T extends AnyRecord>({
  collection,
  idOf,
  chosen,
  embedded,
  actions,
  onCreate,
  createLabel,
  onOpen,
  onPeek,
  openTargets = NOWHERE,
  onOpenIn,
  onChoose,
  onChooseMany,
  contributed,
}: Pick<
  CollectionListProps<T>,
  | "collection"
  | "onCreate"
  | "createLabel"
  | "onOpen"
  | "onPeek"
  | "openTargets"
  | "onOpenIn"
  | "onChoose"
  | "onChooseMany"
> & {
  idOf: (row: T) => string;
  chosen: ListSelection<T>;
  embedded: boolean;
  actions: ScreenActions;
  /** The `<Action>`s written in `CollectionList.Actions`. */
  contributed?: { any: boolean; offered: () => readonly OfferedAction[] } | undefined;
}) {
  const isChoosing = onChoose !== undefined || onChooseMany !== undefined;
  const pressed =
    onChooseMany === undefined ? (onChoose ?? onOpen) : (row: T) => chosen.toggle(idOf(row));

  // What the list starts, as data: «Nuevo» — the primary — and the screen's, drawn by the view
  // style (`List.Dock`). Actions drawn by hand stay in the bar, with «Nuevo» beside them.
  // An action that brings its own window: its action to the dock, its window to the root.
  const started = actionsOf(actions);
  const written = contributed === undefined ? [] : contributed.offered().map(dockActionOf);
  const creating = isChoosing ? undefined : onCreate;
  // «Exportar», tucked: the list's question as a spreadsheet, when somebody exports the collection.
  const exporting = useListExport(collection, !embedded && !isChoosing);
  const startDock: readonly DockAction[] =
    started.drawn !== null
      ? []
      : [
          ...(creating === undefined
            ? []
            : [
                {
                  id: "create",
                  label: createLabel ?? frameworkCopy().record.create,
                  icon: Plus,
                  primary: true,
                  onSelect: creating,
                },
              ]),
          ...started.dock,
          ...written,
          ...(exporting === null ? [] : [exporting]),
        ];

  const targets = isChoosing || onOpenIn === undefined ? NOWHERE : openTargets;
  const places = targets.filter((to) => to !== "page").join();
  const elsewhere = useMemo(
    () => (places === "" ? NOWHERE : (places.split(",") as OpenTarget[])),
    [places],
  );
  const peeking = isChoosing
    ? undefined
    : (onPeek ??
      (targets.includes("peek") && onOpenIn !== undefined
        ? (row: T) => onOpenIn(row, "peek")
        : undefined));
  // One function for the life of the list: a screen's inline `onOpenIn` is always the current
  // one, and no row is drawn again for it.
  const openingNow = useLatest(onOpenIn);
  const openIn = useCallback(
    (row: T, to: OpenTarget) => openingNow.current?.(row, to),
    [openingNow],
  );

  return {
    /** The rows face takes «Abrir en…» as its row's actions. */
    openInOf: (row: T) =>
      elsewhere.length === 0 ? null : (
        <RowOpenIn row={row} name={idOf(row)} targets={elsewhere} onOpenIn={openIn} />
      ),
    /** What the bar starts: drawn by hand, «Nuevo» beside it; as data, in the dock. */
    started: {
      drawn: started.drawn,
      creating,
      createLabel,
      // Drawn by hand, the bar holds the screen's node: the written `<Action>`s still float.
      dock: started.drawn !== null && written.length > 0 ? written : startDock,
      dialogs: started.dialogs,
    },
    /** web-ui `List`'s props for what a row does. */
    ways: {
      onOpen: pressed,
      ...(peeking === undefined ? {} : { onPeek: peeking, rowClick: "open" as const }),
      ...(elsewhere.length === 0 ? {} : { openTargets: elsewhere, onOpenIn: openIn }),
    },
  };
}

const NOWHERE: readonly OpenTarget[] = [];
