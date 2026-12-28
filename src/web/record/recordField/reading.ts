import type { AnyRecord, Meta } from "@sincpro/criteria";
import { errorAt } from "@sincpro/web-framework/core/edit";
import { valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { keyFieldOf } from "@sincpro/web-framework/core/identity";
import type { Editing, RecordReading } from "@sincpro/web-framework/react/useRecord";

/**
 * One field of a record as a form has it now: plain values, and handles that stay the same while
 * the edit does.
 *
 * Context: every field took the whole record, which is another object after each keystroke, so a
 * letter typed in one drew all of them — and the lists inside the record with them. Read apart, a
 * field that says the same is not drawn again: only the one being typed in is, however many the
 * form has.
 */
export type FieldReading = {
  meta: Meta | null;
  locale: string | undefined;
  /** Its name, or its path inside a value the record embeds: `receipt.number`. */
  name: string;
  value: unknown;
  /** What the server refused of it, or of anything under it. */
  error: string | undefined;
  isReadonly: boolean;
  isRequired: boolean;
  set: Editing["set"];
  /** Whose it is, for what is sent apart from the record (`UploadAbout`). */
  owner: string;
  ownerId: string | null;
};

/** Whether the field shows at all now, and what it says. */
export function readField(
  { meta, locale, edit, entity, id: storedId }: RecordReading<AnyRecord>,
  name: string,
): FieldReading & { isVisible: boolean } {
  const { visible, readonly, required } = edit.state(name);
  const key = keyFieldOf(meta);
  // A new one has an id before it is stored, the one it was given here (`newEntityId`).
  const id = storedId === "" ? edit.values[key] : storedId;
  return {
    isVisible: visible,
    isReadonly: readonly,
    isRequired: required,
    meta,
    locale,
    name,
    value: valueAt(meta, edit.values, name),
    error: errorAt(edit.errors, name),
    set: edit.set,
    owner: meta?.aggregate ?? entity.key,
    ownerId: id === null || id === undefined || id === "" ? null : String(id),
  };
}
