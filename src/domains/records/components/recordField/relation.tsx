"use client";

import type { AnyRecord } from "@sincpro/criteria";
import {
  type Pointed,
  PointedRecord,
} from "@sincpro/web-framework/domains/records/components/PointedRecord";
import {
  type FieldPiece,
  FieldPlace,
  useDrawnField,
} from "@sincpro/web-framework/domains/records/components/recordField/place";
import {
  type ChosenFrom,
  RelationPicker,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import { memo } from "react";

type RelationFieldProps = FieldPiece &
  Omit<Pointed, "from"> & {
    from: ChosenFrom;
    /** The field it is written by: `customer_id`. */
    keyName: string;
    /** The record chosen stays beside its key (`FieldsHolder`). */
    storesChosen: boolean;
  };

/** Another one, or none: emptied, the record held beside the key goes too. A key alone
 *  (`EntityID`) is only its key: a record written there would go INTO it. */
function choose(
  { set, relation, keyName, isHeld, storesChosen }: RelationFieldProps,
  next: string | null,
  chosen: AnyRecord | undefined,
): void {
  set(keyName, next);
  if (isHeld && (next === null || storesChosen)) set(relation, chosen ?? null);
}

/**
 * A many2one: chosen by the literal search of whoever has them, opened where the view says. Written
 * by its key; read by the record it points at.
 */
export const RelationField = memo(function RelationField(field: RelationFieldProps) {
  const drawn = useDrawnField(field);
  const { from, id, isReadonly, isRequired } = field;
  return (
    <FieldPlace field={field} drawn={drawn}>
      {isReadonly ? (
        <PointedRecord {...field} />
      ) : (
        <RelationPicker
          from={from}
          value={id === "" ? null : id}
          onChange={(next, chosen) => choose(field, next, chosen)}
          label={drawn.view.label}
          clearable={!isRequired}
        />
      )}
    </FieldPlace>
  );
});
