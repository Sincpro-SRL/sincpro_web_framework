"use client";

import { type AnyRecord, labelOf } from "@sincpro/criteria";
import { type FieldControl } from "@sincpro/web-framework/web/record/control";
import { RecordField } from "@sincpro/web-framework/web/record/edit";
import {
  type ReadyRecord,
  useScreenState,
} from "@sincpro/web-framework/web/workspace/recordScreen/state";
import type { Record } from "@sincpro/web-ui";
import { FormSection } from "@sincpro/web-ui";
import { type ReactNode } from "react";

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
  const { meta, locale } = state.reading;
  const named =
    title !== undefined && shown.length === 1 && labelOf(meta, shown[0]!, locale) === title;
  return (
    <FormSection columns={state.columns} title={title} hint={hint}>
      {shown.map((name) => {
        const own = controls?.[name];
        return (
          <RecordField
            key={name}
            record={state.reading}
            name={name}
            bare={named ? true : undefined}
            as={own === undefined ? undefined : (control) => own(control, state.reading)}
          />
        );
      })}
    </FormSection>
  );
}

/** Each value the record embeds (a payment's receipt) as a section of its own fields. */
export function Sections() {
  const { reading, sections, columns } = useScreenState("Sections");
  const { meta, locale } = reading;
  return (
    <>
      {sections.map((name) => (
        <FormSection key={name} title={labelOf(meta, name, locale)} columns={columns}>
          {Object.keys(meta?.fields[name]?.definition?.fields ?? {}).map((one) => (
            <RecordField key={one} record={reading} name={`${name}.${one}`} />
          ))}
        </FormSection>
      ))}
    </>
  );
}
