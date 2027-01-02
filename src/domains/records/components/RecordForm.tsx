"use client";

import type { RecordDefinition } from "@sincpro/client-framework";
import { type FieldName, placeLabelsOf } from "@sincpro/client-framework/fields";
import type { RecordReading } from "@sincpro/client-framework/react";
import { canCreate, formOf } from "@sincpro/client-framework/records";
import { useStored } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy, Refused } from "@sincpro/web-framework/domains/common/entrypoints";
import {
  EditNotices,
  UnsaidNotices,
} from "@sincpro/web-framework/domains/records/components/EditNotices";
import { RecordField } from "@sincpro/web-framework/domains/records/components/RecordField";
import { Button, FormSection, Skeleton } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** What a `<RecordForm>` takes: the record, which of its fields, and what follows its being stored. */
export type RecordFormProps<T extends object> = {
  /** The record, with everything that can be done with it: `useRecord(…)`, of an object in hand or of
   *  one that somebody reads and stores. */
  record: RecordReading<T>;
  /** Its fields, in this order. Without it, every one its structure shows in a form (`formOf`): its
   *  values, then what it holds whole and its lists. */
  fields?: readonly FieldName<T>[];
  /** How many stand side by side. */
  columns?: 1 | 2;
  /** What the button that stores it says. */
  saveLabel?: string;
  /** It was stored: the record as it was left. */
  onSaved?: (record: T) => void;
  /** Leaves without storing. Without it, the button beside lets go of what was typed. */
  onCancel?: () => void;
  /** What is drawn in place of its fields: `RecordField`s, and blocks of one's own. */
  children?: ReactNode;
};

/**
 * ONE datum, drawn as a form: its fields by its structure, what was refused of them, and the button
 * that stores it. It is handed a record with everything that can be done with it, and asks for
 * nothing else:
 *
 *     // an object in hand
 *     const due = useRecord({ concept: "June", amount: 120 }, { save: (edit) => keep(edit.values) });
 *     <RecordForm record={due} />
 *
 *     // what a use case answers and stores: the same form
 *     <RecordForm record={useRecord(dueOfTheShop, "c-7")} fields={["concept", "amount"]} />
 *
 * With nobody who stores it, it is read: every field says its value and there is no button. Its
 * fields may be written one by one in place of the default (`children`).
 *
 * It knows no entity and no workspace: it opens nothing and closes nothing, it says when it was
 * stored. The screen of an entity's record — its crumbs, its stages, its actions, its history — is
 * `RecordScreen`.
 */
export function RecordForm<T extends object>({
  record: given,
  fields,
  columns = 1,
  saveLabel,
  onSaved,
  onCancel,
  children,
}: RecordFormProps<T>) {
  const store = useStored(given, onSaved);
  const record = given as RecordReading<AnyRecord>;
  const copy = frameworkCopy();
  if (record.status === "loading") return <Skeleton rows={4} label={copy.record.loading} />;
  if (record.status === "failed")
    return <Refused error={record.error} onRetry={record.reload} />;

  const { edit, meta, locale, isNew } = record;
  const definition = record.definition as RecordDefinition;
  const isStored = isNew ? canCreate(definition, meta) : definition.save !== undefined;
  const layout = formOf(meta, definition.summary);
  const named = fields ?? layout.fields;
  const blocks = fields === undefined ? [...layout.sections, ...layout.pages] : [];
  const missing = placeLabelsOf(meta, edit.missing, edit.values, locale);
  const isPressed = (edit.dirty || edit.startsWritten) && missing.length === 0;
  return (
    <form
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (isPressed && !edit.isSaving) void store();
      }}
    >
      <EditNotices reading={record} />
      <UnsaidNotices
        reading={record}
        drawn={children === undefined ? [...named, ...blocks] : []}
      />
      {children ?? (
        <>
          <FormSection columns={columns}>
            {named.map((name) => (
              <RecordField key={name} record={record} name={name} />
            ))}
          </FormSection>
          {blocks.map((name) => (
            <RecordField key={name} record={record} name={name} />
          ))}
        </>
      )}
      {isStored ? (
        <div className="flex items-center justify-end gap-2">
          {edit.dirty && missing.length > 0 ? (
            <p className="mr-auto text-meta text-muted">{copy.record.missing(missing)}</p>
          ) : null}
          <Button
            size="sm"
            role="secondary"
            disabled={edit.isSaving || (onCancel === undefined && !edit.dirty)}
            onClick={onCancel ?? edit.discard}
          >
            {onCancel === undefined ? copy.record.discardAggregate : copy.command.cancel}
          </Button>
          <Button
            size="sm"
            role="primary"
            type="submit"
            busy={edit.isSaving}
            disabled={!isPressed}
          >
            {saveLabel ?? copy.record.saveAggregate}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
