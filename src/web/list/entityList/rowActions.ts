"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { explain } from "@sincpro/web-framework/core/explain";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { useReorder } from "@sincpro/web-framework/web/list/reorder";
import {
  RESTORE,
  type RowCommand,
  useRowCommands,
} from "@sincpro/web-framework/web/list/rowCommands";
import type { RowAction } from "@sincpro/web-ui";
import { RotateCcw } from "lucide-react";
import { useMemo } from "react";

/**
 * What can be done to one row: the entity's Commands, then whatever else the screen offers —
 * and moving it, when the rows are put in their order by hand.
 *
 * In the trash (`trashOf`) each row is brought back with the entity's own `restore`: it can be
 * undone, so it runs on the click, and the list reads again after. Rows are reordered only on the
 * whole order, never grouped or while choosing.
 */
export function useListRowActions<T extends AnyRecord, O extends EntityOperations>({
  listing,
  idOf,
  commands,
  rowActions: asked,
  grouped,
  choosing,
}: {
  listing: Listing<T, O>;
  idOf: (row: T) => string;
  commands: readonly RowCommand<T, O>[];
  rowActions: ((row: T) => readonly RowAction[]) | undefined;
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
            } as unknown as RowCommand<T, O>,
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
      offered.length === 0 && asked === undefined
        ? undefined
        : (row: T) => [...rowCommands.rowActions(row), ...(asked?.(row) ?? [])],
    reorder,
    /** A Command or a move the server refused, in words. */
    refused: refusal === null ? null : explain(refusal),
  };
}
