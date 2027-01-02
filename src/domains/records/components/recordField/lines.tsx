"use client";

import type { RecordReading } from "@sincpro/client-framework/react";
import { editableLines } from "@sincpro/client-framework/records";
import type { AnyRecord, FieldMeta } from "@sincpro/criteria";
import { lookOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import { RecordLines } from "@sincpro/web-framework/domains/records/components/facts";
import { RecordLinesEditor } from "@sincpro/web-framework/domains/records/components/lines";
import type { LinesLook } from "@sincpro/web-framework/domains/records/components/linesEditor/look";
import {
  FieldBlock,
  type FieldPiece,
} from "@sincpro/web-framework/domains/records/components/recordField/place";

/**
 * A list the record holds and saves: the lines of an invoice, a project's channels.
 *
 * Edited whole when the record brought ALL of it. A page of it stays read only, with its real
 * total — written back whole it would drop what it did not bring —, and so do records it only
 * references: nothing it saves writes them.
 */
export function LinesField({
  record,
  model,
  look,
  ...field
}: FieldPiece & {
  record: RecordReading<AnyRecord>;
  /** What the model says of the list. */
  model: FieldMeta;
  look: LinesLook | undefined;
}) {
  const { meta, locale, name, value } = field;
  const lines = editableLines(value, model);
  return (
    <FieldBlock field={field}>
      {lines === null ? (
        <RecordLines
          record={record.record ?? {}}
          meta={meta}
          name={name}
          look={lookOf(record.definition)}
          locale={locale}
          columns={look?.columns}
          tones={look?.tones}
        />
      ) : (
        <RecordLinesEditor record={record} name={name} lines={lines} look={look} />
      )}
    </FieldBlock>
  );
}
