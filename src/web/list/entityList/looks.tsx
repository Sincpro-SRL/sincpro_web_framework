"use client";

import { type AnyRecord, choiceLabelOf, type Expression, type Meta } from "@sincpro/criteria";
import {
  boxOf,
  calendarDateOf,
  categoriesOf,
  categoryOf,
  isDayField,
  periodOf,
  pointOf,
  sameValue,
} from "@sincpro/web-framework/core/catalog";
import { differenceOf, operandOf } from "@sincpro/web-framework/core/comparison";
import {
  defaultFields,
  fieldAt,
  fieldMetaOf,
  isMoneyDefinition,
  numberTextOf,
  textOf,
  valueAt,
  viewOf,
} from "@sincpro/web-framework/core/present";
import { summaryFieldsOf } from "@sincpro/web-framework/core/summary";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import type {
  EntityCalendar,
  EntityCompare,
  EntityGantt,
  EntityMap,
  EntityPlan,
  EntityQueue,
  EntityReview,
  EntityTimeline,
} from "@sincpro/web-framework/web/list/entityList/props";
import { askedOf } from "@sincpro/web-framework/web/list/entityList/props";
import { presentationOf } from "@sincpro/web-framework/web/list/presentation";
import type {
  CompareField,
  ListCalendar,
  ListCompare,
  ListGantt,
  ListPlan,
  ListQueue,
  ListReview,
  ListTimeline,
  Tone,
} from "@sincpro/web-ui";
import { ComparisonDelta, Tag } from "@sincpro/web-ui";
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

function titleOfRecord<T extends AnyRecord>(
  listing: Listing<T>,
  idOf: (row: T) => string,
): (row: T) => string {
  const { meta, locale } = listing;
  const display = meta?.display || meta?.identity || "id";
  return (row) => textOf(meta, display, valueAt(meta, row, display), locale) ?? idOf(row);
}

/** web-ui's calendar, Gantt and timeline take a `Date`. A missing value is an invalid one,
 *  which those faces already skip. */
const MISSING_DATE = new Date(NaN);

function queueLookOf<T extends AnyRecord>(asked: {
  listing: Listing<T>;
  columns: readonly string[] | undefined;
  titleOf: (row: T) => string;
  queue: EntityQueue<T> | undefined;
}): ListQueue<T> {
  const { listing, columns, titleOf, queue } = asked;
  const { meta, locale } = listing;
  const category = queue?.category;
  const partial =
    listing.paging === "pages"
      ? listing.page.hasPrev || listing.page.hasNext
      : listing.hasMore || listing.capped;
  return {
    titleOf,
    partial,
    numbered: queue?.numbered ?? (queue?.options?.positionOf !== undefined || !partial),
    categoryOf:
      category === undefined ? undefined : (row: T) => categoryOf(meta, row, category),
    categoryLabel:
      category === undefined
        ? undefined
        : (id: string) => {
            const place = fieldAt(meta, category);
            return id === "" ? id : choiceLabelOf(place.meta, place.name, id, locale);
          },
    categories: category === undefined ? undefined : categoriesOf(meta, category, locale),
    metaOf: (row: T) => {
      const display = meta?.display || meta?.identity || "id";
      const fact = shownOf(meta, columns, undefined).find((name) => name !== display);
      if (fact === undefined) return "";
      return textOf(meta, fact, valueAt(meta, row, fact), locale) ?? "";
    },
    ...queue?.options,
  };
}

function shownOf(
  meta: Meta | null | undefined,
  columns: readonly string[] | undefined,
  asked: readonly string[] | undefined,
): readonly string[] {
  return asked ?? columns ?? defaultFields(meta);
}

function toneOfRecord<T extends AnyRecord>(
  listing: Listing<T>,
): ((row: T) => Tone) | undefined {
  const tones = presentationOf(listing.entity).tones;
  const state = summaryFieldsOf(listing.meta, {}, listing.entity.summary).state;
  if (tones === undefined || state === undefined) return undefined;
  const ofState = tones[state as keyof T & string];
  if (ofState === undefined) return undefined;
  return (row) => ofState[String(valueAt(listing.meta, row, state))] ?? "neutral";
}

function compareFieldsOf<T extends AnyRecord>(
  listing: Listing<T>,
  names: readonly string[],
  cells: Readonly<Partial<Record<string, (row: T) => ReactNode>>> | undefined,
  config: EntityCompare<T> | undefined,
): CompareField<T>[] {
  const { meta, locale } = listing;
  const tones = presentationOf(listing.entity).tones;
  return names.map((name) => {
    const view = viewOf(meta, name, locale);
    const fieldTones = tones?.[name as keyof T & string];
    const cell = cells?.[name];
    const numeric = view.numeric || isMoneyDefinition(fieldMetaOf(meta, name)?.definition);
    const read = (item: T) => valueAt(meta, item, name);
    const amount = (item: T) => operandOf(read(item));
    const best = config?.best?.[name];
    const format = (value: string, currency?: string) =>
      textOf(meta, name, currency ? { amount: value, currency } : value, locale);
    const widget = config?.widgets?.[name];
    return {
      id: name,
      label: view.label,
      value: (row) => textOf(meta, name, valueAt(meta, row, name), locale) ?? "",
      numeric,
      same: (a, b) =>
        numeric
          ? (differenceOf(read(a), read(b))?.change.isZero ?? sameValue(read(a), read(b)))
          : sameValue(read(a), read(b)),
      ranked: numeric ? (item) => amount(item) !== null : undefined,
      compare:
        numeric && best
          ? (a, b) => {
              const left = amount(a),
                right = amount(b);
              // No candidate wins when the pool mixes currencies.
              if (!left || !right || left.currency !== right.currency) return Number.NaN;
              return left.amount.compare(right.amount) * (best === "min" ? 1 : -1);
            }
          : undefined,
      difference:
        numeric && config?.delta?.includes(name)
          ? (item, reference) => {
              const diff = differenceOf(read(item), read(reference));
              if (!diff || diff.change.isZero) return null;
              const sign = diff.change.isPositive ? "+" : "";
              return (
                <ComparisonDelta
                  change={
                    <>
                      {sign}
                      {format(diff.change.toString(), diff.currency)}
                    </>
                  }
                  percent={
                    diff.percent === null
                      ? undefined
                      : (diff.percent.isPositive ? "+" : "") +
                        numberTextOf(diff.percent.toString(), locale) +
                        "%"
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
                <Tag tone={fieldTones[String(value)] ?? "neutral"}>{word}</Tag>
              );
            }),
      ...widget,
    };
  });
}

export type CatalogLooks<T extends AnyRecord> = {
  titleOf: (row: T) => string;
  toneOf: ((row: T) => Tone) | undefined;
  queue: ListQueue<T> | undefined;
  compare: ListCompare<T, string> | undefined;
  review: ListReview<T> | undefined;
  calendar: ListCalendar<T> | undefined;
  gantt: ListGantt<T> | undefined;
  timeline: ListTimeline<T> | undefined;
  map: EntityMap<T> | undefined;
  plan: ListPlan<T> | undefined;
};

/** The catalog faces this list can draw, from the screen's config and the model. */
export function catalogLooksOf<T extends AnyRecord>(asked: {
  listing: Listing<T>;
  idOf: (row: T) => string;
  columns: readonly string[] | undefined;
  cells: Readonly<Partial<Record<string, (row: T) => ReactNode>>> | undefined;
  queue: true | EntityQueue<T> | undefined;
  compare: true | EntityCompare<T> | undefined;
  review: true | EntityReview<T> | undefined;
  calendar: EntityCalendar<T> | undefined;
  gantt: EntityGantt<T> | undefined;
  timeline: EntityTimeline<T> | undefined;
  map: EntityMap<T> | undefined;
  plan: EntityPlan<T> | undefined;
  views: readonly string[];
}): CatalogLooks<T> {
  const { listing, idOf, columns, cells, views } = asked;
  const { meta, locale } = listing;
  const titleOf = titleOfRecord(listing, idOf);
  const toneOf = toneOfRecord(listing);
  const queueAsked = askedOf(asked.queue);
  const compareAsked = askedOf(asked.compare);
  const reviewAsked = askedOf(asked.review);

  const queue: ListQueue<T> | undefined =
    queueAsked === undefined && !views.includes("queue")
      ? undefined
      : queueLookOf({ listing, columns, titleOf, queue: queueAsked });

  // Both faces already name the record in the header. Keep explicit fields
  // and custom cells, even when the application also uses them as titles.
  const display = meta?.display || meta?.identity || "id";
  const names = shownOf(meta, columns, undefined);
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
    compareAsked === undefined && !views.includes("compare")
      ? undefined
      : {
          titleOf,
          fields: compareFieldsOf(listing, compareNames, cells, compareAsked),
          ...compareAsked?.options,
        };

  const reviewNames = reviewAsked?.fields ?? defaults;
  const review: ListReview<T> | undefined =
    reviewAsked === undefined && !views.includes("review")
      ? undefined
      : {
          titleOf,
          fields: (row) =>
            reviewNames.map((name) => ({
              label: viewOf(meta, name, locale).label,
              value:
                cells?.[name]?.(row) ??
                textOf(meta, name, valueAt(meta, row, name), locale) ??
                "—",
            })),
          ...reviewAsked?.options,
        };

  const rangeFor = (face: EntityTimeline<T> | EntityCalendar<T>) =>
    face.range
      ? (start: Date, end: Date) => {
          listing.setViewport?.(periodOf(meta, face, start, end) as Expression<T>);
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
          nameHeader: viewOf(meta, meta?.display || meta?.identity || "id", locale).label,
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
          rows: categoriesOf(meta, timelineAsked.row, locale)?.map((one) => ({
            id: one.id,
            label: one.label,
          })),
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
              : boxOf(meta, row, planAsked.x, planAsked.y, planAsked.w, planAsked.h)),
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
export function mapAtOf<T extends AnyRecord>(
  listing: Listing<T>,
  asked: EntityMap<T>,
): (row: T) => { lat: number; lng: number } | null {
  if (asked.at !== undefined) return asked.at;
  const lat = asked.lat;
  const lng = asked.lng;
  if (lat === undefined || lng === undefined) return () => null;
  return (row) => pointOf(listing.meta, row, lat, lng);
}
