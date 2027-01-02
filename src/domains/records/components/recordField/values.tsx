"use client";

import { textOf } from "@sincpro/client-framework";
import { valueModelOf } from "@sincpro/client-framework/fields";
import type { FieldControl } from "@sincpro/web-framework/domains/fields/entrypoints";
import {
  RichTextControl,
  useFieldControls,
  ValueControl,
} from "@sincpro/web-framework/domains/fields/entrypoints";
import {
  type FieldPiece,
  FieldPlace,
  SelfNamedPlace,
  useDrawnField,
} from "@sincpro/web-framework/domains/records/components/recordField/place";
import { Checkbox, ReadValue, useFormStyle } from "@sincpro/web-ui";
import { memo, type ReactNode } from "react";

/** A value nobody types over: its text, or a dash. */
function ReadText({ meta, name, value, locale }: FieldPiece) {
  return <ReadValue value={textOf(meta, name, value, locale) ?? "—"} />;
}

/** A field drawn the screen's way (`as`): the control it draws, in the field's own place. */
export function OwnField({
  as,
  ...field
}: FieldPiece & { as: (control: FieldControl) => ReactNode }) {
  const drawn = useDrawnField(field);
  return (
    <FieldPlace field={field} drawn={drawn}>
      {as(drawn.control)}
    </FieldPlace>
  );
}

/** What no control writes — a many2many, a structure the model does not describe —: read, never
 *  typed over. */
export const WholeField = memo(function WholeField(field: FieldPiece) {
  const read = { ...field, isReadonly: true };
  const drawn = useDrawnField(read);
  return (
    <FieldPlace field={read} drawn={drawn}>
      <ReadText {...read} />
    </FieldPlace>
  );
});

/** A value of one type: read, or typed in the control that type asks for. */
export const PlainField = memo(function PlainField(field: FieldPiece) {
  const drawn = useDrawnField(field);
  const isSettings = useFormStyle() === "settings";
  return (
    <FieldPlace field={field} drawn={drawn}>
      {field.isReadonly ? (
        <ReadText {...field} />
      ) : (
        <ValueControl
          control={drawn.control}
          {...valueModelOf(field.meta, field.name, field.locale)}
          isSegmented={isSettings && field.isRequired}
        />
      )}
    </FieldPlace>
  );
});

/** Formatted text: the editor, or — read only — the HTML cleaned of what runs. */
export const RichTextField = memo(function RichTextField(field: FieldPiece) {
  const drawn = useDrawnField(field);
  return (
    <FieldPlace field={field} drawn={drawn}>
      <RichTextControl control={drawn.control} />
    </FieldPlace>
  );
});

/** Yes or no: a checkbox names itself, so no `Field` does. */
export const BooleanField = memo(function BooleanField(field: FieldPiece) {
  const { view, control, refusalId } = useDrawnField(field);
  const own = useFieldControls().boolean;
  if (own !== undefined && !field.isReadonly)
    return <OwnField {...field} as={(given) => own(given, { type: "boolean" })} />;
  return (
    <SelfNamedPlace field={field} refusalId={refusalId}>
      <Checkbox
        checked={field.value === true}
        onChange={control.set}
        label={view.label}
        disabled={field.isReadonly}
        invalid={control.invalid}
        describedBy={control.invalid ? refusalId : undefined}
      />
    </SelfNamedPlace>
  );
});

/** Several values of a choice: a list of checks, which names itself. */
export const ChoicesField = memo(function ChoicesField(field: FieldPiece) {
  const drawn = useDrawnField(field);
  if (field.isReadonly)
    return (
      <FieldPlace field={field} drawn={drawn}>
        <ReadText {...field} />
      </FieldPlace>
    );
  return (
    <SelfNamedPlace field={field} refusalId={drawn.refusalId}>
      <ValueControl
        control={drawn.control}
        {...valueModelOf(field.meta, field.name, field.locale)}
      />
    </SelfNamedPlace>
  );
});
