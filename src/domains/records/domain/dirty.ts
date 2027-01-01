import type { RecordReading } from "@sincpro/client-framework/react";
import { placeLabelsOf } from "@sincpro/client-framework/records";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { handInTyped } from "@sincpro/web-framework/domains/records/domain/handIn";
import type { DirtyState } from "@sincpro/web-ui";

/**
 * The record's «save / discard», for `<Record dirty={…}>`: present only while something changed,
 * off while saving, and off with the reason while a required field is empty.
 *
 * A new one that was opened with values has them to be saved: nobody typed them here, and waiting
 * for a change left «Crear y editar…» with a name and no way to store it.
 */
export function dirtyOf<T extends Record<string, unknown>>(
  record: RecordReading<T>,
): DirtyState | undefined {
  const { edit, meta, locale } = record;
  if (!edit.dirty && !edit.startsWritten) return undefined;
  const missing = placeLabelsOf(meta, edit.missing, edit.values, locale);
  // How many fields changed: the floating pill writes «3 cambios sin guardar» — the marks of
  // the fields themselves may be far up the form, out of sight.
  const changes = Object.keys(edit.changed).length;
  return {
    onSave: () => {
      handInTyped();
      void edit.save();
    },
    onDiscard: edit.discard,
    saving: edit.saving,
    ...(changes === 0 ? {} : { changes }),
    ...(missing.length === 0 ? {} : { blocked: frameworkCopy().record.missing(missing) }),
  };
}
