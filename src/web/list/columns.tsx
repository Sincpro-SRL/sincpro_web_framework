"use client";

import type { AnyRecord, FieldMeta, Meta } from "@sincpro/criteria";
import { fieldMetaOf, valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { holdsFile } from "@sincpro/web-framework/core/files";
import { type Total, totalOf } from "@sincpro/web-framework/core/measure";
import {
  BOOKKEEPING,
  defaultFields,
  sortKeyOf,
  textOf,
  viewOf,
} from "@sincpro/web-framework/core/present";
import { isKeyValue, relationFieldOf } from "@sincpro/web-framework/core/relation";
import { KeyName } from "@sincpro/web-framework/web/entity/KeyName";
import type { ChoiceTones } from "@sincpro/web-framework/web/entity/presentation";
import { attachmentOf, attachmentsOf } from "@sincpro/web-framework/web/files";
import { FileShown } from "@sincpro/web-framework/web/FileShown";
import {
  type Aggregate,
  type DataColumn,
  Tag,
  type Tone,
  type YesNoColumn,
} from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * The columns of a table, from the model: name the fields, the rest follows.
 *
 * Context: forge's lists wrote every column by hand — `header: "nombre"`, `value: (p) =>
 * p.display_name`, a date formatter per screen — while the server already said what each field
 * is called and what type it holds. Here a column is a NAME: its header is the model's label,
 * its cell the text the value reads as (`textOf`), its sort key the raw value, and whether it
 * can be ordered is what the server said (`sortable`). A cell is drawn by its TYPE: a choice is a
 * tag in the tone the application declared for its value (`presented(entity, { tones })`), a
 * yes/no a check, an amount the model draws as money is money. A cell that needs more — a link,
 * a figure of its own — is the one thing a screen writes (`cells`). A column that holds a key of
 * another record (`organo_id`, an `EntityID`) reads the record's name, as its picker does: every
 * key of the page asked in ONE request per entity (`useNameOf`), the key until it answers.
 *
 * A column the model adds up at a list's foot (`total`: `sum`, `avg`, `min`, `max`) declares it
 * (`aggregate`), with its own format: the foot reads «Bs 1.204,50» like the cells above it.
 *
 * The fields NOT named still exist: they come after, `optional` and hidden, so the columns
 * menu offers them and nobody edits the screen to see a field the server already sends.
 */
/** The types whose value is one short thing, read whole. */
const DATES = new Set(["date", "datetime", "time"]);

export type ColumnOptions<T> = {
  locale?: string | undefined;
  /** The cells that are not plain text, by field name. */
  cells?: Readonly<Partial<Record<string, (row: T) => ReactNode>>>;
  /** The colour of each value of a choice (`presented(entity, { tones })`). */
  tones?: ChoiceTones<T> | undefined;
  /** How a yes/no column reads — web-ui's `yesNo`: `check` (the default here: ✓ and nothing),
   *  `icon`, `word` — or, with `onToggle`, a `checkbox` / `switch` that writes it from the list. */
  yesNo?: Readonly<Partial<Record<string, YesNoColumn<T>>>> | undefined;
};

/** The model's `total` as web-ui's aggregate. */
const AGGREGATES: Readonly<Record<Total, Aggregate>> = {
  sum: "sum",
  avg: "mean",
  min: "min",
  max: "max",
};

/** How the model adds a field up at a list's foot, as web-ui's `aggregate`. */
export function aggregateOf(
  meta: Meta | null | undefined,
  name: string,
): Aggregate | undefined {
  const total = totalOf(meta, name);
  return total === undefined ? undefined : AGGREGATES[total];
}

/** What a column reads of one row: the value as the row holds it, and the text it says. */
type RowReader<T> = { raw: (row: T) => unknown; text: (row: T) => string };

type Cell<T> = (row: T) => ReactNode;

/**
 * The cell of a column that IS a key of another record — `customer_id` beside its relation, or a
 * key alone —: that record's name. Held beside its key, the record names itself; a key alone asks
 * its name.
 */
function keyCellOf<T extends AnyRecord>(
  meta: Meta | null | undefined,
  name: string,
  raw: (row: T) => unknown,
  locale: string | undefined,
): Cell<T> | undefined {
  const relation = relationFieldOf(meta, name);
  if (relation === undefined || relation.many || relation.key !== name) return undefined;
  return (row) => {
    const key = raw(row);
    if (!isKeyValue(key)) return null;
    const own = relation.held ? valueAt(meta, row, relation.relation) : null;
    return (
      textOf(meta, relation.relation, own, locale) ?? (
        <KeyName target={relation.target} id={String(key)} />
      )
    );
  };
}

/**
 * The cell a field's type asks for; `undefined` for a yes/no, which web-ui draws from its value.
 *
 * Every element is given plain values — the file as the row holds it, never one made for the cell
 * —: web-ui's table leaves alone the rows whose cells say the same.
 */
function typeCellOf<T extends AnyRecord>(
  field: FieldMeta | undefined,
  { raw, text }: RowReader<T>,
  tones: Readonly<Record<string, Tone>> | undefined,
  isWhole: boolean,
): Cell<T> | undefined {
  if (field?.type === "boolean") return undefined;
  // A file — a photo, a scan — is ONE value: its thumbnail and the name it was sent with.
  if (holdsFile(field))
    return field?.many === true
      ? (row) => <FilesCell value={raw(row)} />
      : (row) => <FileCell value={raw(row)} />;
  // A state reads at a glance: its word in a tag, in the tone the application gave it.
  if ((field?.choices?.length ?? 0) > 0)
    return (row) => {
      const word = text(row);
      return word === "" ? null : (
        <Tag tone={tones?.[String(raw(row))] ?? "neutral"}>{word}</Tag>
      );
    };
  return isWhole ? (row) => <span className="whitespace-nowrap">{text(row)}</span> : text;
}

function columnOf<T extends AnyRecord>(
  meta: Meta | null | undefined,
  name: string,
  { locale, cells, tones, yesNo }: ColumnOptions<T>,
  isHidden: boolean,
): DataColumn<T> {
  const view = viewOf(meta, name, locale);
  const field = fieldMetaOf(meta, name);
  const raw = (row: T) => valueAt(meta, row, name);
  const text = (row: T) => textOf(meta, name, raw(row), locale) ?? "";
  const isBoolean = view.type === "boolean";
  const isIdentity = name === meta?.identity;
  const isNumeric = view.numeric || field?.widget === "money";
  const aggregate = aggregateOf(meta, name);
  return {
    id: name,
    header: view.label,
    field: name,
    value: holdsFile(field) ? text : (row) => sortKeyOf(meta, name, raw(row)),
    cell:
      cells?.[name] ??
      keyCellOf(meta, name, raw, locale) ??
      typeCellOf(
        field,
        { raw, text },
        tones?.[name],
        // A code, a date, an amount is read whole: «F-2026-0060» in three lines is three values.
        isIdentity || isNumeric || DATES.has(view.type),
      ),
    // A yes/no reads by its look (web-ui's `YesNo`): with a `text` of its own the table would draw
    // the words instead. A yes is a check and a no is nothing by default — a column of «sí/no» is
    // noise to scan —, and every look still says «sí» / «no» to a screen reader.
    text: isBoolean ? undefined : text,
    yesNo: isBoolean ? { look: "check", ...yesNo?.[name] } : undefined,
    numeric: isNumeric,
    sortable: view.sortable,
    mono: isIdentity || undefined,
    optional: isHidden || undefined,
    defaultHidden: isHidden || undefined,
    aggregate,
    // The foot reads as the cells above it: «Bs 1.204,50», not «1204.5».
    format:
      aggregate === undefined
        ? undefined
        : (value: number) => textOf(meta, name, value, locale) ?? String(value),
  };
}

export function columnsOf<T extends AnyRecord>(
  meta: Meta | null | undefined,
  names?: readonly string[],
  options: ColumnOptions<T> = {},
): DataColumn<T>[] {
  const all = defaultFields(meta);
  const shown = names ?? all.filter((name) => !BOOKKEEPING.has(name));
  const rest = all.filter((name) => !shown.includes(name));
  return [
    ...shown.map((name) => columnOf(meta, name, options, false)),
    ...rest.map((name) => columnOf(meta, name, options, true)),
  ];
}

/** A file in a cell: its thumbnail and the name it was sent with, opened over the page. */
function FileCell({ value }: { value: unknown }) {
  return <FileShown file={attachmentOf(value)} />;
}

/** Several files in one cell: the first by its picture, how many more, and the window that goes
 *  through all of them. */
function FilesCell({ value }: { value: unknown }) {
  const files = attachmentsOf(value);
  const [first, ...rest] = files;
  if (first === undefined) return null;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <FileShown file={first} among={files} />
      {rest.length === 0 ? null : (
        <span className="shrink-0 text-meta text-muted">+{rest.length}</span>
      )}
    </span>
  );
}
