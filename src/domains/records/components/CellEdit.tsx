"use client";
import type { RecordDefinition } from "@sincpro/client-framework";
import { isPlaceOf } from "@sincpro/client-framework/fields";
import { useRecord } from "@sincpro/client-framework/react";
import { frameworkCopy, Refused } from "@sincpro/web-framework/domains/common/entrypoints";
import type { FieldControl } from "@sincpro/web-framework/domains/fields/entrypoints";
import {
  EditNotices,
  UnsaidNotices,
} from "@sincpro/web-framework/domains/records/components/EditNotices";
import { RecordField } from "@sincpro/web-framework/domains/records/components/RecordField";
import { OwnChooser } from "@sincpro/web-framework/domains/relations/entrypoints";
import { Button, Skeleton } from "@sincpro/web-ui";
import { type ReactNode, useEffect, useRef, useState } from "react";

/** Where the focus goes, the best first: a field's label may carry a button (web-ui's «Copy»),
 *  which comes before its control in the document. */
const CONTROLS = [
  "input:not([type=hidden]):not([tabindex='-1']), textarea, [contenteditable=true]",
  "[role=spinbutton]",
  "button[aria-haspopup]",
  "button",
];

/**
 * One field of one record, changed from its cell in a list: web-ui's popover on the cell draws
 * this (`DataColumn.edit`).
 *
 * Context: it is the record's own form with one field — `useRecord` and `RecordField` —, never a
 * second way to write. The record is read when the cell opens, so what is edited is what is
 * stored now, not what the page brought minutes ago; its hints, its preview, its version and its
 * refusals are the record screen's. The list reads itself again when the write is announced.
 *
 * What the change makes required is asked beside it — «card» asks its reference —, and stays once
 * asked: a field that vanished as it was filled could not be corrected. A kept draft of the record
 * is said, since saving stores its other fields too; only «Discard» drops it, never «Cancel».
 */
export function CellEdit({
  definition,
  id,
  name,
  as,
  done,
}: {
  /** Who reads and stores the record. */
  definition: RecordDefinition;
  id: string;
  name: string;
  /** The application's control in place of the one the field's type asks for. */
  as?: ((control: FieldControl) => ReactNode) | undefined;
  done: () => void;
}) {
  const reading = useRecord(definition, id);
  const { edit } = reading;
  const copy = frameworkCopy().record;
  const [asked, setAsked] = useState<readonly string[]>([]);
  const shown = [name, ...asked];
  const newlyMissing = edit.missing.filter(
    (place) => !shown.some((one) => isPlaceOf(reading.meta, one, place)),
  );
  if (newlyMissing.length > 0) setAsked([...asked, ...newlyMissing]);
  const box = useRef<HTMLFormElement>(null);
  const ready = reading.record !== null;

  // web-ui gives the focus to the editor's first control as the popover opens: this one is still
  // being read then.
  useEffect(() => {
    if (!ready) return;
    const frame = requestAnimationFrame(() => {
      for (const selector of CONTROLS) {
        const control = box.current?.querySelector<HTMLElement>(selector);
        if (control == null) continue;
        control.focus();
        return;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  if (!ready)
    return reading.error == null ? (
      <Skeleton rows={2} label={copy.loading} />
    ) : (
      <Refused error={reading.error} onRetry={reading.reload} />
    );
  return (
    <form
      ref={box}
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!edit.dirty || edit.isSaving || edit.missing.length > 0) return;
        void edit.save().then((saved) => {
          if (saved) done();
        });
      }}
    >
      <EditNotices reading={reading} />
      <UnsaidNotices reading={reading} drawn={shown} />
      <OwnChooser>
        <RecordField record={reading} name={name} as={as} />
        {asked.map((one) => (
          <RecordField key={one} record={reading} name={one} />
        ))}
      </OwnChooser>
      <div className="flex justify-end gap-2">
        <Button size="sm" role="secondary" disabled={edit.isSaving} onClick={done}>
          {frameworkCopy().command.cancel}
        </Button>
        <Button
          size="sm"
          role="primary"
          type="submit"
          busy={edit.isSaving}
          disabled={!edit.dirty || edit.missing.length > 0}
        >
          {copy.saveAggregate}
        </Button>
      </div>
    </form>
  );
}
