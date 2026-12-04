"use client";

/**
 * A dashboard: ONE period chosen above everything, and every tile reading its own entity over it
 * — figures, charts —, each saying in its own place whether it is reading, ready or refused.
 *
 *     <Dashboard title="Ventas y cobros" periods={PERIODS}
 *       stats={<>
 *         <Dashboard.Count entity={invoices} over="invoice_date" label="Facturas emitidas" />
 *         <Dashboard.Count entity={payments} over="sent_on" label="Pagos recibidos" />
 *       </>}>
 *       <Dashboard.Chart entity={invoices} over="invoice_date" title="Facturas por mes"
 *         rows={{ field: "invoice_date", grain: "month" }} columns={{ field: "state" }} />
 *     </Dashboard>
 *
 * Context: web-ui's `Board` draws the tiles and folds nothing; what it asks of the application —
 * one filter row that scopes EVERY tile, one state per tile — is what every board wrote by hand,
 * N readings that each built its own cut and mapped its own status (#30). Here the root holds the
 * period and gives it to its parts by context; a tile names the field the period cuts on (`over`,
 * each entity has its own date), and its reading ANDs that cut under its own criteria. A tile
 * that names no `over` is not cut — said in code, never by accident. What a tile reads is counted
 * and summed by the SERVER (`useListing`'s count, `usePivot`): never a page folded here.
 *
 * Three levels, as every root here: the root and its parts; the hooks (`useBoardListing`,
 * `useBoardPeriod`, `boardStateOf`) for a tile of the application's own — a table, a list, a
 * map — inside the same board; and web-ui's `Board` below them, for a board with no period.
 */

import type { Entity, EntityOperations } from "@sincpro/client-framework";
import {
  type AnyRecord,
  type Criteria,
  type Expression,
  merge,
  type Period,
} from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { explain } from "@sincpro/web-framework/core/explain";
import type { GroupLevel } from "@sincpro/web-framework/core/list";
import { useFramework } from "@sincpro/web-framework/react/context";
import { type Listing, useListing } from "@sincpro/web-framework/react/useListing";
import { usePivot } from "@sincpro/web-framework/react/usePivot";
import { pivotOf } from "@sincpro/web-framework/web/list/pivot";
import {
  Board,
  BoardStat,
  type BoardState,
  BoardStats,
  BoardTile,
  Chart,
  chartFromPivot,
  type ChartKind,
  COUNT_MEASURE,
  SegmentedControl,
  type Tone,
} from "@sincpro/web-ui";
import type { LucideIcon } from "lucide-react";
import { createContext, type ReactNode, useContext, useMemo, useState } from "react";

/**
 * A span a board may be read over: a period the server names (`dynamic.period("this_month")`,
 * read on ITS calendar and zone) or two days, both included.
 */
export type BoardPeriod = {
  id: string;
  label: string;
  range: Period | readonly [string, string];
};

const Scope = createContext<BoardPeriod | null>(null);

/** The period of the board around, or none outside a board. */
export function useBoardPeriod(): BoardPeriod | null {
  return useContext(Scope);
}

/** The cut a period makes on a field: `field between range`. */
export function periodCut<T extends AnyRecord>(
  period: BoardPeriod,
  over: string,
): Expression<T> {
  return { field: over, operator: "between", value: period.range } as Expression<T>;
}

export type BoardReadingOptions<T> = {
  /** The date the board's period cuts this reading on. Without it, the period does not. */
  over?: string;
  /** What this tile always asks: the period ANDs under it. */
  criteria?: Criteria<T>;
};

/**
 * A listing of `entity` as a board tile reads it: one row a page (the count and the question are
 * what a tile wants), cut by the board's period over `over`.
 */
export function useBoardListing<
  T extends AnyRecord,
  O extends EntityOperations = EntityOperations,
>(entity: Entity<T, O>, { over, criteria }: BoardReadingOptions<T> = {}): Listing<T, O> {
  const period = useBoardPeriod();
  const cut: Criteria<T> | undefined =
    period === null || over === undefined
      ? undefined
      : { selection: periodCut<T>(period, over) };
  const asked =
    cut === undefined ? criteria : criteria === undefined ? cut : merge<T>(criteria, cut);
  return useListing(entity, {
    pageSize: 1,
    ...(asked === undefined ? {} : { criteria: asked }),
  });
}

/**
 * web-ui's state of a tile from a reading: reading while it asks, the refusal in the server's
 * words when it failed — with «Reintentar» when there is a way to ask again.
 */
export function boardStateOf(
  reading: { status: string; error: unknown },
  retry?: () => void,
): BoardState {
  if (reading.status === "failed") {
    const said = explain(reading.error);
    return {
      status: "failed",
      sentence: said.sentence || said.heading,
      ...(retry === undefined ? {} : { onRetry: retry }),
    };
  }
  return reading.status === "ready" ? { status: "ready" } : { status: "loading" };
}

export type DashboardProps = {
  title: string;
  description?: ReactNode;
  /** The spans offered, in order; the first is read unless `defaultPeriod` says otherwise. */
  periods?: readonly BoardPeriod[];
  /** The period read first, by id, when the board holds it. */
  defaultPeriod?: string;
  /** The period on screen, by id, when the screen holds it (a window's `params`). */
  period?: string;
  onPeriodChange?: (id: string) => void;
  /** The headline figures: `Dashboard.Count`s, read before the tiles. */
  stats?: ReactNode;
  /** The tiles: `Dashboard.Chart`, or a web-ui `BoardTile` the screen reads itself. */
  children: ReactNode;
};

/** The root: the period row above every tile, and the period given to each. */
export function Dashboard({
  title,
  description,
  periods = [],
  defaultPeriod,
  period: controlled,
  onPeriodChange,
  stats,
  children,
}: DashboardProps) {
  const [own, setOwn] = useState(defaultPeriod ?? periods[0]?.id);
  const id = controlled ?? own;
  const period = useMemo(
    () => periods.find((one) => one.id === id) ?? periods[0] ?? null,
    [periods, id],
  );
  const choose = (next: string) => {
    if (controlled === undefined) setOwn(next);
    onPeriodChange?.(next);
  };
  return (
    <Scope.Provider value={period}>
      <Board
        title={title}
        {...(description === undefined ? {} : { description })}
        {...(periods.length < 2 || period === null
          ? {}
          : {
              filters: (
                <SegmentedControl
                  aria-label={frameworkCopy().board.period}
                  size="sm"
                  value={period.id}
                  onChange={choose}
                  options={periods.map((one) => ({ value: one.id, label: one.label }))}
                />
              ),
            })}
        {...(stats === undefined ? {} : { metrics: <BoardStats>{stats}</BoardStats> })}
      >
        {children}
      </Board>
    </Scope.Provider>
  );
}

type TileLook = { icon?: LucideIcon; hint?: ReactNode };

/** A headline figure: how many records of `entity` the period holds, counted by the server. */
function Count<T extends AnyRecord>({
  entity,
  over,
  criteria,
  label,
  icon,
  hint,
  hero,
  tone,
}: BoardReadingOptions<T> &
  TileLook & {
    entity: Entity<T>;
    label: string;
    /** The one figure the board leads with. */
    hero?: boolean;
    /** The state the figure means — say why in `hint`. */
    tone?: Tone;
  }) {
  const listing = useBoardListing(entity, {
    ...(over === undefined ? {} : { over }),
    ...(criteria === undefined ? {} : { criteria }),
  });
  const state = boardStateOf(listing, listing.reload);
  return (
    <BoardStat
      label={label}
      state={state}
      {...(listing.count === null ? {} : { value: listing.count.value })}
      {...(icon === undefined ? {} : { icon })}
      {...(hint === undefined ? {} : { hint })}
      {...(hero === undefined ? {} : { hero })}
      {...(tone === undefined ? {} : { tone })}
    />
  );
}

/**
 * A tile that crosses `entity` by two fields — the rows below, the columns as series — counted,
 * or added up by `measure`, by the server over the board's period.
 */
function ChartTile<T extends AnyRecord>({
  entity,
  over,
  criteria,
  title,
  icon,
  hint,
  description,
  rows,
  columns,
  measure,
  kind,
  span,
}: BoardReadingOptions<T> &
  TileLook & {
    entity: Entity<T>;
    title: string;
    description?: ReactNode;
    rows: GroupLevel;
    columns: GroupLevel;
    /** The field added up in each crossing; the count without it. */
    measure?: string;
    kind?: ChartKind;
    span?: 1 | 2 | "full";
  }) {
  const { locale } = useFramework();
  const listing = useBoardListing(entity, {
    ...(over === undefined ? {} : { over }),
    ...(criteria === undefined ? {} : { criteria }),
  });
  const measures = measure === undefined ? [] : [measure];
  const pivot = usePivot(listing, { rows, columns, measures });
  // The listing refused is the tile refused: the crossing never asks then.
  const state =
    listing.status === "failed"
      ? boardStateOf(listing, listing.reload)
      : boardStateOf(pivot.status === "idle" ? { ...pivot, status: "loading" } : pivot);
  const data =
    pivot.status !== "ready"
      ? null
      : chartFromPivot(
          pivotOf({
            crossed: pivot.crossed,
            byColumn: pivot.columns,
            rows,
            columns,
            measures: pivot.measures,
            meta: listing.meta,
            locale,
          }),
          { measure: measure ?? COUNT_MEASURE },
        );
  return (
    <BoardTile
      title={title}
      state={state}
      {...(icon === undefined ? {} : { icon })}
      {...(hint === undefined ? {} : { hint })}
      {...(description === undefined ? {} : { description })}
      {...(span === undefined ? {} : { span })}
    >
      {data === null ? null : (
        <Chart data={data} label={title} {...(kind === undefined ? {} : { kind })} />
      )}
    </BoardTile>
  );
}

Dashboard.Count = Count;
Dashboard.Chart = ChartTile;
