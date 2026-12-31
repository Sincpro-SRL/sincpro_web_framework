"use client";

import type { AnyRecord, Meta } from "@sincpro/criteria";
import { fieldMetaOf } from "@sincpro/web-framework/core/fieldPlace";
import {
  addingOf,
  type Declared,
  type LineAdding,
  lineFields,
  lineFormFields,
  lineIdentityOf,
  lineKey,
  writtenInCell,
} from "@sincpro/web-framework/core/lines";
import {
  entityFor,
  type RelationField,
  relationFieldOf,
} from "@sincpro/web-framework/core/relation";
import { useGlobalContext } from "@sincpro/web-framework/react/globalContext";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import type { LinesLook } from "@sincpro/web-framework/web/record/linesEditor/look";
import { usePartLook } from "@sincpro/web-framework/web/record/record";

/** What a screen gives for each of some fields: a cell, a control, the colours of its values. */
type ByField<Piece> = Readonly<Partial<Record<string, Piece>>>;

/** The lines of a record as every part of their editor reads them. */
export type LinesModel = {
  /** The record's field that holds them: `lines`. */
  name: string;
  /** What the contract says of one line. */
  definition: Meta | null;
  /** The field a line is found by, once the server knows it. */
  identity: string;
  locale: string | undefined;
  lines: readonly AnyRecord[];
  /** The fields of the whole line, as its dialog holds them. */
  fields: readonly string[];
  /** The ones drawn as columns, in order. */
  shown: readonly string[];
  /** A person may write the lines now: the record's own hint for the list. */
  isWritten: boolean;
  /** Where a line is written: in the table, or in its dialog. */
  adding: LineAdding;
  /** Whether the column `field` is written in its cell. */
  isInCell: (field: string) => boolean;
  /** The record a field points at, when it points at one. */
  relationOf: (field: string) => RelationField | undefined;
  /** Whether an entity of the application answers for what a relation names. */
  declared: Declared;
  keyOf: (line: AnyRecord) => string;
  /** Where a line is in the list — past its end, for one that is not in it yet. */
  indexOf: (line: AnyRecord) => number;
} & Required<{ [Piece in "cells" | "controls" | "tones"]: NonNullable<LinesLook[Piece]> }>;

/**
 * Reads the model once per draw, never per cell: 2 000 lines × 8 fields asked it 16 000 times, and
 * a `findIndex` per line drawn made the flags of 2 000 lines cost 50 ms.
 *
 * A relation is named by its own name or by its key's, as anywhere in a form: `product` and
 * `product_code` are one column.
 */
export function useLinesModel<T extends AnyRecord>(
  { meta, locale, edit, entity }: RecordReading<T>,
  name: string,
  lines: readonly AnyRecord[],
  look: LinesLook,
): LinesModel {
  const { entities, metas } = useGlobalContext();
  const field = meta?.fields[name];
  const definition = field?.definition ?? null;
  const identity = lineIdentityOf(field);
  // What the record's entity declared for these lines, under what the screen says.
  const part = usePartLook<AnyRecord>(meta, name, {
    entity,
    columns: look.columns,
    tones: look.tones,
  });

  const relations = new Map<string, RelationField | undefined>();
  const relationOf = (one: string): RelationField | undefined => {
    if (!relations.has(one)) relations.set(one, relationFieldOf(definition, one));
    return relations.get(one);
  };
  const columnOf = (one: string): string => {
    const relation = relationOf(one);
    return relation === undefined || relation.many ? one : relation.key;
  };
  const byColumn = <Piece>(pieces: ByField<Piece> = {}): ByField<Piece> =>
    Object.fromEntries(Object.entries(pieces).map(([one, piece]) => [columnOf(one), piece]));

  const shown =
    part.columns === undefined
      ? lineFields(definition)
      : [...new Set(part.columns.map(columnOf))].filter(
          (one) => fieldMetaOf(definition, one) !== undefined,
        );
  const controls = byColumn(look.controls);
  const own = new Set(Object.keys(controls));
  const declared: Declared = (target) => entityFor(entities, target, metas.get) !== undefined;
  const isWritten = !edit.state(name).readonly;
  const adding = addingOf(definition, { declared, shown, own, asked: look.adding });

  const keyOf = (line: AnyRecord) => lineKey(line, identity);
  const positions = new Map(lines.map((one, index) => [keyOf(one), index]));

  return {
    name,
    definition,
    identity,
    locale,
    lines,
    fields: lineFormFields(definition),
    shown,
    isWritten,
    adding,
    isInCell: (one) =>
      isWritten &&
      adding === "inline" &&
      definition !== null &&
      fieldMetaOf(definition, one)?.readonly !== true &&
      (own.has(one) || writtenInCell(definition, one, declared)),
    relationOf,
    declared,
    keyOf,
    indexOf: (line) => positions.get(keyOf(line)) ?? lines.length,
    cells: byColumn(look.cells),
    controls,
    tones: byColumn(part.tones),
  };
}
