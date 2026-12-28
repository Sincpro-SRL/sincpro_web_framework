"use client";

import type { AnyRecord } from "@sincpro/criteria";
import { isEmptyField } from "@sincpro/web-framework/core/missing";
import { fieldLabelOf } from "@sincpro/web-framework/core/present";
import type { ReadyRecord } from "@sincpro/web-framework/react/useRecord";
import type { FieldControl } from "@sincpro/web-framework/web/entity/control";
import { RecordField } from "@sincpro/web-framework/web/record/RecordField";
import { useScreenState } from "@sincpro/web-framework/web/workspace/recordScreen/state";
import { FormSection, goToField } from "@sincpro/web-ui";
import { type ReactNode, useEffect, useRef } from "react";

/** A field drawn the screen's way inside `RecordScreen.Fields`: its control, and the record. */
export type FieldDrawn = (control: FieldControl, record: ReadyRecord<AnyRecord>) => ReactNode;

/**
 * The record's fields in web-ui's form grid: two columns on a page and in a modal, one in a
 * panel, a peek or a phone. `names` chooses and orders them; `title` heads the section and
 * `hint` says what it is for. A field the model cannot draw as the screen wants — a body with
 * pictures, a year — is drawn by `controls`, with the field's control and the record. A section
 * of one field that bears its name («Sesiones», the sessions) does not name it twice: the field
 * is drawn bare under the section's title.
 */
export function Fields({
  names,
  title,
  hint,
  controls,
}: {
  names?: readonly string[] | undefined;
  title?: string | undefined;
  hint?: string | undefined;
  controls?: Readonly<Partial<Record<string, FieldDrawn>>> | undefined;
}) {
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
  // The next one of a pile is written without the hand leaving the keyboard: the cursor goes to
  // the first field left to fill — what it took from the one before is filled already.
  useEffect(() => {
    if (first === undefined || cursorFor.current === screen.stored) return;
    cursorFor.current = screen.stored;
    goToField(mark.current?.closest("article") ?? null, first);
  }, [cursorFor, screen.stored, first]);
  const { meta, locale } = reading;
  const named =
    title !== undefined &&
    shown.length === 1 &&
    fieldLabelOf(meta, shown[0]!, locale) === title;
  return (
    <>
      {screen.stored === 0 ? null : <span ref={mark} hidden />}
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
