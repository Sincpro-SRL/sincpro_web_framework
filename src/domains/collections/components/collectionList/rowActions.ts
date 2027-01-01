"use client";

import type { Collection } from "@sincpro/client-framework/react";
import { explain, type RecordDefinition } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import type { OfferedAction } from "@sincpro/web-framework/domains/actions/entrypoints";
import { rowActionOf } from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import { useReorder } from "@sincpro/web-framework/domains/collections/services/reorder";
import {
  type RowCommand,
  useRowCommands,
} from "@sincpro/web-framework/domains/collections/services/rowCommands";
import {
  filled,
  frameworkCopy,
  type Hole,
} from "@sincpro/web-framework/domains/common/entrypoints";
import type { RowAction } from "@sincpro/web-ui";
import { RotateCcw } from "lucide-react";
import { useMemo } from "react";

const SCOPE = "CollectionList.RowActions";

/**
 * What can be done to one row: the commands of its record, then whatever else the screen offers —
 * and moving it, when the rows are put in their order by hand.
 *
 * In a trash each row is brought back by whoever restores one (`record.restore`): it can be
 * undone, so it runs on the click, and the list reads again after. Rows are reordered only on the
 * whole order, never grouped or while choosing.
 */
export function useListRowActions<T extends AnyRecord, Commands>({
  collection,
  record,
  trash,
  idOf,
  commands,
  rowActions: asked,
  contributed,
  grouped,
  choosing,
}: {
  collection: Collection<T>;
  /** Who answers for one of its rows. */
  record: RecordDefinition<T, Commands> | undefined;
  /** The rows are the archived ones. */
  trash: boolean;
  idOf: (row: T) => string;
  commands: readonly RowCommand<T, Commands>[];
  rowActions: ((row: T) => readonly (RowAction | Hole)[]) | undefined;
  /** The `<Action>`s written in `CollectionList.RowActions`. */
  contributed?: { any: boolean; offered: (row: T) => readonly OfferedAction[] } | undefined;
  grouped: boolean;
  choosing: boolean;
}) {
  const isRestored = trash && record?.restore !== undefined;
  const moves = useMemo(
    () =>
      isRestored
        ? [
            {
              move: "restore" as const,
              label: frameworkCopy().record.restore,
              icon: RotateCcw,
            },
          ]
        : [],
    [isRestored],
  );
  const rowCommands = useRowCommands(collection, record, commands, moves);
  const reorder = useReorder(collection, record, idOf, !grouped && !choosing);
  const refusal = rowCommands.error ?? reorder.error;
  return {
    /** The row's actions, for the table; none at all when nothing is offered. */
    rowActions:
      commands.length + moves.length === 0 && asked === undefined && contributed?.any !== true
        ? undefined
        : (row: T) => [
            ...rowCommands.rowActions(row),
            ...(contributed?.offered(row).map((one) => rowActionOf(one, SCOPE)) ?? []),
            ...filled(asked?.(row) ?? []),
          ],
    reorder,
    /** A command or a move that was refused, in words. */
    refused: refusal === null ? null : explain(refusal),
  };
}
