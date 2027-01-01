"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { Listing } from "@sincpro/client-framework/react";
import { explain } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import type { OfferedAction } from "@sincpro/web-framework/domains/actions/entrypoints";
import { rowActionOf } from "@sincpro/web-framework/domains/actions/entrypoints/internal";
import {
  filled,
  frameworkCopy,
  type Hole,
} from "@sincpro/web-framework/domains/common/entrypoints";
import { useReorder } from "@sincpro/web-framework/domains/lists/services/reorder";
import {
  RESTORE,
  type RowCommand,
  useRowCommands,
} from "@sincpro/web-framework/domains/lists/services/rowCommands";
import type { RowAction } from "@sincpro/web-ui";
import { RotateCcw } from "lucide-react";
import { useMemo } from "react";

const SCOPE = "EntityList.RowActions";

/**
 * What can be done to one row: the entity's Commands, then whatever else the screen offers —
 * and moving it, when the rows are put in their order by hand.
 *
 * In the trash (`trashOf`) each row is brought back with the entity's own `restore`: it can be
 * undone, so it runs on the click, and the list reads again after. Rows are reordered only on the
 * whole order, never grouped or while choosing.
 */
export function useListRowActions<T extends AnyRecord, Operations extends EntityOperations>({
  listing,
  idOf,
  commands,
  rowActions: asked,
  contributed,
  grouped,
  choosing,
}: {
  listing: Listing<T, Operations>;
  idOf: (row: T) => string;
  commands: readonly RowCommand<T, Operations>[];
  rowActions: ((row: T) => readonly (RowAction | Hole)[]) | undefined;
  /** The `<Action>`s written in `EntityList.RowActions`. */
  contributed?: { any: boolean; offered: (row: T) => readonly OfferedAction[] } | undefined;
  grouped: boolean;
  choosing: boolean;
}) {
  const restoring =
    listing.definition?.trash === true && listing.entity.operations.restore !== undefined;
  const offered = useMemo(
    () =>
      restoring
        ? [
            ...commands,
            {
              command: RESTORE,
              label: frameworkCopy().record.restore,
              icon: RotateCcw,
            },
          ]
        : commands,
    [restoring, commands],
  );
  const rowCommands = useRowCommands(listing, offered);
  const reorder = useReorder(listing, idOf, !grouped && !choosing);
  const refusal = rowCommands.error ?? reorder.error;
  return {
    /** The row's actions, for the table; none at all when nothing is offered. */
    rowActions:
      offered.length === 0 && asked === undefined && contributed?.any !== true
        ? undefined
        : (row: T) => [
            ...rowCommands.rowActions(row),
            ...(contributed?.offered(row).map((one) => rowActionOf(one, SCOPE)) ?? []),
            ...filled(asked?.(row) ?? []),
          ],
    reorder,
    /** A Command or a move the server refused, in words. */
    refused: refusal === null ? null : explain(refusal),
  };
}
