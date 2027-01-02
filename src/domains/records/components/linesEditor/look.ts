import type { FieldName, FieldValue } from "@sincpro/client-framework/fields";
import type { LineAdding } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import type {
  ChoiceTones,
  FieldControl,
} from "@sincpro/web-framework/domains/fields/entrypoints";
import type { ChosenFrom } from "@sincpro/web-framework/domains/relations/entrypoints";
import type { LineEditorState } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** What a control of the screen's own receives for a field of a line: the field's value and
 *  how to change it, as any field control, plus the whole line — a widget may write several
 *  fields at once (a product and its price). A line just added holds little yet. */
export type LineControl<
  Line extends object = AnyRecord,
  Value = unknown,
> = FieldControl<Value> & {
  line: Partial<Line>;
  setLine: (next: Partial<Line>) => void;
};

/** A column that is not a field of the line — its delivery, its buttons: read only. */
export type LineColumn<Line extends object = AnyRecord> = {
  /** Must not be the name of a field of the line. */
  id: string;
  header: string;
  cell: (line: Partial<Line>) => ReactNode;
  /** What the lines' search reads in it. */
  text?: (line: Partial<Line>) => string;
  numeric?: boolean;
};

/**
 * How the lines look and are written, when the screen wants it its way — every piece optional,
 * every one falling back to the model's.
 *
 * Context: «defaults, never cages». The model decides the columns and their controls; a screen
 * can choose and order the columns, draw a cell its way, write a field with a widget of its
 * own (in the cell and in the dialog), add columns that are not fields (a line's picking with a
 * button that opens it), or write the whole dialog. What it does not get to do is break where
 * a line is written: a field with its own control fits a cell, and a required field left out of
 * the columns sends the line to the dialog (`addingOf`). Every field it names is one of the line's.
 */
export type LinesLook<Line extends object = AnyRecord> = {
  /** Where a line is written: the table when it can be (the default), or the dialog. */
  adding?: LineAdding;
  /** The fields drawn as columns, in order — a part of an embedded value by its path
   *  (`discount.percent`). The dialog still holds every field. */
  columns?: readonly FieldName<Line>[];
  /** A field's cell drawn the screen's way, while it reads. */
  cells?: Readonly<Partial<Record<FieldName<Line>, (line: Partial<Line>) => ReactNode>>>;
  /** The colour of each value of a choice, read as a tag — over what the record's look says of
   *  these lines (`RecordLook.parts`). */
  tones?: ChoiceTones<Line>;
  /** What a field of a line is chosen from — rows, a source, a collection —, by the field. Without
   *  it, what the application declared for what the field points at. */
  from?: Readonly<Partial<Record<FieldName<Line>, ChosenFrom>>>;
  /** A field written with the screen's own widget — in its cell and in the dialog. */
  controls?: {
    readonly [Name in FieldName<Line>]?: (
      control: LineControl<Line, FieldValue<Line, Name>>,
    ) => ReactNode;
  };
  /** Columns that are not fields, after the fields. */
  extra?: readonly LineColumn<Line>[];
  /** The many2one «Agregar varios…» fills, one new line per record chosen. Without it, the
   *  line's only to-one relation a person writes (`addManyOf`); `false`: not offered. */
  addMany?: FieldName<Line> | false;
  /** The whole line's dialog, the screen's way. */
  editor?: (
    draft: Partial<Line>,
    set: (next: Partial<Line>) => void,
    state: LineEditorState,
  ) => ReactNode;
};
