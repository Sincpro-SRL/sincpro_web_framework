import { isCollection, totalOf } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { isEmptyValue } from "@sincpro/web-framework/core/emptyValue";
import { fieldKindOf } from "@sincpro/web-framework/core/fieldKind";
import { fieldMetaOf, recordWith, valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { fieldStateOf, type FieldStates } from "@sincpro/web-framework/core/fieldState";
import { recordKeyOf } from "@sincpro/web-framework/core/identity";
import { isMoneyDefinition } from "@sincpro/web-framework/core/present";
import { relationFieldOf, writtenFieldsOf } from "@sincpro/web-framework/core/relation";

/*
 * What a record lacks: to be saved, to reach its next stage, to take a change made on many at once. The
 * same hints every time (`fieldStateOf`), and one answer to «is it empty» for every kind of field.
 */

/**
 * Whether a record says nothing in a field — by its name or by its path (`receipt.number`) —, read
 * by what the field is: a relation to one is its key, for the record beside it comes only when the
 * read expands it; one to several, its records; a money, its amount; any other value the record
 * embeds says nothing when none of its parts does.
 *
 *     isEmptyField(saleMeta, "customer", { customer_id: "C-1" })                   -> false
 *     isEmptyField(saleMeta, "total", { total: { amount: null, currency: "BOB" } }) -> true
 */
export function isEmptyField(
  meta: Meta | null | undefined,
  name: string,
  values: AnyRecord,
): boolean {
  const relation = relationFieldOf(meta, name);
  const isKeyed = relation?.many === false && fieldMetaOf(meta, relation.key) !== undefined;
  const held = valueAt(meta, values, isKeyed ? relation.key : name);
  if (isCollection(held)) return totalOf(held).value === 0;
  const definition = fieldMetaOf(meta, name)?.definition;
  if (isKeyed || definition == null || typeof held !== "object" || held === null)
    return isEmptyValue(held);
  if (Array.isArray(held)) return held.length === 0;
  const parts = held as AnyRecord;
  return isMoneyDefinition(definition)
    ? isEmptyValue(parts["amount"])
    : Object.keys(parts).every((part) => isEmptyField(definition, part, parts));
}

/**
 * What is missing before it can be saved: each required, visible, editable field left empty, once —
 * a relation to one by its key, the name it is written by.
 *
 * Of a value the record embeds, its own parts by their path, when it is asked for or something of
 * it is written: half a receipt lacks `receipt.number`, and none at all lacks nothing.
 */
export function missingOf(
  meta: Meta | null | undefined,
  values: AnyRecord,
  fromServer?: FieldStates,
): string[] {
  return writtenFieldsOf(meta).flatMap((name) => missingAt(meta, name, values, fromServer));
}

/** What a record lacks at `name`: nothing while nobody can write it, or nobody asks for it. */
function missingAt(
  meta: Meta | null | undefined,
  name: string,
  values: AnyRecord,
  fromServer: FieldStates | undefined,
): string[] {
  const { readonly, required, visible } = fieldStateOf(meta, name, values, fromServer);
  if (!visible || readonly) return [];
  return required || !isEmptyField(meta, name, values)
    ? unwrittenOf(meta, name, values, fromServer)
    : [];
}

/** What is left to write of a field that has to be there: itself, or the parts it lacks. */
function unwrittenOf(
  meta: Meta | null | undefined,
  name: string,
  values: AnyRecord,
  fromServer?: FieldStates,
): string[] {
  const kind = fieldKindOf(meta, name);
  const parts =
    kind.kind === "embedded" ? writtenFieldsOf(fieldMetaOf(meta, name)?.definition) : [];
  const lacking = parts.flatMap((part) =>
    missingAt(meta, `${name}.${part}`, values, fromServer),
  );
  if (lacking.length > 0) return lacking;
  return isEmptyField(meta, name, values) && !isUnread(meta, name, values) ? [name] : [];
}

/** Whether a stored record was read without its related ones: it may hold some, and nobody could
 *  add what the screen does not have. */
function isUnread(meta: Meta | null | undefined, name: string, values: AnyRecord): boolean {
  const isRelated =
    meta?.fields[name]?.kind === "relation" && meta.fields[name].many === true;
  return isRelated && values[name] === undefined && recordKeyOf(meta, values) !== "";
}

/** Why a change was not even sent for one record: it is that record's failure, in the copy's words. */
export class NotChangeable extends Error {
  constructor(sentence: string) {
    super(sentence);
    this.name = "NotChangeable";
  }
}

/**
 * What keeps `values` — each by its name, `receipt.number` too — from being written on one record
 * among many, by the hints its model publishes: a field read only on it, or one the change makes
 * required and nobody was asked — «card» without its reference. `null` when nothing does.
 */
export function notChangeableOf(
  meta: Meta | null | undefined,
  record: AnyRecord,
  values: AnyRecord,
): { readonly: string[]; missing: string[] } | null {
  const readonly = Object.keys(values).filter((name) => {
    const state = fieldStateOf(meta, name, record);
    return state.readonly || !state.visible;
  });
  // Only what THIS change leaves missing: a record stored without one before is not its fault.
  const before = missingOf(meta, record);
  const missing = missingOf(meta, recordWith(meta, record, values)).filter(
    (name) => !before.includes(name),
  );
  return readonly.length + missing.length === 0 ? null : { readonly, missing };
}

/** A field the record needs once it is where it is going, and whether it already has it. */
export type StageNeed = { name: string; done: boolean };

/**
 * What a record needs to reach its next stage: the fields the model requires THERE and not
 * here, each with whether it is already filled.
 *
 *     needsToReach(saleMeta, sale, { state: "delivered" })
 *       ->  [{ name: "delivery_date", done: true }, { name: "received_by", done: false }]
 *
 * Context: a person learns what is missing from the refusal, after pressing. The server already
 * publishes it (`required_when: state = delivered`), and it is an ordinary hint read over the
 * record as it WOULD be — so no stage has a list of requirements written on a screen, and a rule
 * added in the backend shows up here on its own.
 *
 * A field that is read only there still counts: a delivered sale locks its date, and that is
 * exactly why it has to be there before. One that is not shown there does not, nor one the model
 * hides until then: nobody could fill it from here. It says what the
 * hints say; a rule the server only checks when saving is said by its preview (`Advice`).
 */
export function needsToReach(
  meta: Meta | null | undefined,
  values: AnyRecord,
  change: AnyRecord,
): StageNeed[] {
  const there = { ...values, ...change };
  return writtenFieldsOf(meta).flatMap((name) => {
    if (name in change) return [];
    const now = fieldStateOf(meta, name, values);
    const next = fieldStateOf(meta, name, there);
    const isAsked = next.required && next.visible && now.visible && !now.required;
    return isAsked ? [{ name, done: unwrittenOf(meta, name, values).length === 0 }] : [];
  });
}
