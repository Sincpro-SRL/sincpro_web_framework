"use client";

import { type RecordDefinition, textOf } from "@sincpro/client-framework";
import type { SavedLook } from "@sincpro/client-framework/collections";
import { keyFieldOf, recordKeyOf, valueAt } from "@sincpro/client-framework/fields";
import type { Collection } from "@sincpro/client-framework/react";
import { fieldStateOf } from "@sincpro/client-framework/records";
import { useLatest, useSameList } from "@sincpro/client-framework/screens";
import type { Meta } from "@sincpro/criteria";
import type {
  CollectionListProps,
  EditableColumns,
  ListCells,
} from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { columnsOf } from "@sincpro/web-framework/domains/collections/components/columns";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import type { RecordLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import { tonesOf } from "@sincpro/web-framework/domains/fields/entrypoints/internal";
import {
  arrangeColumns,
  type ColumnLayout,
  type DataColumn,
  laidOutIds,
  layoutShowing,
  lazyComponent,
  Skeleton,
  specsFromColumns,
  visibleColumns,
} from "@sincpro/web-ui";
import { useMemo } from "react";

/** The record's own form with one field, loaded when a cell is first edited: it draws a relation
 *  as a list, so a list that imported it would be importing itself. */
const CellEdit = lazyComponent(
  () =>
    import("@sincpro/web-framework/domains/records/components/CellEdit").then(
      (module) => module.CellEdit,
    ),
  () => <Skeleton rows={2} label={frameworkCopy().record.loading} />,
);

/** The controls of the columns changed from the list: `true`, the one the field's type asks for. */
type Editors = Exclude<EditableColumns, readonly string[]>;
type Editor = NonNullable<Editors[string]>;

const NO_NAMES: readonly string[] = [];

function editorsOf(editable: EditableColumns): Editors {
  const isNames = (one: EditableColumns): one is readonly string[] => Array.isArray(one);
  return isNames(editable)
    ? Object.fromEntries(editable.map((name) => [name, true as const]))
    : editable;
}

/** The column that names a row, and so is the link to its record: the key, or — in a list that
 *  leaves it out, as a relation inside a record does — the record's name, else the first one. */
function namingColumnOf(
  key: string,
  meta: Meta | null | undefined,
  names: readonly string[] | undefined,
): string {
  if (names === undefined || names.includes(key)) return key;
  return meta?.display && names.includes(meta.display) ? meta.display : (names[0] ?? key);
}

/** A cell changed where it is read, by the record's own rules. */
function cellEditOf<T extends object>(
  record: RecordDefinition<T, unknown>,
  meta: Meta | null | undefined,
  name: string,
  editor: Editor,
): DataColumn<T>["edit"] {
  return {
    when: (row) => {
      const state = fieldStateOf(meta, name, row);
      return state.visible && !state.readonly;
    },
    render: (row, done) => (
      <CellEdit
        definition={record as RecordDefinition}
        id={recordKeyOf(meta ?? record, row)}
        name={name}
        as={editor === true ? undefined : editor}
        done={done}
      />
    ),
  };
}

/**
 * The fields of the set as columns: the table's, the sheet's — the same ones, as the person
 * arranged them — and what the faces with no headers sort by.
 *
 * Context: one set of fields, many faces. The columns are the structure's (`columnsOf`); the one that
 * names a row is drawn as the screen says (`nameCell`): the link to its record. They are made again when what the screen says is other,
 * and that costs nothing: web-ui's table asks each cell what it draws and leaves alone the rows
 * that answer the same, so `cells`, `editable` and `yesNo` are written inline.
 */
export function useListColumns<T extends object>({
  collection,
  record,
  look,
  columns,
  cells,
  yesNo,
  editable,
  columnsLeft,
  embedded,
  choosing,
  nameCell,
}: {
  collection: Collection<T>;
  /** Who stores a row: what makes a cell one that may be changed. */
  record: RecordDefinition<T, unknown> | undefined;
  look: RecordLook<T>;
  columns: readonly string[] | undefined;
  cells: ListCells<T> | undefined;
  yesNo: CollectionListProps<T>["yesNo"];
  editable: EditableColumns | undefined;
  /** How the person left the columns: the sheet reads them as the table does. */
  columnsLeft: Pick<SavedLook, "columns" | "layout">;
  embedded: boolean;
  choosing: boolean;
  /** How the cell that names a row is drawn. */
  nameCell: CollectionListProps<T>["nameCell"];
}) {
  const { definition, meta, locale, order } = collection;
  const { tones } = look;
  const written = useSameList(columns ?? NO_NAMES);
  const names = columns === undefined ? undefined : written;
  const naming = namingColumnOf(keyFieldOf(meta ?? definition), meta, names);
  const isLinked = nameCell !== undefined;
  const linked = useLatest(nameCell);

  const drawn = useMemo<typeof cells>(() => {
    // Opened to choose, the row's press answers; and a cell the screen draws is the screen's.
    if (choosing || !isLinked || cells?.[naming] !== undefined) return cells;
    return {
      ...cells,
      [naming]: (row: T) => {
        const id = recordKeyOf(meta ?? definition, row);
        const name = textOf(meta, naming, valueAt(meta, row, naming), locale) ?? id;
        return linked.current?.(row, name) ?? name;
      },
    };
  }, [cells, choosing, definition, isLinked, linked, locale, meta, naming]);

  // As a record's form: with nobody who stores one nothing can be saved, and nothing is offered.
  const isStored = record?.save !== undefined;
  const editors = useMemo(
    () => (editable === undefined || choosing || !isStored ? {} : editorsOf(editable)),
    [editable, choosing, isStored],
  );

  const shown = useMemo(
    () =>
      columnsOf<T>(meta, names, { locale, cells: drawn, tones, yesNo }).map((column) => {
        // The one that names its rows stays: a person takes off any other, and nothing is written
        // over it — a link inside a button is neither.
        if (column.id === naming) return column;
        const editor = editors[column.id];
        return {
          ...column,
          // Inside a record a list is its rows: what it shows is the record's to say.
          optional: embedded ? column.optional : true,
          edit:
            editor === undefined || record === undefined
              ? undefined
              : cellEditOf(record, meta, column.id, editor),
        };
      }),
    [drawn, editors, embedded, record, locale, meta, names, naming, tones, yesNo],
  );

  const specs = useMemo(() => specsFromColumns(shown, false), [shown]);
  // A view kept before 6.0 says every column it had on screen: read here, where the list's own are
  // known, and from the first change on it is only what changed.
  const layout: ColumnLayout | undefined = useMemo(
    () =>
      columnsLeft.columns === undefined
        ? columnsLeft.layout
        : layoutShowing(specs, columnsLeft.layout, columnsLeft.columns),
    [specs, columnsLeft],
  );
  const sheetColumns = useMemo(
    () =>
      visibleColumns(arrangeColumns(shown, layout), laidOutIds(specs, layout)).map(
        (column) => ({
          id: column.id,
          header: column.header,
          numeric: column.numeric,
          // A state in a toned tag, as the table draws it — not a painted cell, which is how
          // a sheet marks a value out of range.
          look: tonesOf(tones, column.id) === undefined ? undefined : ("tag" as const),
        }),
      ),
    [shown, specs, tones, layout],
  );
  const sort = useMemo(
    () =>
      order.map((one) => ({
        key: one.field,
        direction: one.descending ? ("desc" as const) : ("asc" as const),
      })),
    [order],
  );
  // The faces with no headers (rows, board) sort too, by the fields the model marks sortable.
  const sortable = useMemo(
    () =>
      shown.flatMap(({ field, header, sortable: isSortable }) =>
        isSortable === true && field !== undefined ? [{ field, label: header }] : [],
      ),
    [shown],
  );
  return { columns: shown, naming, layout, sheetColumns, sort, sortable };
}
