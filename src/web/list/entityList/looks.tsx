"use client";

import { type AnyRecord, choiceLabelOf, type Meta } from "@sincpro/criteria";
import {
  amountOf,
  boxOf,
  categoriesOf,
  categoryOf,
  dateOf,
  isDayField,
  pointOf,
  sameValue,
} from "@sincpro/web-framework/core/catalog";
import {
  defaultFields,
  fieldAt,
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
import { Tag } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * The catalog faces as web-ui's props: field names of the model become the functions those
 * faces take. The list still holds the page, the search, the order and the selection.
 *
 * Context: web-ui does not know what an invoice is. The framework does not draw a second
 * compare or queue. It maps `state` onto `categoryOf`, `amount_total` onto `same` and
 * `amountOf`, `invoice_date` onto `startOf`. A cell the screen already draws (`cells`) is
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
  return {
    titleOf,
    numbered: queue?.numbered ?? true,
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
  best: EntityCompare<T>["best"],
): CompareField<T>[] {
  const { meta, locale } = listing;
  const tones = presentationOf(listing.entity).tones;
  return names.map((name) => {
    const view = viewOf(meta, name, locale);
    const fieldTones = tones?.[name as keyof T & string];
    const cell = cells?.[name];
    return {
      id: name,
      label: view.label,
      value: (row) => textOf(meta, name, valueAt(meta, row, name), locale) ?? "",
      same: (a, b) => sameValue(valueAt(meta, a, name), valueAt(meta, b, name)),
      amountOf: view.numeric ? (row: T) => amountOf(valueAt(meta, row, name)) : undefined,
      best: best?.[name],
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
    };
  });
}

export type CatalogLooks<T extends AnyRecord> = {
  titleOf: (row: T) => string;
  toneOf: ((row: T) => Tone) | undefined;
  queue: ListQueue<T> | undefined;
  compare: ListCompare<T> | undefined;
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
  calendar: EntityCalendar | undefined;
  gantt: EntityGantt | undefined;
  timeline: EntityTimeline | undefined;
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

  const compareNames = shownOf(meta, columns, compareAsked?.fields);
  const compare: ListCompare<T> | undefined =
    compareAsked === undefined && !views.includes("compare")
      ? undefined
      : {
          titleOf,
          fields: compareFieldsOf(listing, compareNames, cells, compareAsked?.best),
        };

  const reviewNames = shownOf(meta, columns, reviewAsked?.fields);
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
        };

  const calendarAsked = asked.calendar;
  const calendarEnd = calendarAsked?.end;
  const calendar: ListCalendar<T> | undefined =
    calendarAsked === undefined
      ? undefined
      : {
          titleOf,
          startOf: (row) => dateOf(valueAt(meta, row, calendarAsked.start)) ?? MISSING_DATE,
          endOf:
            calendarEnd === undefined
              ? undefined
              : (row: T) => dateOf(valueAt(meta, row, calendarEnd)),
          allDayOf: () => isDayField(meta, calendarAsked.start),
          toneOf,
        };

  const ganttAsked = asked.gantt;
  const gantt: ListGantt<T> | undefined =
    ganttAsked === undefined
      ? undefined
      : {
          titleOf,
          startOf: (row) => dateOf(valueAt(meta, row, ganttAsked.start)) ?? MISSING_DATE,
          endOf: (row) =>
            dateOf(valueAt(meta, row, ganttAsked.end)) ??
            dateOf(valueAt(meta, row, ganttAsked.start)) ??
            MISSING_DATE,
        };

  const timelineAsked = asked.timeline;
  const timeline: ListTimeline<T> | undefined =
    timelineAsked === undefined
      ? undefined
      : {
          titleOf,
          startOf: (row) => dateOf(valueAt(meta, row, timelineAsked.start)) ?? MISSING_DATE,
          endOf: (row) =>
            dateOf(valueAt(meta, row, timelineAsked.end ?? timelineAsked.start)) ??
            dateOf(valueAt(meta, row, timelineAsked.start)) ??
            MISSING_DATE,
          rowOf: (row) => categoryOf(meta, row, timelineAsked.row),
          rows: categoriesOf(meta, timelineAsked.row, locale)?.map((one) => ({
            id: one.id,
            label: one.label,
          })),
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
