"use client";

import type { AnyRecord } from "@sincpro/criteria";
import { fieldMetaOf, valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { sameLine, writtenLine } from "@sincpro/web-framework/core/lines";
import { viewOf } from "@sincpro/web-framework/core/present";
import { valueModelOf } from "@sincpro/web-framework/core/valueModel";
import { useEntityFor } from "@sincpro/web-framework/react/globalContext";
import type { FieldControl } from "@sincpro/web-framework/web/entity/control";
import { RelationPicker } from "@sincpro/web-framework/web/entity/RelationPicker";
import { ValueControl } from "@sincpro/web-framework/web/entity/ValueControl";
import type { LinesModel } from "@sincpro/web-framework/web/record/linesEditor/model";
import type { ReactNode } from "react";

/**
 * One field of a line written in its cell: the screen's own control, the picker of the entity a
 * many2one points at, or the control its type asks for.
 *
 * Context: every change is a COPY of the line that keeps its local key (`writtenLine`): a new line
 * has no id, and a row whose key changed is another row to the table — it would lose the focus
 * mid-word.
 */
export function LineCell({
  model: { definition, locale, relationOf, controls },
  field,
  line,
  set,
}: {
  model: LinesModel;
  field: string;
  line: AnyRecord;
  set: (next: AnyRecord) => void;
}): ReactNode {
  const relation = relationOf(field);
  const target = useEntityFor(relation?.target);
  const { label } = viewOf(definition, field, locale);
  const write = (changes: AnyRecord) => set(writtenLine(definition, line, changes));
  const control: FieldControl = {
    value: valueAt(definition, line, field),
    set: (next) => write({ [field]: next }),
    readonly: false,
    // Said by the cell, under its value (`cellState`).
    invalid: false,
    label,
    standalone: true,
  };
  const own = controls[field];
  if (own !== undefined)
    return own({ ...control, line, setLine: (next) => set(sameLine(line, next)) });
  if (relation === undefined || target === undefined)
    return <ValueControl control={control} {...valueModelOf(definition, field, locale)} />;

  const key = valueAt(definition, line, relation.key);
  const written = fieldMetaOf(definition, relation.key);
  return (
    <RelationPicker
      target={target}
      value={key === null || key === undefined ? null : String(key)}
      label={label}
      standalone
      // The chosen record is kept beside its key, so the cell names it at once; a key alone
      // (`EntityID`) is only its key — the record written there would go INTO it.
      onChange={(next, chosen) =>
        write(
          relation.held
            ? { [relation.key]: next, [relation.relation]: chosen ?? null }
            : { [relation.key]: next },
        )
      }
      clearable={written?.required !== true && written?.required_when == null}
    />
  );
}
