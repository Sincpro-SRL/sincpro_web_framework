import type { AnyRecord, FieldMeta, Meta } from "@sincpro/criteria";

/**
 * Where a field's name lives: in the record, or — written `receipt.number` — in a value the record
 * embeds. Every function that takes a field's name takes either.
 *
 * | Of a name     | What it answers                                                       |
 * | ------------- | --------------------------------------------------------------------- |
 * | `fieldAt`     | the definition it is a field of, and its name there                   |
 * | `fieldMetaOf` | what the model says of it                                             |
 * | `valueAt`     | what a record holds in it                                             |
 * | `changeAt`    | what writing it changes of the record: the embedded value, whole      |
 * | `fieldPathOf`     | where the server points at it: `receipt/number`                       |
 *
 * Context: a part of an embedded value was read by its path and written by hand — the form put the
 * value back together, the state and the refusal of a part were looked for under the wrong name —,
 * so what the server refused of `receipt/number` was said nowhere near it.
 */

/** The field of the record and the rest of the path: `receipt.number` → `receipt`, `number`. */
function stepOf(name: string): { holder: string; part: string } {
  const dot = name.indexOf(".");
  return { holder: name.slice(0, dot), part: name.slice(dot + 1) };
}

const isRecord = (value: unknown): value is AnyRecord =>
  typeof value === "object" && value !== null;

/**
 * Where a name lives: a field of the model, or — written `recibo.numero` — a field of the
 * definition of a value it embeds. A name the model does not know lives in the model itself.
 */
export function fieldAt(
  meta: Meta | null | undefined,
  name: string,
): { meta: Meta | null | undefined; name: string } {
  if (!name.includes(".") || meta?.fields[name] !== undefined) return { meta, name };
  const { holder, part } = stepOf(name);
  const field = meta?.fields[holder];
  if (field?.kind !== "embedded" || field.many === true || !field.definition)
    return { meta, name };
  return fieldAt(field.definition, part);
}

/** What the model says of a name — a field, or a field of an embedded value — if it says it. */
export function fieldMetaOf(
  meta: Meta | null | undefined,
  name: string,
): FieldMeta | undefined {
  const place = fieldAt(meta, name);
  return place.meta?.fields[place.name];
}

/** The value a name holds in a record: a field, or a field of an embedded value
 *  (`recibo.numero`). */
export function valueAt(
  meta: Meta | null | undefined,
  record: Readonly<Record<string, unknown>> | null | undefined,
  name: string,
): unknown {
  if (record === null || record === undefined) return undefined;
  if (!name.includes(".") || meta?.fields[name] !== undefined || Object.hasOwn(record, name))
    return record[name];
  const { holder, part } = stepOf(name);
  const held = record[holder];
  return isRecord(held) ? valueAt(meta?.fields[holder]?.definition, held, part) : undefined;
}

/**
 * What writing `next` at `name` changes of a record: that field — or, for a part of an embedded
 * value, the value it is in, which is written back whole.
 *
 *     changeAt(meta, sale, "note", "Fragile")          -> { note: "Fragile" }
 *     changeAt(meta, sale, "receipt.number", "0042")   -> { receipt: { …sale.receipt, number: "0042" } }
 */
export function changeAt(
  meta: Meta | null | undefined,
  record: Readonly<Record<string, unknown>>,
  name: string,
  next: unknown,
): AnyRecord {
  if (fieldAt(meta, name).meta === meta) return { [name]: next };
  const { holder, part } = stepOf(name);
  const held = record[holder];
  const whole = isRecord(held) ? held : {};
  const change = changeAt(meta?.fields[holder]?.definition, whole, part, next);
  return { [holder]: { ...whole, ...change } };
}

/** Where the server points at a field (`pathOf`): `receipt.number` is `receipt/number`. */
export const fieldPathOf = (name: string): string => name.replaceAll(".", "/");
