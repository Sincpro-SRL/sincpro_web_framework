"use client";

/**
 * A dashboard: ONE period chosen above everything, and every tile reading its own collection over it
 * — figures, charts —, each saying in its own place whether it is reading, ready or refused.
 *
 *     <Dashboard title="Ventas y cobros" periods={PERIODS}
 *       metrics={<>
 *         <Dashboard.Count from={invoices} over="invoice_date" label="Facturas emitidas" />
 *         <Dashboard.Count from={payments} over="sent_on" label="Pagos recibidos" />
 *       </>}>
 *       <Dashboard.Chart from={invoices} over="invoice_date" title="Facturas por mes"
 *         rows={[["invoice_date", "month"]]} columns="state" />
 *     </Dashboard>
 *
 * Context: web-ui's `Board` draws the tiles and folds nothing; what it asks of the application —
 * one filter row that scopes EVERY tile, one state per tile — is what every board wrote by hand,
 * N readings that each built its own cut and mapped its own status (#30). Here the root holds the
 * period and gives it to its parts by context; a tile names the field the period cuts on (`over`,
 * each has its own date), and its reading ANDs that cut under its own criteria. A tile
 * that names no `over` is not cut — said in code, never by accident. What a tile reads is counted
 * and summed by whoever has the rows — a server, a file, rows in hand —: never a page folded here.
 *
 * Three levels, as every root here: the root and its parts; the hooks (`useBoardCollection`,
 * `useBoardPeriod`, `boardStateOf`) for a tile of the application's own — a table, a list, a
 * map — inside the same board; and web-ui's `Board` below them, for a board with no period.
 */

import { type Asking, refusalOf, type Splitting } from "@sincpro/client-framework";
import {
  askingOf,
  type PivotAxes,
  type PivotMeasures,
} from "@sincpro/client-framework/collections";
import {
  type Collection,
  ReadingsBoundary,
  useCollection,
} from "@sincpro/client-framework/react";
import type { CollectionFrom } from "@sincpro/client-framework/screens";
import { isDay } from "@sincpro/client-framework/values";
import {
  type Criteria,
  type Expression,
  type Fields,
  type Measure,
  merge,
  type Period,
} from "@sincpro/criteria";
import {
  type AutoReload,
  AutoReloadControl,
  type PressedGroup,
  useAutoReload,
  useFoldedPivot,
} from "@sincpro/web-framework/domains/collections/entrypoints";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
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

/**
 * The cut a period makes on a field: between the ends the server gives the one it names, and from
 * the first of two days up to the day after the last.
 *
 * Context: up to the day after the last, a period is whole over a date and over a date and time
 * alike, whatever version of the server reads it.
 *
 *     periodCut({ id: "june", label: "June", range: ["2026-06-01", "2026-06-30"] }, "sent_at")
 *       ->  { all: [ sent_at >= "2026-06-01", sent_at < "2026-07-01" ] }
 */
export function periodCut<T extends object>(
  period: BoardPeriod,
  over: string,
): Expression<T> {
  const { range } = period;
  if ("$" in range || !isDay(range[1]))
    return { field: over, operator: "between", value: range } as Expression<T>;
  const [first, last] = range;
  // In UTC, where every day has 24 hours.
  const next = new Date(Date.parse(last) + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  return {
    all: [
      { field: over, operator: ">=", value: first },
      { field: over, operator: "<", value: next },
    ],
  } as Expression<T>;
}

/**
 * What a tile reads: its own cut, and the date the board's period cuts it on.
 *
 * Context: whose fields they are is said by whoever has the rows (`from`), and never learnt from what
 * is asked of them (`NoInfer`), here and in every piece that is handed both: a misspelt one would be
 * taken for a field of another structure, and compile.
 */
export type BoardReadingOptions<T> = {
  /** The date the board's period cuts this reading on. Without it, the period does not. */
  over?: Fields<T>;
  /** What this tile always asks, `["state", "=", "paid"]`: the period ANDs under it. */
  criteria?: Asking<NoInfer<T>>;
};

/**
 * A collection of `entity` as a board tile reads it: one row a page (the count and the question are
 * what a tile wants), cut by the board's period over `over`.
 */
export function useBoardCollection<T extends object>(
  from: CollectionFrom<T>,
  { over, criteria }: BoardReadingOptions<T> = {},
): Collection<T> {
  const period = useBoardPeriod();
  const cut: Criteria<T> | undefined =
    period === null || over === undefined
      ? undefined
      : { selection: periodCut<T>(period, over) };
  const own = criteria && askingOf<T>(criteria);
  const asked = cut === undefined ? own : own === undefined ? cut : merge<T>(own, cut);
  return useCollection(from, {
    pageSize: 1,
    criteria: asked,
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
  if (reading.status === "failed")
    return { status: "failed", sentence: refusalOf(reading.error), onRetry: retry };
  return reading.status === "ready" ? { status: "ready" } : { status: "loading" };
}

/**
 * Whether a tile is reading the SAME question again: its figure stays until the answer — a
 * board read every thirty seconds would blink —, and another question (the period) still says
 * it is reading, so an old figure is never taken for the new period's.
 */
function useReadingAgain(status: string, question: unknown): boolean {
  const asked = JSON.stringify(question);
  const [answered, setAnswered] = useState<string | null>(null);
  if (status === "ready" && answered !== asked) setAnswered(asked);
  return status === "loading" && answered === asked;
}

/**
 * What a `<Dashboard>` takes: what it is called, the periods it offers, its figures and its
 * tiles.
 */
export type DashboardProps = {
  /** What the board is called. */
  title: string;
  /** What it is for, under its name. */
  description?: ReactNode;
  /** The spans offered, in order; the first is read unless `defaultPeriod` says otherwise. */
  periods?: readonly BoardPeriod[];
  /** The period read first, by id, when the board holds it. */
  defaultPeriod?: string;
  /** The period on screen, by id, when the screen holds it (a window's `params`). */
  period?: string;
  /** Another period was chosen, by its id: for the screen that holds it. */
  onPeriodChange?: (id: string) => void;
  /**
   * A button that reads every tile again.
   * Beside it, how often it does so alone: `true` lets the person choose, starting off;
   * `{ seconds: 30 }` starts on; `{ seconds: 30, choices: [] }` fixes it.
   * It waits while nobody looks at the tab (`useAutoReload`).
   */
  autoReload?: AutoReload | undefined;
  /** The headline figures: `Dashboard.Count`s, read before the tiles. */
  metrics?: ReactNode;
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
  autoReload,
  metrics,
  children,
}: DashboardProps) {
  const reloading = useAutoReload(autoReload);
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
    <ReadingsBoundary readings={reloading.readings}>
      <Scope.Provider value={period}>
        <Board
          title={title}
          description={description ?? undefined}
          filters={
            (periods.length < 2 || period === null) &&
            autoReload === undefined ? undefined : (
              <>
                {periods.length < 2 || period === null ? null : (
                  <SegmentedControl
                    aria-label={frameworkCopy().board.period}
                    size="sm"
                    value={period.id}
                    onChange={choose}
                    options={periods.map((one) => ({ value: one.id, label: one.label }))}
                  />
                )}
                {autoReload === undefined ? null : (
                  <AutoReloadControl options={autoReload} state={reloading} />
                )}
              </>
            )
          }
          metrics={metrics === undefined ? undefined : <BoardStats>{metrics}</BoardStats>}
        >
          {children}
        </Board>
      </Scope.Provider>
    </ReadingsBoundary>
  );
}

type TileLook = { icon?: LucideIcon; hint?: ReactNode };

/** What a `<Dashboard.Count>` takes: what is counted, and how the figure reads. */
export type DashboardCountProps<T extends object> = BoardReadingOptions<T> &
  TileLook & {
    /** What is counted: a collection, rows, or whatever answers for them. */
    from: CollectionFrom<T>;
    label: string;
    /** The one figure the board leads with. */
    hero?: boolean;
    /** The state the figure means — say why in `hint`. */
    tone?: Tone;
  };

/** A headline figure: how many the period holds, counted by whoever has them. */
function Count<T extends object>({
  from,
  over,
  criteria,
  label,
  icon,
  hint,
  hero,
  tone,
}: DashboardCountProps<T>) {
  const collection = useBoardCollection(from, {
    over,
    criteria,
  });
  const again = useReadingAgain(collection.status, collection.question);
  const state = boardStateOf(
    again ? { ...collection, status: "ready" } : collection,
    collection.reload,
  );
  return (
    <BoardStat
      label={label}
      state={state}
      value={collection.count?.value}
      icon={icon}
      hint={hint ?? undefined}
      hero={hero}
      tone={tone}
    />
  );
}

/** What a `<Dashboard.Chart>` takes: what is crossed by what, and how it is drawn. */
export type DashboardChartProps<
  T extends object,
  Name extends string = string,
> = BoardReadingOptions<T> &
  TileLook &
  Pick<PivotAxes<T, Name>, "order" | "limit" | "whereMeasures"> & {
    /** What is crossed: a collection, rows, or whatever answers for them. */
    from: CollectionFrom<T>;
    title: string;
    description?: ReactNode;
    /** What goes below: a mark, or a group of them, for each. */
    rows: Splitting<T>;
    /** The series. Without them there is one: what each row came to. */
    columns?: Splitting<T>;
    /** What is drawn of each crossing: a field, by the function its structure says, a figure of one's
     *  own (`measure.avg("amount")`), or one of `measures` by its name. Without it, how many — or the
     *  first of `measures`. */
    measure?: Fields<T> | Measure<NoInfer<T>> | NoInfer<Name>;
    /** The figures by their names, when the one drawn is made of others, or the rows come by one:
     *  `measures={{ Sold: measure.sum("amount") }} order="-Sold" limit={10}`. */
    measures?: PivotMeasures<T, Name>;
    kind?: ChartKind;
    span?: 1 | 2 | "full";
    /** A mark was pressed: the group it counted, with the question that opens its records and how it
     *  reads. Without it the marks are not buttons. */
    onOpenGroup?: (group: PressedGroup<T>) => void;
  };

/** The figure a tile draws, and the ones it asks for. One written alone is called what the tile is. */
function chartedOf<T extends object>({
  title,
  measure,
  measures,
}: Pick<DashboardChartProps<T>, "title" | "measure" | "measures">): {
  drawn: string;
  asked: PivotMeasures<T>;
} {
  if (measures !== undefined) {
    const names = Array.isArray(measures)
      ? (measures as readonly string[])
      : Object.keys(measures);
    return {
      drawn: typeof measure === "string" ? measure : (names[0] ?? COUNT_MEASURE),
      asked: measures,
    };
  }
  if (measure === undefined) return { drawn: COUNT_MEASURE, asked: [] };
  return typeof measure === "object"
    ? { drawn: title, asked: { [title]: measure } }
    : { drawn: measure, asked: [measure as Fields<T>] };
}

/**
 * A tile that crosses a collection — the rows below, the columns as series —, counted or worked out by
 * whoever has the rows and over the board's period:
 *
 *     <Dashboard.Chart from={sales} over="sold_on" title="What sold most"
 *       rows="product" measures={{ Sold: measure.sum("amount") }} order="-Sold" limit={10} />
 */
function ChartTile<T extends object, const Name extends string = never>({
  from,
  over,
  criteria,
  title,
  icon,
  hint,
  description,
  rows,
  columns,
  measure,
  measures,
  order,
  limit,
  whereMeasures,
  kind,
  span,
  onOpenGroup,
}: DashboardChartProps<T, Name>) {
  const collection = useBoardCollection(from, {
    over,
    criteria,
  });
  const { drawn, asked } = chartedOf<T>({ title, measure, measures });
  const { status, error, reload, pivot, opens, groupOf } = useFoldedPivot<T>(collection, {
    rows,
    columns,
    measures: asked,
    order,
    limit,
    whereMeasures,
  });
  const again = useReadingAgain(status, collection.question);
  // The collection refused is the tile refused: the crossing never asks then.
  const state =
    collection.status === "failed"
      ? boardStateOf(collection, collection.reload)
      : boardStateOf({ status: again ? "ready" : status, error }, reload);
  const data = useMemo(
    () => (pivot === null ? null : chartFromPivot(pivot, { measure: drawn })),
    [pivot, drawn],
  );
  return (
    <BoardTile
      title={title}
      state={state}
      icon={icon}
      hint={hint ?? undefined}
      description={description ?? undefined}
      span={span}
    >
      {data === null || (status !== "ready" && !again) ? null : (
        <Chart
          data={data}
          label={title}
          kind={kind}
          onPoint={
            onOpenGroup === undefined || !opens
              ? undefined
              : (row, column) => {
                  const group = groupOf(row, column);
                  if (group !== undefined) onOpenGroup(group);
                }
          }
        />
      )}
    </BoardTile>
  );
}

Dashboard.Count = Count;
Dashboard.Chart = ChartTile;
