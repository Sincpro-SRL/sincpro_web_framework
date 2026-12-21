import { Money } from "@sincpro/client-framework";
import { choiceLabelOf, type Meta } from "@sincpro/criteria";
import { fieldAt, fieldMetaOf, valueAt } from "@sincpro/web-framework/core/present";

/**
 * How a record's fields become the catalog faces: a day, a figure, a lane, a place.
 *
 * Context: web-ui's compare, queue, calendar and map take FUNCTIONS over `T`. The framework
 * is the one that knows the model, so it reads those functions from field names — never a
 * second copy of the record, never a fold of the page. A date is a local day; an amount is
 * the number behind the text; a choice's lanes keep the model's order, including an empty
 * one.
 */

/** A place on Earth, as the map contract reads it. */
export type CatalogPoint = { lat: number; lng: number };

/** A box on a drawing, in percent of the image. */
export type CatalogBox = { x: number; y: number; w: number; h: number };

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * The moment a value names. A `date` is a local day — `2026-03-01` is the 1st here, never
 * UTC midnight that can fall on the day before. An instant is the instant. Anything else
 * is missing.
 */
export function dateOf(value: unknown): Date | undefined {
  if (value instanceof Date) return Number.isNaN(+value) ? undefined : value;
  if (typeof value !== "string" || value === "") return undefined;
  const day = DAY.exec(value);
  if (day !== null) return new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]));
  const instant = new Date(value);
  return Number.isNaN(+instant) ? undefined : instant;
}

/** The number behind a value: a figure, an exact decimal as text, or money's amount. */
export function amountOf(value: unknown): number | null {
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "string" && value !== "") {
    const amount = Number(value);
    return Number.isNaN(amount) ? null : amount;
  }
  if (Money.isMoney(value)) return amountOf(value.amount);
  if (typeof value === "object" && value !== null && "amount" in value)
    return amountOf((value as { amount: unknown }).amount);
  return null;
}

/** Whether two records hold the same datum — the raw value, never the formatted text. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || a === undefined || b === undefined) return false;
  if (typeof a !== "object" || typeof b !== "object") return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The lanes a choice declares, in the model's order. `undefined` when the field is not a
 *  choice: the queue then takes the lanes from the records on the page. */
export function categoriesOf(
  meta: Meta | null | undefined,
  name: string,
  locale?: string,
): { id: string; label: string }[] | undefined {
  const place = fieldAt(meta, name);
  const choices = place.meta?.fields[place.name]?.choices;
  if (choices === undefined || choices.length === 0) return undefined;
  return choices.map((value) => ({
    id: String(value),
    label: choiceLabelOf(place.meta, place.name, value, locale),
  }));
}

/** The category a record waits in: the field's value as text. Empty when it has none. */
export function categoryOf(
  meta: Meta | null | undefined,
  record: Readonly<Record<string, unknown>>,
  name: string,
): string {
  const value = valueAt(meta, record, name);
  return value === null || value === undefined ? "" : String(value);
}

function coordOf(value: unknown): number | null {
  const amount = amountOf(value);
  return amount === null ? null : amount;
}

/** A coordinate from two fields. `null` when either is missing: the record is unplaced. */
export function pointOf(
  meta: Meta | null | undefined,
  record: Readonly<Record<string, unknown>>,
  lat: string,
  lng: string,
): CatalogPoint | null {
  const north = coordOf(valueAt(meta, record, lat));
  const east = coordOf(valueAt(meta, record, lng));
  if (north === null || east === null) return null;
  return { lat: north, lng: east };
}

/** A box from percent fields. Width and height default to 10. `null` when x or y is missing. */
export function boxOf(
  meta: Meta | null | undefined,
  record: Readonly<Record<string, unknown>>,
  x: string,
  y: string,
  w?: string,
  h?: string,
): CatalogBox | null {
  const left = coordOf(valueAt(meta, record, x));
  const top = coordOf(valueAt(meta, record, y));
  if (left === null || top === null) return null;
  return {
    x: left,
    y: top,
    w: (w === undefined ? null : coordOf(valueAt(meta, record, w))) ?? 10,
    h: (h === undefined ? null : coordOf(valueAt(meta, record, h))) ?? 10,
  };
}

/** Whether the field is a calendar day (not an instant). */
export function isDayField(meta: Meta | null | undefined, name: string): boolean {
  return fieldMetaOf(meta, name)?.type === "date";
}
