import type { AnyRecord } from "@sincpro/criteria";
import { fieldMetaOf, valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { holdsFile } from "@sincpro/web-framework/core/files";
import { writtenLine } from "@sincpro/web-framework/core/lines";
import { viewOf } from "@sincpro/web-framework/core/present";
import { KeyName } from "@sincpro/web-framework/web/entity/KeyName";
import { FilesShown } from "@sincpro/web-framework/web/FileShown";
import { LineCell } from "@sincpro/web-framework/web/record/linesEditor/LineCell";
import type { LineColumn } from "@sincpro/web-framework/web/record/linesEditor/look";
import type { LinesModel } from "@sincpro/web-framework/web/record/linesEditor/model";
import { lineTextOf, unnamedKeyOf } from "@sincpro/web-framework/web/record/linesEditor/text";
import { type LineItemColumn, Tag } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * How a field of a line is drawn while it reads: the screen's cell; a choice the entity coloured,
 * as its tag; a file, by its picture and name; a key whose record is not beside it, by the name
 * asked for; anything else, its text — «Cemento 50 kg», not «CEM-50»; «1.552,00», not «1552.00».
 */
function readCellOf(model: LinesModel, field: string): (line: AnyRecord) => ReactNode {
  const { definition, cells, tones, relationOf, declared } = model;
  const own = cells[field];
  if (own !== undefined) return own;
  const said = fieldMetaOf(definition, field);
  const text = (line: AnyRecord) => lineTextOf(model, field, line);

  const toneOf = tones[field];
  if (toneOf !== undefined && (said?.choices?.length ?? 0) > 0)
    return (line) => {
      const word = text(line);
      const tone = toneOf[String(valueAt(definition, line, field))] ?? "neutral";
      return word === "" ? null : <Tag tone={tone}>{word}</Tag>;
    };

  if (holdsFile(said))
    return (line) => <FilesShown value={valueAt(definition, line, field)} />;

  const relation = relationOf(field);
  if (relation === undefined || !declared(relation.target)) return text;
  return (line) => {
    const key = unnamedKeyOf(model, field, line);
    return key === undefined ? text(line) : <KeyName target={relation.target} id={key} />;
  };
}

/** The same as the line above (Ctrl/⌘ + D): a relation's record comes beside its key. */
function filledFrom(
  { definition, relationOf }: LinesModel,
  field: string,
  line: AnyRecord,
  above: AnyRecord,
): AnyRecord {
  const relation = relationOf(field);
  const copied = relation?.held === true ? [field, relation.relation] : [field];
  return writtenLine(
    definition,
    line,
    Object.fromEntries(copied.map((one) => [one, valueAt(definition, above, one)])),
  );
}

/** One field of the lines as a column of web-ui's table, written where it is when it fits. */
function fieldColumnOf(model: LinesModel, field: string): LineItemColumn<AnyRecord> {
  const { definition, locale } = model;
  const { label, numeric } = viewOf(definition, field, locale);
  const column: LineItemColumn<AnyRecord> = {
    id: field,
    header: label,
    value: (line) => lineTextOf(model, field, line),
    cell: readCellOf(model, field),
    numeric,
  };
  if (!model.isInCell(field)) return column;
  return {
    ...column,
    fill: (line, above) => filledFrom(model, field, line, above),
    edit: (line, set) => <LineCell model={model} field={field} line={line} set={set} />,
  };
}

/** The columns of the lines: their fields and, after them, what the screen adds. */
export function lineColumnsOf(
  model: LinesModel,
  extra: readonly LineColumn[] = [],
): LineItemColumn<AnyRecord>[] {
  return [
    ...model.shown.map((field) => fieldColumnOf(model, field)),
    ...extra.map((one) => ({ value: () => null, ...one })),
  ];
}
