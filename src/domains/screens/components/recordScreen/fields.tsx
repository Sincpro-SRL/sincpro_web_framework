"use client";

import { fieldLabelOf, type FieldName } from "@sincpro/client-framework/fields";
import { isEmptyField } from "@sincpro/client-framework/records";
import type { ReadyRecord } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import type { FieldControl } from "@sincpro/web-framework/domains/fields/entrypoints";
import { RecordField } from "@sincpro/web-framework/domains/records/entrypoints";
import { useScreenState } from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { FormSection, goToField } from "@sincpro/web-ui";
import { type ReactNode, useEffect, useRef } from "react";

/** A field drawn the screen's way inside `RecordScreen.Fields`: its control, and the record. One
 *  that several records share says of none — `FieldDrawn` —, and every one of them takes it. */
export type FieldDrawn<T extends object = object> = (
  control: FieldControl,
  record: ReadyRecord<T>,
) => ReactNode;

/** What a `<RecordScreen.Fields>` takes: which fields, and what its section is called. */
export type RecordFieldsProps<T extends object = AnyRecord> = {
  /** Which ones, in this order. Without it, the screen's. */
  names?: readonly FieldName<T>[] | undefined;
  /** What heads the section. */
  title?: string | undefined;
  /** What the section is for, under its title. */
  hint?: string | undefined;
  /** The ones drawn the screen's way, by their name. */
  controls?: Readonly<Partial<Record<FieldName<T>, FieldDrawn<T>>>> | undefined;
};

/**
 * The record's fields in web-ui's form grid: two columns on a page and in a modal, one in a
 * panel, a peek or a phone. `names` chooses and orders them; `title` heads the section and
 * `hint` says what it is for. A field the model cannot draw as the screen wants — a body with
 * pictures, a year — is drawn by `controls`, with the field's control and the record. A section
 * of one field that bears its name («Sesiones», the sessions) does not name it twice: the field
 * is drawn bare under the section's title.
 *
 * Said whose they are, one that record does not have does not compile:
 *
 *     <RecordScreen.Fields<Invoice> names={["customer_id", "due_date"]} />
 */
export function Fields<T extends object = AnyRecord>(given: RecordFieldsProps<T>) {
  const { names, title, hint, controls } = given as RecordFieldsProps;
  const state = useScreenState("Fields");
  const shown = names ?? state.fields;
  const { cursorFor, screen, reading } = state;
  const mark = useRef<HTMLSpanElement>(null);
  const writable = shown.filter((name) => {
    const { visible, readonly } = reading.edit.state(name);
    return visible && !readonly;
  });
  const first =
    writable.find((name) => isEmptyField(reading.meta, name, reading.edit.values)) ??
    writable[0];
  const { isNew } = reading;
  // A new record is opened to be written, and the next one of a pile without the hand leaving the
  // keyboard: the cursor goes to the first field left to fill — what it was opened with, or took
  // from the one before, is filled already. One that exists is opened to be looked at.
  useEffect(() => {
    if (!isNew || first === undefined || cursorFor.current === screen.stored) return;
    cursorFor.current = screen.stored;
    goToField(mark.current?.closest("article") ?? null, first);
  }, [isNew, cursorFor, screen.stored, first]);
  const { meta, locale } = reading;
  const named =
    title !== undefined &&
    shown.length === 1 &&
    fieldLabelOf(meta, shown[0]!, locale) === title;
  return (
    <>
      {isNew ? <span ref={mark} hidden /> : null}
      <FormSection columns={state.columns} title={title} hint={hint}>
        {shown.map((name) => {
          const own = controls?.[name];
          return (
            <RecordField
              key={name}
              record={reading}
              name={name}
              bare={named ? true : undefined}
              as={own === undefined ? undefined : (control) => own(control, reading)}
            />
          );
        })}
      </FormSection>
    </>
  );
}

/** Each value the record embeds (a payment's receipt) as a section of its own fields. */
export function Sections() {
  const { reading, sections, columns } = useScreenState("Sections");
  const { meta, locale } = reading;
  return (
    <>
      {sections.map((name) => (
        <FormSection key={name} title={fieldLabelOf(meta, name, locale)} columns={columns}>
          {Object.keys(meta?.fields[name]?.definition?.fields ?? {}).map((one) => (
            <RecordField key={one} record={reading} name={`${name}.${one}`} />
          ))}
        </FormSection>
      ))}
    </>
  );
}
