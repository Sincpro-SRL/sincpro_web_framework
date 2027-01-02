"use client";

import { numberTextOf, textOf } from "@sincpro/client-framework";
import {
  boxOf,
  calendarDateOf,
  categoriesOf,
  categoryOf,
  differenceOf,
  isDayField,
  operandOf,
  periodOf,
  pointOf,
  sameValue,
} from "@sincpro/client-framework/collections";
import {
  defaultFields,
  fieldLabelOf,
  type FieldName,
  keyTextOf,
  nameFieldOf,
  recordNameOf,
  valueAt,
  viewOf,
} from "@sincpro/client-framework/fields";
import type { Collection } from "@sincpro/client-framework/react";
import { summaryFieldsOf } from "@sincpro/client-framework/records";
import type { Expression, Meta } from "@sincpro/criteria";
import {
  askedOf,
  type CollectionCalendar,
  type CollectionCompare,
  type CollectionGantt,
  type CollectionMap,
  type CollectionPlan,
  type CollectionQueue,
  type CollectionReview,
  type CollectionTimeline,
} from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import type { RecordLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import { tonesOf } from "@sincpro/web-framework/domains/fields/entrypoints/internal";
import {
  type CompareField,
  ComparisonDelta,
  type ListCalendar,
  type ListCompare,
  type ListGantt,
  type ListPlan,
  type ListQueue,
  type ListReview,
  type ListTimeline,
  Tag,
  type Tone,
} from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * The catalog faces as web-ui's props: field names of the model become the functions those
 * faces take. The list still holds the page, the search, the order and the selection.
 *
 * Context: web-ui does not know what an invoice is. The framework does not draw a second
 * compare or queue. It maps `state` onto `categoryOf`, `amount_total` onto `same` and
 * `compare`, `invoice_date` onto `startOf`. A cell the screen already draws (`cells`) is
 * the same widget in the comparison.
 */

/** web-ui's calendar, Gantt and timeline take a `Date`. A missing value is an invalid one,
 *  which those faces already skip. */
const MISSING_DATE = new Date(NaN);

function queueLookOf<T extends object>(asked: {
  collection: Collection<T>;
  columns: readonly string[] | undefined;
  titleOf: (row: T) => string;
  queue: CollectionQueue<T> | undefined;
}): ListQueue<T> {
  const { collection, columns, titleOf, queue } = asked;
  const { meta, locale } = collection;
  const category = queue?.category;
  const partial =
    collection.paging === "pages"
      ? collection.page.hasPrevious || collection.page.hasNext
      : collection.hasMore || collection.capped;
  return {
    titleOf,
    partial,
    numbered: queue?.numbered ?? (queue?.options?.positionOf !== undefined || !partial),
    categoryOf:
      category === undefined ? undefined : (row: T) => categoryOf(meta, row, category),
    categories:
      category === undefined
        ? undefined
        : categoriesOf(meta, category, locale, collection.rows),
    metaOf: (row: T) => {
      const named = nameFieldOf(meta);
      const fact = shownOf<T>(meta, columns).find((name) => name !== named);
      if (fact === undefined) return "";
      return textOf(meta, fact, valueAt(meta, row, fact), locale) ?? "";
    },
    ...queue?.options,
  };
}

/** The fields on screen, all of them the structure's: the columns shown, or the ones it has. */
const shownOf = <T,>(meta: Meta | null | undefined, columns: readonly string[] | undefined) =>
  (columns ?? defaultFields(meta)) as readonly FieldName<T>[];

function toneOfRecord<T extends object>(
  collection: Collection<T>,
  { tones }: RecordLook<T>,
): ((row: T) => Tone) | undefined {
  const state = summaryFieldsOf(collection.meta, {}, collection.definition.summary).state;
  if (tones === undefined || state === undefined) return undefined;
  const ofState = tonesOf(tones, state);
  if (ofState === undefined) return undefined;
  return (row) => ofState[keyTextOf(valueAt(collection.meta, row, state))] ?? "neutral";
}

/** The plus a difference is read with; a minus comes with the number. */
const signOf = ({ isPositive }: { isPositive: boolean }) => (isPositive ? "+" : "");

function compareFieldsOf<T extends object>(
  collection: Collection<T>,
  { tones }: RecordLook<T>,
  names: readonly FieldName<T>[],
  cells: Readonly<Partial<Record<string, (row: T) => ReactNode>>> | undefined,
  compared: CollectionCompare<T> | undefined,
): CompareField<T>[] {
  const { meta, locale } = collection;
  return names.map((name) => {
    const view = viewOf(meta, name, locale);
    const fieldTones = tonesOf(tones, name);
    const cell = cells?.[name];
    const { numeric } = view;
    const read = (item: T) => valueAt(meta, item, name);
    const amount = (item: T) => operandOf(read(item));
    const best = compared?.best?.[name];
    const format = (value: string, currency?: string) =>
      textOf(meta, name, currency ? { amount: value, currency } : value, locale);
    const widget = compared?.widgets?.[name];
    return {
      id: name,
      label: view.label,
      value: (row) => textOf(meta, name, valueAt(meta, row, name), locale) ?? "",
      numeric,
      same: (one, other) =>
        numeric
          ? (differenceOf(read(one), read(other))?.change.isZero ??
            sameValue(read(one), read(other)))
          : sameValue(read(one), read(other)),
      ranked: numeric ? (item) => amount(item) !== null : undefined,
      compare:
        numeric && best
          ? (one, other) => {
              const left = amount(one),
                right = amount(other);
              // No candidate wins when the pool mixes currencies.
              if (!left || !right || left.currency !== right.currency) return Number.NaN;
              return left.amount.compare(right.amount) * (best === "min" ? 1 : -1);
            }
          : undefined,
      difference:
        numeric && compared?.delta?.includes(name)
          ? (item, reference) => {
              const difference = differenceOf(read(item), read(reference));
              if (!difference || difference.change.isZero) return null;
              const { change, percent, currency } = difference;
              const share =
                percent === null ? null : numberTextOf(percent.toString(), locale);
              return (
                <ComparisonDelta
                  change={`${signOf(change)}${format(change.toString(), currency) ?? ""}`}
                  percent={
                    percent === null || share === null
                      ? undefined
                      : `${signOf(percent)}${share}%`
                  }
                />
              );
            }
          : undefined,
      render:
        cell ??
        (fieldTones === undefined
          ? undefined
          : (row: T) => {
              const value = valueAt(meta, row, name);
              const word = textOf(meta, name, value, locale);
              return word === null ? null : (
                <Tag tone={fieldTones[keyTextOf(value)] ?? "neutral"}>{word}</Tag>
              );
            }),
      ...widget,
    };
  });
}

/** Each catalog face a list can draw, as web-ui's props; `undefined` for one it cannot. */
export type CatalogLooks<T extends object> = {
  titleOf: (row: T) => string;
  toneOf: ((row: T) => Tone) | undefined;
  queue: ListQueue<T> | undefined;
  compare: ListCompare<T, string> | undefined;
  review: ListReview<T> | undefined;
  calendar: ListCalendar<T> | undefined;
  gantt: ListGantt<T> | undefined;
  timeline: ListTimeline<T> | undefined;
  map: CollectionMap<T> | undefined;
  plan: ListPlan<T> | undefined;
};

/** The catalog faces this list can draw, from the screen's config and the model. */
export function catalogLooksOf<T extends object>(asked: {
  collection: Collection<T>;
  look: RecordLook<T>;
  columns: readonly string[] | undefined;
  cells: Readonly<Partial<Record<string, (row: T) => ReactNode>>> | undefined;
  queue: true | CollectionQueue<T> | undefined;
  compare: true | CollectionCompare<T> | undefined;
  review: true | CollectionReview<T> | undefined;
  calendar: CollectionCalendar<T> | undefined;
  gantt: CollectionGantt<T> | undefined;
  timeline: CollectionTimeline<T> | undefined;
  map: CollectionMap<T> | undefined;
  plan: CollectionPlan<T> | undefined;
  /** What the faces the list offers are told apart by. */
  offered: readonly string[];
}): CatalogLooks<T> {
  const { collection, look, columns, cells, offered } = asked;
  const { meta, locale } = collection;
  const titleOf = (row: T) => recordNameOf(meta, row, locale);
  const toneOf = toneOfRecord(collection, look);
  const queueAsked = askedOf(asked.queue);
  const compareAsked = askedOf(asked.compare);
  const reviewAsked = askedOf(asked.review);

  const queue: ListQueue<T> | undefined =
    queueAsked === undefined && !offered.includes("queue")
      ? undefined
      : queueLookOf({ collection, columns, titleOf, queue: queueAsked });

  // Both faces already name the record in the header. Keep explicit fields
  // and custom cells, even when the application also uses them as titles.
  const display = nameFieldOf(meta) as FieldName<T>;
  const names = shownOf<T>(meta, columns);
  const details = names.filter((name) => name !== display);
  const defaults = cells?.[display] || !details.length ? names : details;
  const compareNames =
    compareAsked?.fields ??
    (compareAsked?.widgets?.[display] ||
    compareAsked?.best?.[display] ||
    compareAsked?.delta?.includes(display)
      ? names
      : defaults);
  const compare: ListCompare<T, string> | undefined =
    compareAsked === undefined && !offered.includes("compare")
      ? undefined
      : {
          titleOf,
          fields: compareFieldsOf(collection, look, compareNames, cells, compareAsked),
          ...compareAsked?.options,
        };

  const reviewNames = reviewAsked?.fields ?? defaults;
  const review: ListReview<T> | undefined =
    reviewAsked === undefined && !offered.includes("review")
      ? undefined
      : {
          titleOf,
          fields: (row) =>
            reviewNames.map((name) => ({
              label: fieldLabelOf(meta, name, locale),
              value:
                cells?.[name]?.(row) ??
                textOf(meta, name, valueAt(meta, row, name), locale) ??
                "—",
            })),
          ...reviewAsked?.options,
        };

  const rangeFor = (face: CollectionTimeline<T> | CollectionCalendar<T>) =>
    face.range
      ? (start: Date, end: Date) => {
          collection.setViewport?.(periodOf(meta, face, start, end) as Expression<T>);
          face.options?.onRangeChange?.(start, end);
        }
      : face.options?.onRangeChange;
  const calendarAsked = asked.calendar;
  const calendarEnd = calendarAsked?.end;
  const calendar: ListCalendar<T> | undefined =
    calendarAsked === undefined
      ? undefined
      : {
          titleOf,
          startOf: (row) =>
            calendarDateOf(valueAt(meta, row, calendarAsked.start)) ?? MISSING_DATE,
          endOf:
            calendarEnd === undefined
              ? undefined
              : (row: T) => calendarDateOf(valueAt(meta, row, calendarEnd)),
          allDayOf: () => isDayField(meta, calendarAsked.start),
          toneOf,
          ...calendarAsked.options,
          onRangeChange: rangeFor(calendarAsked),
        };

  const ganttAsked = asked.gantt;
  const detail = ganttAsked?.detail;
  const gantt: ListGantt<T> | undefined =
    ganttAsked === undefined
      ? undefined
      : {
          titleOf,
          startOf: (row) =>
            calendarDateOf(valueAt(meta, row, ganttAsked.start)) ?? MISSING_DATE,
          endOf: (row) =>
            calendarDateOf(valueAt(meta, row, ganttAsked.end)) ??
            calendarDateOf(valueAt(meta, row, ganttAsked.start)) ??
            MISSING_DATE,
          nameHeader: fieldLabelOf(meta, nameFieldOf(meta), locale),
          // The task name can be a button. A table cell can itself be a link or button.
          detailOf:
            detail === undefined
              ? undefined
              : (row) => textOf(meta, detail, valueAt(meta, row, detail), locale),
          ...ganttAsked.options,
        };

  const timelineAsked = asked.timeline;
  const timeline: ListTimeline<T> | undefined =
    timelineAsked === undefined
      ? undefined
      : {
          titleOf,
          startOf: (row) =>
            calendarDateOf(valueAt(meta, row, timelineAsked.start)) ?? MISSING_DATE,
          endOf: (row) =>
            calendarDateOf(valueAt(meta, row, timelineAsked.end ?? timelineAsked.start)) ??
            calendarDateOf(valueAt(meta, row, timelineAsked.start)) ??
            MISSING_DATE,
          rowOf: (row) => categoryOf(meta, row, timelineAsked.row),
          rows: categoriesOf(meta, timelineAsked.row, locale, collection.rows),
          ...timelineAsked.options,
          onRangeChange: rangeFor(timelineAsked),
        };

  const planAsked = asked.plan;
  const plan: ListPlan<T> | undefined =
    planAsked === undefined
      ? undefined
      : {
          image: planAsked.image,
          label: planAsked.label,
          labelOf: titleOf,
          boxOf: (row) =>
            planAsked.boxOf?.(row) ??
            (planAsked.x === undefined || planAsked.y === undefined
              ? null
              : boxOf(
                  meta,
                  row,
                  planAsked.x,
                  planAsked.y,
                  planAsked.width,
                  planAsked.height,
                )),
          toneOf,
          onPlace: planAsked.onPlace,
          ...planAsked.options,
        };

  return {
    titleOf,
    toneOf,
    queue,
    compare,
    review,
    calendar,
    gantt,
    timeline,
    map: asked.map,
    plan,
  };
}

/** The place a map face reads: `at`, else the two coordinate fields. */
export function mapAtOf<T extends object>(
  collection: Collection<T>,
  asked: CollectionMap<T>,
): (row: T) => { lat: number; lng: number } | null {
  if (asked.at !== undefined) return asked.at;
  const lat = asked.lat;
  const lng = asked.lng;
  if (lat === undefined || lng === undefined) return () => null;
  return (row) => pointOf(collection.meta, row, lat, lng);
}
