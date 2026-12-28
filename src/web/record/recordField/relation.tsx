"use client";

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
  };

/** Another one, or none: emptied, the record held beside the key goes too. */
function choose(
  { set, relation, keyName, isHeld }: RelationFieldProps,
  next: string | null,
): void {
  set(keyName, next);
  if (next === null && isHeld) set(relation, null);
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
          onChange={(next) => choose(field, next)}
          label={drawn.view.label}
          clearable={!isRequired && !isKeyRequired}
        />
      )}
    </FieldPlace>
  );
});
