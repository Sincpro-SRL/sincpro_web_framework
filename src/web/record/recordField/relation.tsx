"use client";

import type { AnyRecord } from "@sincpro/criteria";
import { RelationPicker } from "@sincpro/web-framework/web/entity/RelationPicker";
import { type Pointed, PointedRecord } from "@sincpro/web-framework/web/record/PointedRecord";
import {
  type FieldPiece,
  FieldPlace,
  useDrawnField,
} from "@sincpro/web-framework/web/record/recordField/place";
import { memo } from "react";

type RelationFieldProps = FieldPiece &
  Pointed & {
    /** The field it is written by: `customer_id`. */
    keyName: string;
    /** That field's own state: a screen may name either. */
    isKeyRequired: boolean;
    /** The record chosen stays beside its key (`FieldsHolder`). */
    keepsChosen: boolean;
  };

/** Another one, or none: emptied, the record held beside the key goes too. A key alone
 *  (`EntityID`) is only its key: a record written there would go INTO it. */
function choose(
  { set, relation, keyName, isHeld, keepsChosen }: RelationFieldProps,
  next: string | null,
  chosen: AnyRecord | undefined,
): void {
  set(keyName, next);
  if (isHeld && (next === null || keepsChosen)) set(relation, chosen ?? null);
}

/**
 * A many2one of a declared entity: chosen by the server's literal search, opened where the view
 * says. Written by its key; read by the record it points at.
 */
export const RelationField = memo(function RelationField(field: RelationFieldProps) {
  const drawn = useDrawnField(field);
  const { target, id, isReadonly, isRequired, isKeyRequired } = field;
  return (
    <FieldPlace field={field} drawn={drawn}>
      {isReadonly ? (
        <PointedRecord {...field} />
      ) : (
        <RelationPicker
          target={target}
          value={id === "" ? null : id}
          onChange={(next, chosen) => choose(field, next, chosen)}
          label={drawn.view.label}
          clearable={!isRequired && !isKeyRequired}
        />
      )}
    </FieldPlace>
  );
});
