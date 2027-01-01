"use client";

import {
  CONTRIBUTION,
  listPart,
} from "@sincpro/web-framework/domains/lists/components/entityList/state";
import { List, Metrics as MetricsRow } from "@sincpro/web-ui";
import type { ComponentType, ReactNode } from "react";

/* What a list's tree contributes: added to the default, never in place of it. */

/**
 * What each row offers, written as `<Action>`s — their subject is the row:
 *
 *     <EntityList.RowActions>
 *       <Action id="confirmar" label="Confirmar" icon={Check} command="confirmar"
 *         when={{ field: "state", operator: "=", value: "draft" }} />
 *       <AccionRecibo />
 *     </EntityList.RowActions>
 *
 * In the table's row actions (two in sight, the rest in «⋯»), and in `actionsOf` for a face of
 * the screen's. Busy and refused per row.
 */
export const RowActions = listPart<{ children?: ReactNode }>(
  "RowActions",
  () => null,
  CONTRIBUTION,
);

/** What is done to the chosen rows, written as `<Action>`s — their subject is the selection
 *  (`ListSelection`: the keys, or every row the search matches). Writing one makes the rows
 *  choosable. */
export const SelectionActions = listPart<{ children?: ReactNode }>(
  "SelectionActions",
  () => null,
  CONTRIBUTION,
);

/**
 * The list's figures, under the bar and over the rows: `EntityList.Metric`s — or any component of
 * the application's, reading the list with `useScreenListing`.
 *
 *     <EntityList.Metrics>
 *       <EntityList.Metric label="Pendientes" icon={Hourglass} tone="info"
 *         where={{ field: "estado", operator: "=", value: "EN_REVISION" }} />
 *     </EntityList.Metrics>
 */
export const Metrics = listPart<{ children?: ReactNode }>(
  "Metrics",
  ({ children }) => (
    <List.Metrics>
      <MetricsRow>{children}</MetricsRow>
    </List.Metrics>
  ),
  CONTRIBUTION,
);

/** What an `<EntityList.Column>` takes: the field its column is of, and what draws its cells. */
export type ListColumnProps<T> = { name: string; cell: ComponentType<{ row: T }> };

/**
 * A cell of a column drawn by a COMPONENT — over the model's text, and over `cells` —, handed its
 * row. A component written once at module level: no memo, and hooks inside it.
 *
 *     function CeldaPersona({ row }: { row: Colegiado }) { … }
 *     <EntityList.Column name="nombre_completo" cell={CeldaPersona} />
 */
export const ColumnPart = listPart<ListColumnProps<never>>(
  "Column",
  () => null,
  CONTRIBUTION,
);
/** Typed by its component: `row` is what the cell written asks for. */
export const Column = ColumnPart as (<T>(props: ListColumnProps<T>) => null) & {
  displayName: string;
};
