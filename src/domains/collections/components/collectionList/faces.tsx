"use client";

import { textOf } from "@sincpro/client-framework";
import type { FaceName } from "@sincpro/client-framework/collections";
import { keyTextOf, valueAt } from "@sincpro/client-framework/fields";
import type { AnyRecord } from "@sincpro/criteria";
import {
  type CollectionCalendar,
  type CollectionCompare,
  type CollectionFace,
  type CollectionGantt,
  type CollectionMap,
  type CollectionPlan,
  type CollectionQueue,
  type CollectionReview,
  type CollectionTimeline,
  EVERY_FACE,
} from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { SetOnMap } from "@sincpro/web-framework/domains/collections/components/collectionList/SetOnMap";
import { listPart } from "@sincpro/web-framework/domains/collections/components/collectionList/state";
import {
  type NoProps,
  resolveParts,
} from "@sincpro/web-framework/domains/common/entrypoints";
import {
  List,
  type ListSet,
  type Pivot as FoldedPivot,
  type RowAction,
} from "@sincpro/web-ui";
import type { ReactNode } from "react";

/* The faces of a list: the same set, read several ways. */

/** No row offers anything. */
const NO_ACTIONS = (): readonly RowAction[] => [];

/** Columns: the fields shown, their totals at the foot, the row's actions, a grip to reorder. */
export const Table = listPart<NoProps>(
  "Table",
  (_props, { face }) => (
    <List.Table<AnyRecord>
      columns={face.columns}
      arrangeable={face.arrangeable}
      columnLayout={face.columnsLayout}
      onColumnLayoutChange={face.arrangeColumns}
      totals={face.totalled ? true : undefined}
      rowActions={face.rowActions}
      onReorder={face.reorder}
      tree={face.tree}
      detail={face.detail}
    />
  ),
  "table",
);

/** A name and its facts per row: what a narrow panel wants — and the same row actions as the
 *  table, at the row's end: a list written with rows alone loses none. */
export const Rows = listPart<NoProps>(
  "Rows",
  (_props, { face }) => (
    <List.Rows<AnyRecord> row={face.rowOf} rowActions={face.rowActions} />
  ),
  "rows",
);

/** A spreadsheet of the page: every cell a value, the states in their tones. */
export const Sheet = listPart<NoProps>(
  "Sheet",
  (_props, { face, meta, locale }) => (
    <List.Sheet<AnyRecord>
      // The set comes in pages (50 by default): the sheet grows with its page, as the table
      // does, instead of web-ui's fixed box — which suits a sheet of thousands, not a page.
      height="auto"
      columns={face.sheetColumns}
      // Missing is what holds nothing; a note left empty was written so, and reads as a blank.
      cell={(row, column) => {
        const value = valueAt(meta, row, column.id);
        return value == null ? null : (textOf(meta, column.id, value, locale) ?? "");
      }}
      // The tones the application gave its choices (`RecordLook.tones`): the same
      // colour a state has in the table, the record and its tag.
      tone={(row, column) => {
        const tones = face.tones?.[column.id];
        const value = keyTextOf(valueAt(meta, row, column.id));
        return tones === undefined || value === "" ? undefined : (tones[value] ?? "neutral");
      }}
    />
  ),
  "sheet",
);

/** What the pivot's face holds until something was crossed. */
const NOTHING_CROSSED: FoldedPivot = {
  rows: { levels: [], keys: [] },
  columns: { levels: [], keys: [] },
  measures: [],
  cell: () => undefined,
};

/** The set crossed by two sides, counted by whoever has the rows (`CollectionList pivot`). A figure
 *  pressed hands the group it counted (`onOpenGroup`). */
export const Pivot = listPart<NoProps>(
  "Pivot",
  (_props, { face }) => (
    <List.Pivot<AnyRecord>
      folded={face.folded ?? NOTHING_CROSSED}
      onCell={face.openCrossing}
    />
  ),
  "pivot",
);

/** Cards: their own (`RecordLook.card`), else web-ui's made of the row. */
export const Board = listPart<NoProps>(
  "Board",
  (_props, { face }) => <List.Board<AnyRecord> card={face.cardOfRow} />,
  "board",
);

/** A grid of pictures — a till's products, a shop's items. */
export const Tiles = listPart<NoProps>(
  "Tiles",
  (_props, { face }) => <List.Tiles<AnyRecord> card={face.tileOfRow} />,
  "tiles",
);

/**
 * Records waiting in lanes. The lane is a field (`category="state"`); inside it the order
 * is the list's, so the first numbered record is the first of the page. A grouped list
 * uses its groups as lanes.
 */
export const Queue = listPart<CollectionQueue>(
  "Queue",
  (_props, { catalog }) => {
    const look = catalog.queue;
    if (look === undefined) return null;
    return <List.Queue<AnyRecord> {...look} />;
  },
  "queue",
);

/** Chosen records side by side. The selection stays the list's. */
export const Compare = listPart<CollectionCompare>(
  "Compare",
  (_props, { catalog }) =>
    catalog.compare === undefined ? null : (
      <List.Compare<AnyRecord, string> {...catalog.compare} />
    ),
  "compare",
);

/** Walk the page one record at a time. */
export const Review = listPart<CollectionReview>(
  "Review",
  (_props, { catalog }) =>
    catalog.review === undefined ? null : <List.Review<AnyRecord> {...catalog.review} />,
  "review",
);

/** What a `<CollectionList.Calendar>` takes: what the list's own `calendar` did not say. */
export type ListCalendarProps<T extends object = AnyRecord> = Partial<CollectionCalendar<T>>;

/** When each record of the page happens. */
export const Calendar = listPart<ListCalendarProps>(
  "Calendar",
  (_props, { catalog }) =>
    catalog.calendar === undefined ? null : (
      <List.Calendar<AnyRecord> {...catalog.calendar} />
    ),
  "calendar",
);

/** What a `<CollectionList.Gantt>` takes: what the list's own `gantt` did not say. */
export type ListGanttProps<T extends object = AnyRecord> = Partial<CollectionGantt<T>>;

/** Each record of the page as a span. */
export const Gantt = listPart<ListGanttProps>(
  "Gantt",
  (_props, { catalog }) =>
    catalog.gantt === undefined ? null : <List.Gantt<AnyRecord> {...catalog.gantt} />,
  "gantt",
);

/** What a `<CollectionList.Timeline>` takes: what the list's own `timeline` did not say. */
export type ListTimelineProps<T extends object = AnyRecord> = Partial<CollectionTimeline<T>>;

/** Records of the page in rows across time. */
export const Timeline = listPart<ListTimelineProps>(
  "Timeline",
  (_props, { catalog }) =>
    catalog.timeline === undefined ? null : (
      <List.Timeline<AnyRecord> {...catalog.timeline} />
    ),
  "timeline",
);

/** What a `<CollectionList.Map>` takes: where each record is, or a map of the application's own. */
export type ListMapProps<T extends object = AnyRecord> = CollectionMap<T> & {
  /** The application's own map, drawn from the same set. */
  children?: (set: ListSet<T>) => ReactNode;
};

/**
 * Records on a map. Empty, it draws web-ui's `RecordMap` from `map={{ lat, lng }}`.
 * Children draw the application's own map from the same set — Leaflet stays optional.
 */
export const MapFace = listPart<ListMapProps>(
  "Map",
  (props, { catalog, collection }) => {
    // What the part says of itself is in it already (`askedByFaces`).
    const asked = catalog.map;
    if (asked === undefined && props.children === undefined) return null;
    return (
      <List.Map wide>
        {props.children ??
          ((set: ListSet<AnyRecord>) =>
            asked === undefined ? null : (
              <SetOnMap
                set={set}
                collection={collection}
                asked={asked}
                titleOf={catalog.titleOf}
                toneOf={catalog.toneOf}
              />
            ))}
      </List.Map>
    );
  },
  "map",
);

/** What a `<CollectionList.Plan>` takes: what the list's own `plan` did not say. */
export type ListPlanProps<T extends object = AnyRecord> = Partial<CollectionPlan<T>>;

/** Records on a drawing of the place. */
export const Plan = listPart<ListPlanProps>(
  "Plan",
  (_props, { catalog }) =>
    catalog.plan === undefined ? null : <List.Plan<AnyRecord> {...catalog.plan} />,
  "plan",
);

/** A face the screen draws, as web-ui's `List.Present`. */
const Own = listPart<{ of: CollectionFace<AnyRecord> }>("Own", ({ of }, { face }) => (
  <List.Present<AnyRecord> id={of.id} label={of.label} icon={of.icon} wide={of.wide}>
    {(set: ListSet<AnyRecord>) =>
      of.render({ ...set, actionsOf: face.rowActions ?? NO_ACTIONS })
    }
  </List.Present>
));

/** The built-in faces, by their name. */
const BUILT_IN = {
  table: Table,
  rows: Rows,
  sheet: Sheet,
  pivot: Pivot,
  board: Board,
  tiles: Tiles,
  queue: Queue,
  compare: Compare,
  review: Review,
  calendar: Calendar,
  gantt: Gantt,
  timeline: Timeline,
  map: MapFace,
  plan: Plan,
} satisfies Record<FaceName, unknown>;

/** Every face the list offers (`faces`), in order, the screen's own among the built-in ones. */
export const Faces = listPart<NoProps>(
  "Faces",
  (_props, state) =>
    resolveParts(
      state.faces.together.map((one) => {
        if (typeof one !== "string") return <Own key={one.id} of={one} />;
        const BuiltIn = BUILT_IN[one];
        return <BuiltIn key={one} />;
      }),
      state,
    ),
  EVERY_FACE,
);
