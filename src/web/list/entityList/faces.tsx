"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { RecordLink, type ResourceRef, type WorkspaceApi } from "@sincpro/web-composer";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { fieldStateOf } from "@sincpro/web-framework/core/edit";
import { keyFieldOf } from "@sincpro/web-framework/core/identity";
import { recordNameOf, textOf } from "@sincpro/web-framework/core/present";
import type { SavedLook } from "@sincpro/web-framework/core/savedViews";
import { summaryFieldsOf } from "@sincpro/web-framework/core/summary";
import { useFramework } from "@sincpro/web-framework/react/context";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { usePivot } from "@sincpro/web-framework/react/usePivot";
import {
  over,
  presentationOf,
  type TileLook,
} from "@sincpro/web-framework/web/entity/presentation";
import { lazyComponent } from "@sincpro/web-framework/web/lazyComponent";
import { columnsOf } from "@sincpro/web-framework/web/list/columns";
import type {
  EditableColumns,
  EntityListProps,
} from "@sincpro/web-framework/web/list/entityList/props";
import { pivotOf } from "@sincpro/web-framework/web/list/pivot";
import {
  arrangeColumns,
  type CardWays,
  type ColumnLayout,
  laidOutIds,
  layoutShowing,
  RecordCard,
  type RowOf,
  Skeleton,
  specsFromColumns,
  Tag,
  visibleColumns,
} from "@sincpro/web-ui";
import { type ReactNode, Suspense, useMemo, useRef } from "react";

/** The record's own form with one field, loaded when a cell is first edited: it draws a relation
 *  as a list, so a list that imported it would be importing itself. */
const CellEdit = lazyComponent(() =>
  import("@sincpro/web-framework/web/record/CellEdit").then((module) => module.CellEdit),
);

type Editors = Exclude<EditableColumns, readonly string[]>;

const isNames = (editable: EditableColumns | undefined): editable is readonly string[] =>
  Array.isArray(editable);

const namesOf = (editable: EditableColumns | undefined): string =>
  (isNames(editable) ? editable : Object.keys(editable ?? {})).join("\u0000");

/** The application's control for one of them; `undefined`: the one its type asks for. */
function controlOf(editable: EditableColumns | undefined, name: string) {
  const how = isNames(editable) ? true : editable?.[name];
  return how === true ? undefined : how;
}

/** The editable columns by name, each with its control — `true`, the one its type asks for. */
function editorsOf(editable: EditableColumns | undefined): Editors | undefined {
  return isNames(editable)
    ? Object.fromEntries(editable.map((name) => [name, true as const]))
    : editable;
}

/**
 * The same set, read several ways: the table's columns, the sheet's, the order each face sorts
 * by, a row's name and facts, the board's card and the till's tile, the pivot.
 *
 * Context: one set of fields, many faces. The columns are the model's (`columnsOf`), the cell
 * that names a row is the link to its record, and every other face reads the record from those
 * same columns — never a second list of fields. The pivot asks the server only while it is the
 * face on screen.
 */
export function useListFaces<T extends AnyRecord, O extends EntityOperations>({
  listing,
  api,
  idOf,
  columns,
  cells,
  yesNo,
  columnsLeft,
  embedded,
  editable,
  choosing,
  refOf,
  elsewhere,
  opens,
  openInOf,
  present,
  views,
  pivot: pivotAsked,
}: {
  listing: Listing<T, O>;
  api: WorkspaceApi | undefined;
  idOf: (row: T) => string;
  columns: readonly string[] | undefined;
  cells: EntityListProps<T, O>["cells"];
  yesNo: EntityListProps<T, O>["yesNo"];
  /** How the person left the columns: the sheet reads them as the table does. */
  columnsLeft: Pick<SavedLook, "columns" | "layout">;
  embedded: boolean;
  editable: EntityListProps<T, O>["editable"];
  choosing: boolean;
  refOf: (row: T) => ResourceRef;
  elsewhere: readonly string[];
  opens: boolean;
  openInOf: (row: T) => ReactNode;
  present: string;
  views: readonly string[];
  pivot: EntityListProps<T, O>["pivot"];
}) {
  const { meta, locale } = listing;
  const { dateStyle } = useFramework();
  const look = presentationOf(listing.entity);
  const identity = keyFieldOf(meta);

  // The column that names a row carries its link: the identity, or — in a list that does not
  // show it (a relation inside a record) — the record's name, else the first. The link is only
  // the name (`compact`): the places it opens in are the row's ways.
  const named =
    columns === undefined || columns.includes(identity)
      ? identity
      : meta?.display && columns.includes(meta.display)
        ? meta.display
        : (columns[0] ?? identity);
  const rowName = (row: T) =>
    named === identity ? idOf(row) : (textOf(meta, named, row[named], locale) ?? idOf(row));
  const linked: typeof cells =
    choosing || cells?.[named] !== undefined || api === undefined
      ? cells
      : {
          ...cells,
          [named]: (row: T) => (
            <RecordLink api={api} resource={refOf(row)} compact>
              {rowName(row)}
            </RecordLink>
          ),
        };

  // Rebuilt only when what it reads changes: a new set of columns on every render redraws
  // every cell of the table. `columns` is compared by content (it is usually a literal);
  // `cells` arrives stable (`useStableCells`), and `editable` by its columns.
  // As a record's form: with no `edit` nothing can save, and nothing is offered.
  const stored = listing.entity.operations.edit !== undefined;
  const editableNow = useRef(editable);
  editableNow.current = editable;
  const editing = useMemo(
    () => (stored && !choosing ? editorsOf(editable) : undefined),
    // By its columns, as `cells`: the controls are read when a cell opens (`editableNow`).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stored, choosing, namesOf(editable)],
  );
  const names = columns?.join("\u0000");
  const where = elsewhere.join();
  const shown = useMemo(
    () =>
      columnsOf<T>(meta, columns, {
        locale,
        ...(linked ? { cells: linked } : {}),
        ...(look.tones === undefined ? {} : { tones: look.tones }),
        ...(yesNo === undefined ? {} : { yesNo }),
      })
        .map((column) =>
          // A person takes off any column of a list but the one that names its rows. Inside a
          // record a list is its rows: what it shows is the record's to say.
          embedded || column.id === named ? column : { ...column, optional: true },
        )
        .map((column) => {
          // The column that names the row is its link: a link inside a button is neither.
          const how = editing?.[column.id];
          if (how === undefined || column.id === named) return column;
          return {
            ...column,
            edit: {
              when: (row: T) => {
                const state = fieldStateOf(meta, column.id, row);
                return state.visible && !state.readonly;
              },
              render: (row: T, done: () => void) => (
                <Suspense
                  fallback={<Skeleton rows={2} label={frameworkCopy().record.loading} />}
                >
                  <CellEdit
                    entity={listing.entity}
                    id={idOf(row)}
                    name={column.id}
                    as={controlOf(editableNow.current, column.id)}
                    done={done}
                  />
                </Suspense>
              ),
            },
          };
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      meta,
      locale,
      names,
      cells,
      yesNo,
      api,
      where,
      opens,
      dateStyle,
      look.tones,
      embedded,
      named,
      editing,
    ],
  );

  const specs = useMemo(() => specsFromColumns(shown, false), [shown]);
  // A view kept before 6.0 says every column it had on screen: read here, where the list's own are
  // known, and from the first change on it is only what changed.
  const columnsLayout: ColumnLayout | undefined = useMemo(
    () =>
      columnsLeft.columns === undefined
        ? columnsLeft.layout
        : layoutShowing(specs, columnsLeft.layout, columnsLeft.columns),
    [specs, columnsLeft],
  );
  // The sheet's columns are the table's on screen: one set of fields, two ways to read them.
  const sheetColumns = useMemo(
    () =>
      visibleColumns(
        arrangeColumns(shown, columnsLayout),
        laidOutIds(specs, columnsLayout),
      ).map((column) => ({
        id: column.id,
        header: String(column.header),
        ...(column.numeric === true ? { numeric: true } : {}),
        // A state in a toned tag, as the table draws it — not a painted cell, which is how
        // a sheet marks a value out of range.
        ...(look.tones?.[column.id] === undefined ? {} : { look: "tag" as const }),
      })),
    [shown, specs, look.tones, columnsLayout],
  );
  const sortStates = useMemo(
    () =>
      listing.order.map((one) => ({
        key: one.field,
        direction: one.descending ? ("desc" as const) : ("asc" as const),
      })),
    [listing.order],
  );
  // The faces with no headers (rows, board) sort too, by the fields the model marks sortable.
  const sortable = useMemo(
    () =>
      shown
        .filter((column) => column.sortable === true && column.field !== undefined)
        .map((column) => ({ field: column.field!, label: String(column.header) })),
    [shown],
  );

  // A state the application gave colours to is the row's tag — and not again among its facts.
  const stateField = summaryFieldsOf(meta, {}, listing.entity.summary).state;
  const stateTones = stateField === undefined ? undefined : look.tones?.[stateField];
  // A row and a card read the record by its display and the first fields shown beside it.
  const display = meta?.display || identity;
  const facts = shown
    .filter(
      (c) =>
        c.id !== display &&
        c.id !== identity &&
        !c.defaultHidden &&
        (stateTones === undefined || c.id !== stateField),
    )
    .slice(0, 3);
  const tagOf = (row: T): { tags?: ReactNode } => {
    if (stateTones === undefined || stateField === undefined) return {};
    const word = textOf(meta, stateField, row[stateField], locale);
    return word === null
      ? {}
      : { tags: <Tag tone={stateTones[String(row[stateField])] ?? "neutral"}>{word}</Tag> };
  };
  const rowOf = (row: T): RowOf =>
    over(
      {
        name: recordNameOf(meta, row, locale),
        meta: [
          // The key only where the list reads it: one that leaves it out (a relation inside a
          // record) does not print a UUID on every row.
          ...(display === identity || named !== identity ? [] : [idOf(row)]),
          ...facts.map((c) => textOf(meta, c.id, row[c.id], locale)).filter(Boolean),
        ].join(" · "),
        ...(elsewhere.length === 0 ? {} : { actions: openInOf(row) }),
        ...tagOf(row),
      },
      look.row?.(row),
    );
  // Without a look of its own, the board's card — and the tile — is web-ui's, made of the row.
  // With one, the same card under it, and pressing it is still the list's: web-ui hands an own
  // card the list's press rule (`ways.press`: open, or choose). A tile is the same card in its
  // `tile` shape, under its own look.
  const cardFrom = (own: ((row: T) => TileLook) | undefined, layout?: "tile") =>
    own === undefined
      ? undefined
      : (row: T, ways: CardWays) => {
          const d = rowOf(row);
          return (
            <RecordCard
              {...over(
                {
                  title: d.name,
                  ...(d.tags === undefined ? {} : { tags: d.tags }),
                  ...(d.meta === undefined ? {} : { meta: d.meta }),
                },
                own(row),
              )}
              layout={layout}
              onOpen={ways.press}
            />
          );
        };

  // The pivot asks the server only while it is the face on screen.
  const axes =
    pivotAsked === undefined || present !== "pivot" || !views.includes("pivot")
      ? null
      : {
          rows:
            typeof pivotAsked.rows === "string"
              ? { field: pivotAsked.rows }
              : pivotAsked.rows,
          columns:
            typeof pivotAsked.columns === "string"
              ? { field: pivotAsked.columns }
              : pivotAsked.columns,
          ...(pivotAsked.measures === undefined ? {} : { measures: pivotAsked.measures }),
        };
  const crossing = usePivot(listing, axes);
  const folded =
    axes === null
      ? null
      : pivotOf({
          crossed: crossing.crossed,
          byColumn: crossing.columns,
          rows: axes.rows,
          columns: axes.columns,
          measures: crossing.measures,
          meta,
          locale,
        });

  return {
    columns: shown,
    columnsLayout,
    sheetColumns,
    sortStates,
    sortable,
    rowOf,
    cardOfRow: cardFrom(look.card),
    tileOfRow: cardFrom(look.tile, "tile"),
    tones: look.tones,
    folded,
  };
}
