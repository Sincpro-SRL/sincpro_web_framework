"use client";

import type { AnyRecord, FieldMeta } from "@sincpro/criteria";
import { editableLines } from "@sincpro/web-framework/core/lines";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import { RecordLinesEditor } from "@sincpro/web-framework/web/record/lines";
import type { LinesLook } from "@sincpro/web-framework/web/record/linesEditor/look";
import { RecordLines } from "@sincpro/web-framework/web/record/record";
import {
  FieldBlock,
  type FieldPiece,
} from "@sincpro/web-framework/web/record/recordField/place";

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
          entity={record.entity}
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
