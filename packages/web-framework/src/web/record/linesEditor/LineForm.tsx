"use client";

import type { AnyRecord } from "@sincpro/criteria";
import { fieldKindOf } from "@sincpro/web-framework/core/fieldKind";
import { fieldPathOf } from "@sincpro/web-framework/core/fieldPlace";
import { sameLine, writtenLine } from "@sincpro/web-framework/core/lines";
import { relationFieldOf } from "@sincpro/web-framework/core/relation";
import { useEntityFor } from "@sincpro/web-framework/react/globalContext";
import { useLatestWriter } from "@sincpro/web-framework/react/useLatestWriter";
import type { Editing } from "@sincpro/web-framework/react/useRecord";
import type { LinesModel } from "@sincpro/web-framework/web/record/linesEditor/model";
import { cellRefusalOf } from "@sincpro/web-framework/web/record/linesEditor/said";
import { fieldByKind } from "@sincpro/web-framework/web/record/recordField/byKind";
import {
  type FieldsHolder,
  readField,
} from "@sincpro/web-framework/web/record/recordField/reading";
import { OwnField } from "@sincpro/web-framework/web/record/recordField/values";
import { useCallback } from "react";

type LineFormProps = {
  model: LinesModel;
  edit: Editing;
  /** The line as the dialog holds it: it is in the list only once accepted. */
  draft: AnyRecord;
  set: (next: AnyRecord) => void;
};

/**
 * The whole line in its dialog: each of its fields drawn by what it is, as a record's form draws
 * its own — a value it embeds is a section, a file is read, a rich text has its editor.
 *
 * Its hints are read over the DRAFT: what is asked «when it is a return» shows as it is chosen, not
 * after the line is accepted.
 */
export function LineForm({ model, edit, draft, set }: LineFormProps) {
  const { name, definition, identity, locale, fields, indexOf } = model;
  const line = useLatestWriter(draft, set);
  const index = indexOf(draft);
  const id = draft[identity];
  const holder: FieldsHolder = {
    meta: definition,
    locale,
    values: draft,
    state: (field) => edit.cell(name, index, field, draft),
    refusalOf: (field) => cellRefusalOf(model, edit, draft, field),
    pathOf: (field) => `${name}/${index}/${fieldPathOf(field)}`,
    set: useCallback(
      (field, value) => line.write((now) => writtenLine(definition, now, { [field]: value })),
      [line, definition],
    ),
    // A line travels whole, and its cell names at once what was chosen here.
    keepsChosen: true,
    owner: definition?.aggregate ?? name,
    ownerId: id === null || id === undefined || id === "" ? null : String(id),
  };
  const setLine = (next: AnyRecord) => line.write((now) => sameLine(now, next));
  return (
    <div className="grid gap-3">
      {fields.map((field) => (
        <LineField
          key={field}
          holder={holder}
          name={field}
          controls={model.controls}
          setLine={setLine}
        />
      ))}
    </div>
  );
}

/** One field of the line — or of a value it embeds, by its path. */
function LineField({
  holder,
  name,
  controls,
  setLine,
}: {
  holder: FieldsHolder;
  name: string;
  controls: LinesModel["controls"];
  setLine: (next: AnyRecord) => void;
}) {
  const { meta, values } = holder;
  const target = useEntityFor(relationFieldOf(meta, name)?.target);
  const { isVisible, ...reading } = readField(holder, name);
  if (!isVisible) return null;
  const field = { ...reading, bare: false };
  const own = controls[name];
  // The screen's own control writes it; read only, it is read as any other.
  if (own !== undefined && !field.isReadonly)
    return (
      <OwnField {...field} as={(control) => own({ ...control, line: values, setLine })} />
    );
  return fieldByKind(fieldKindOf(meta, name, target), field, holder, (part) => (
    <LineField holder={holder} name={part} controls={controls} setLine={setLine} />
  ));
}
