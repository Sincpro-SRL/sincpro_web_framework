import type { PivotReading } from "@sincpro/client-framework/react";
import {
  type Crossing,
  fieldLabelOf,
  groupKeyOf,
  type PivotLine,
} from "@sincpro/client-framework/records";
import type { AnyRecord, Bucket, Level, Meta } from "@sincpro/criteria";
import {
  drawnLevel,
  groupNameOf,
} from "@sincpro/web-framework/domains/collections/services/groups";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import {
  axisLabels,
  pathKey,
  type Pivot,
  type PivotAxis,
  type PivotCell,
  type PivotKey,
} from "@sincpro/web-ui";

/** A crossing with what says how its figures read: what `usePivot` and `readPivot` answer. */
export type Crossed<T extends object> = Crossing<T> & Pick<PivotReading<T>, "figures">;

/** What a crossing is read with: the structure of its set, and the language. */
type ReadWith = { meta: Meta | null | undefined; locale: string | undefined };

/** A group somebody pressed: how many it is, the question that opens its records (`criteria`), and how
 *  it reads — «Norte · Pan». */
export type PressedGroup<T extends object = AnyRecord> = Bucket<T> & {
  readonly name: string;
};

/** What web-ui draws of a crossing, and the way back from what is pressed on it. */
export type DrawnPivot<T extends object> = {
  pivot: Pivot;
  /** What a figure is of: where a row meets a column, or the row in all without one. `undefined` where
   *  nothing fell, and where no question opens it. */
  groupOf: (row: PivotKey, column?: PivotKey) => PressedGroup<T> | undefined;
  /** Whether there is a question that opens its groups: «every Monday» is no condition on a date. */
  opens: boolean;
  /** The row a key is of — a bar pressed, a row of the grid —: how many, and the question that opens
   *  it (`total.criteria`). */
  rowOf: (key: PivotKey) => PivotLine<T> | undefined;
  columnOf: (key: PivotKey) => PivotLine<T> | undefined;
};

/** What a level below a subtotal reads as: nothing, and never «no date», which is what web-ui makes of an
 *  empty key. */
const BLANK = " ";

/** One side of a crossing as web-ui draws it, each of its keys with the line it is of. */
function drawnSide<T extends object>(
  lines: readonly PivotLine<T>[],
  levels: readonly Level[],
  { meta, locale }: ReadWith,
): { axis: PivotAxis; lineOf: ReadonlyMap<string, PivotLine<T>> } {
  const { noValue, subtotal } = frameworkCopy().list;
  const known = new Map<string, string>();
  const taken = new Set<string>();
  /** What something reads as, told apart from the ones beside it that read the same. */
  const named = (read: string, inside: PivotKey): string => {
    let own = read;
    for (let nth = 2; taken.has(pathKey([...inside, own])); nth += 1)
      own = `${read} (${String(nth)})`;
    taken.add(pathKey([...inside, own]));
    return own;
  };
  const nameOf = (bucket: Bucket<T>, level: Level | undefined, inside: PivotKey): string => {
    const key = groupKeyOf(bucket);
    // The period itself: web-ui reads it by the level's grain.
    if (level?.grain != null) return key;
    const place = pathKey([...inside, "", key]);
    const said = known.get(place);
    if (said !== undefined) return said;
    const own = named(
      key === "" ? noValue : groupNameOf(bucket, meta, locale, key, level),
      inside,
    );
    known.set(place, own);
    return own;
  };
  const lineOf = new Map<string, PivotLine<T>>();
  const keys = lines.map((line) => {
    const path = line.path.reduce<PivotKey>(
      (inside, bucket, depth) => [...inside, nameOf(bucket, levels[depth], inside)],
      [],
    );
    const below = levels.slice(path.length + 1).map(() => BLANK);
    const key = line.isSubtotal ? [...path, named(subtotal, path), ...below] : path;
    lineOf.set(pathKey(key), line);
    return key;
  });
  return {
    axis: {
      levels: levels.map((level) => ({
        ...drawnLevel(level),
        label: fieldLabelOf(meta, level.field, locale),
      })),
      keys,
    },
    lineOf,
  };
}

/**
 * web-ui's `Pivot` (`folded`) of a crossing: its sides, as many levels as each one has, and where they
 * meet. Nothing is added up here — a margin is what was worked out of the whole row, never the sum of
 * its cells.
 *
 * A key is how its value READS («Pagada», «Efectivo»): the grid draws keys, and the server's
 * value («paid») is not a word for a person. Two groups that read the same — two customers of
 * one name, two records the caller may not read — are told apart by a number, «Juan Pérez» and
 * «Juan Pérez (2)»: under one key, both would show the figures of the last.
 *
 * A level cut by a grain is the exception: its key is the period the server counted
 * («2026-11»), which web-ui reads by the level's grain — «Noviembre de 2026» in the grid, «nov»
 * under a chart's tick — and which lets a chart fill the months nothing fell in. Read as the
 * field's value, a month was an instant: «31/10/2026 20:00» in La Paz.
 *
 * With no columns, each row's own figures are its only column: a table of a set by one of its fields, and
 * a chart of one series.
 *
 * A subtotal is a row, or a column, like the others: «Oruro · Total», before the products of Oruro.
 */
export function pivotOf<T extends object>(
  { rows, columns, levels, cellOf, total, figures }: Crossed<T>,
  read: ReadWith,
): DrawnPivot<T> {
  const down = drawnSide(rows, levels.rows, read);
  const across = drawnSide(columns, levels.columns, read);
  const drawn = (bucket: Bucket<T> | undefined): PivotCell | undefined =>
    bucket && {
      count: bucket.count,
      values: Object.fromEntries(
        figures.map(({ name }) => {
          const value = bucket.measures?.[name];
          return [name, value === null || value === undefined ? null : Number(value)];
        }),
      ),
    };
  const rowOf = (key: PivotKey) => down.lineOf.get(pathKey(key));
  const columnOf = (key: PivotKey) => across.lineOf.get(pathKey(key));
  const totalOfRow = (key: PivotKey) => drawn(rowOf(key)?.total);
  const isCrossed = levels.columns.length > 0;
  const opens = [...levels.rows, ...levels.columns].every(({ part }) => part == null);
  const groupOf = (row: PivotKey, column?: PivotKey): PressedGroup<T> | undefined => {
    const line = rowOf(row);
    if (!opens || line === undefined) return undefined;
    const said = axisLabels(down.axis, row.slice(0, line.path.length));
    if (!isCrossed || column === undefined) return { ...line.total, name: said.join(" · ") };
    const other = columnOf(column);
    const group = other && cellOf(line, other);
    if (group === undefined) return undefined;
    const above = axisLabels(across.axis, column.slice(0, other?.path.length));
    return { ...group, name: [...said, ...above].join(" · ") };
  };
  const [only, ...others] = figures;
  // Several figures name themselves over their columns; one alone is named by its column.
  const alone: PivotAxis =
    only === undefined || others.length > 0
      ? { levels: [], keys: [[]] }
      : { levels: [{ field: only.name, label: "" }], keys: [[only.label]] };
  return {
    pivot: {
      rows: down.axis,
      columns: isCrossed ? across.axis : alone,
      measures: figures.map(({ name, label, isAdditive, textOf, shortTextOf }) => ({
        id: name,
        header: label,
        format: (value: number) => textOf(value) ?? String(value),
        // Under a chart's tick: «Bs 120 k», never the bare number.
        formatShort: (value: number) => shortTextOf(value) ?? String(value),
        // Two piles together are the sum of theirs: a chart may gather a tail into «otros».
        additive: isAdditive,
      })),
      cell: (row, column) => {
        if (!isCrossed) return totalOfRow(row);
        const [line, other] = [rowOf(row), columnOf(column)];
        return line && other && drawn(cellOf(line, other));
      },
      rowTotal: isCrossed ? totalOfRow : undefined,
      // With one column, what is under it is everything.
      columnTotal: (key) => drawn(isCrossed ? columnOf(key)?.total : total),
      total: drawn(total),
    },
    groupOf,
    opens,
    rowOf,
    columnOf,
  };
}
