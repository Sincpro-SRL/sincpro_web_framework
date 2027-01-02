"use client";

import { type FieldName, type LineOf, valueAt } from "@sincpro/client-framework/fields";
import type { RecordReading } from "@sincpro/client-framework/react";
import {
  blankLine,
  defaultsOf,
  editableLines,
  moved,
  sameLine,
} from "@sincpro/client-framework/records";
import { useLatest, useLatestWriter } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { broughtBack } from "@sincpro/web-framework/domains/records/components/linesEditor/broughtBack";
import { lineColumnsOf } from "@sincpro/web-framework/domains/records/components/linesEditor/columns";
import { LineForm } from "@sincpro/web-framework/domains/records/components/linesEditor/LineForm";
import type { LinesLook } from "@sincpro/web-framework/domains/records/components/linesEditor/look";
import { useLinesModel } from "@sincpro/web-framework/domains/records/components/linesEditor/model";
import {
  cellStateOf,
  lineFlagOf,
} from "@sincpro/web-framework/domains/records/components/linesEditor/said";
import { useAddMany } from "@sincpro/web-framework/domains/records/components/linesEditor/useAddMany";
import { useLinePaste } from "@sincpro/web-framework/domains/records/components/linesEditor/useLinePaste";
import { OwnChooser } from "@sincpro/web-framework/domains/relations/entrypoints";
import { LineItems } from "@sincpro/web-ui";

const AS_THE_MODEL_SAYS: LinesLook = {};

/**
 * What a `<RecordLinesEditor>` takes: the record, which of its relations, and its lines on
 * screen.
 */
export type RecordLinesEditorProps<
  T extends object,
  Name extends FieldName<T> = FieldName<T>,
> = {
  /** The record they belong to, as `useRecord` answers it. */
  record: RecordReading<T>;
  /** Which of its relations. */
  name: Name;
  /** The list as on screen (`editableLines(edit.values[name])`), never a page. */
  lines: readonly AnyRecord[];
  /** The screen's way, piece by piece. */
  look?: LinesLook<LineOf<T, Name>>;
};

/**
 * The lines of an aggregate, edited inside its record: web-ui's `LineItems` over the record's
 * edit — what the screen holds is the whole list, and every change writes it back with
 * `edit.set(name, next)`, so it is dirty, previewed, saved and discarded like any field.
 *
 * Context: a one2many of no entity of its own (the lines of an invoice) used to be drawn read
 * only (`RecordLines`). sincpro_framework writes such lines in the aggregate's own command, as
 * the whole list in order; a new line goes without an id (the client's `lineKey`). What `LineItems` does
 * — add, edit, remove with «Deshacer», reorder — is the screen's: only the list that results
 * travels. Each column is a field of the line model (`meta.fields[name].definition`, its
 * values: `lineFields`), its control the one its type asks for — a many2one, the picker of its
 * entity (`LineCell`) — its state the line model's hints over the line refined by the server's
 * `items[i]` (`edit.cell`). A server error or warning that points into a cell
 * (`#/values/lines/1/qty`, `["lines", 1, "price"]`) is said IN that cell (web-ui 1.6
 * `cellState`); one about the line as a whole, on the line (`flag`).
 *
 * WHERE a line is written is one decision (`addingOf`): in the TABLE — «Agregar una línea» is
 * its last row, a row is written where it is, the pencil opens the whole line in its dialog —
 * whenever every column a person writes fits a cell; in the DIALOG otherwise, or when the
 * screen asks (`look.adding="editor"`), and then the cells only read. The screen may draw it
 * its way (`LinesLook`) without breaking that rule. A row that cannot be finished where
 * it was opened is a trap, so «inline» is never forced. On a narrow box web-ui draws the lines
 * as cards that open the dialog.
 *
 * Only a WHOLE list is editable: a record that brought one page of 1 000 lines draws them read
 * only (`RecordLines`, «se muestran 50 de 1000»), because a page written back whole deletes
 * every line it did not bring.
 */
export function RecordLinesEditor<T extends object, Name extends FieldName<T>>({
  record: given,
  name,
  lines,
  look: asked,
}: RecordLinesEditorProps<T, Name>) {
  // Its lines are records of the structure's own, whatever holds them.
  const record = given as RecordReading<AnyRecord>;
  const look = (asked as LinesLook | undefined) ?? AS_THE_MODEL_SAYS;
  const { edit } = record;
  const model = useLinesModel(record, name, lines, look);
  const { definition, identity, keyOf } = model;
  // A callback of `LineItems` can run long after its draw — «Deshacer» in a notice, seconds after
  // the line went —: every change starts from the list on screen THEN.
  const list = useLatestWriter<readonly AnyRecord[]>(lines, (next) => edit.set(name, next));
  const stored = useLatest(editableLines(valueAt(record.meta, record.record, name)) ?? []);
  const newLine = () => blankLine(defaultsOf(definition), identity);
  const addMany = useAddMany(model, list, newLine, look.addMany);
  const paste = useLinePaste(model, edit, list, look.extra);

  // Inside a line «Buscar más…» is the picker's own chooser, never the workspace's — the
  // screen's own controls included (`OwnChooser`).
  return (
    <OwnChooser>
      <LineItems<AnyRecord>
        lines={lines}
        columns={lineColumnsOf(model, look.extra)}
        getLineId={keyOf}
        mode={model.isWritten ? "edit" : "read"}
        adding={model.adding}
        newLine={newLine}
        moreAdds={
          addMany === undefined
            ? undefined
            : [{ label: frameworkCopy().record.addMany, onAdd: addMany }]
        }
        onChange={(key, next) =>
          list.write((all) =>
            all.map((one) => (keyOf(one) === key ? sameLine(one, next) : one)),
          )
        }
        onAdd={(line) => list.write((all) => [...all, line])}
        onRemove={(key) => list.write((all) => all.filter((one) => keyOf(one) !== key))}
        onRestore={(line, index) => {
          const all = broughtBack(model, list.now(), line, index, stored.current);
          // Written as they are, they would be a change to save.
          if (all !== list.now()) list.write(() => all);
        }}
        onReorder={(key, before) => list.write((all) => moved(all, identity, key, before))}
        onPasteLines={paste}
        cellState={(line, field) => cellStateOf(model, edit, line, field)}
        flag={(line) => lineFlagOf(model, edit, line)}
        editor={(draft, set, state) =>
          look.editor === undefined ? (
            <LineForm model={model} edit={edit} draft={draft} set={set} />
          ) : (
            look.editor(draft, set, state)
          )
        }
      />
    </OwnChooser>
  );
}
