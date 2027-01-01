"use client";

import type {
  EntityFace,
  EntityListSet,
} from "@sincpro/web-framework/domains/lists/components/entityList/props";
import {
  type PeriodCell,
  PeriodGrid,
  type PeriodGridProps,
  type PeriodGroup,
} from "@sincpro/web-ui";
import { CalendarRange } from "lucide-react";
import type { ReactNode } from "react";

/**
 * What `periodFace` takes: web-ui's period grid, with the list's set where a press or a preview
 * needs it.
 */
export type PeriodFaceOptions<T> = Omit<
  PeriodGridProps<T>,
  "keyOf" | "groups" | "onOpen" | "preview" | "onPress"
> & {
  id?: string;
  icon?: EntityFace<T>["icon"];
  /** Supply server sections and their measures when the answer has groups. */
  groupsOf?: (set: EntityListSet<T>) => readonly PeriodGroup<T>[];
  preview?: (cell: PeriodCell<T>, set: EntityListSet<T>) => ReactNode;
  onPress?: (cell: PeriodCell<T>, set: EntityListSet<T>) => void;
};

/** Discrete values over periods, as a face of the same record list. Press
 * follows the host (chooser, workspace or standalone), including in previews. */
export function periodFace<T>({
  id = "periods",
  icon = CalendarRange,
  groupsOf,
  preview,
  onPress,
  ...grid
}: PeriodFaceOptions<T>): EntityFace<T> {
  return {
    id,
    icon,
    label: grid.label,
    render: (set) => {
      const press = set.press;
      return (
        <PeriodGrid<T>
          {...grid}
          keyOf={set.keyOf}
          groups={groupsOf?.(set) ?? [{ id, items: set.items }]}
          onOpen={press}
          onPress={
            onPress
              ? (cell) => onPress(cell, set)
              : press
                ? (cell) => press(cell.item)
                : undefined
          }
          preview={preview ? (cell) => preview(cell, set) : undefined}
        />
      );
    },
  };
}
