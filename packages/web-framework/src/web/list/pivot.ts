import type { AnyRecord, Bucket, Meta } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { groupKeyOf } from "@sincpro/web-framework/core/groups";
import type { GroupLevel } from "@sincpro/web-framework/core/list";
import { totalOf } from "@sincpro/web-framework/core/measure";
import { fieldLabelOf, shortTextOf, textOf } from "@sincpro/web-framework/core/present";
import { groupNameOf } from "@sincpro/web-framework/web/list/groups";
import type { Pivot, PivotCell, PivotKey } from "@sincpro/web-ui";

/**
 * web-ui's `Pivot` (`folded`), from what the SERVER counted (`usePivot`): the rows axis is the
 * outer groups, the columns axis every inner value that appeared, each crossing an inner group,
 * each row's total its outer group, each column's total the grouping by the columns alone.
 * Nothing is added up here — a margin is read from the base, never summed from cells.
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
 */
export function pivotOf<T extends AnyRecord>({
  crossed,
  byColumn,
  rows,
  columns,
  measures,
  meta,
  locale,
}: {
  /** Grouped by rows, then columns (`usePivot().crossed`). */
  crossed: readonly Bucket<T>[];
  /** Grouped by the columns alone (`usePivot().columns`). */
  byColumn: readonly Bucket<T>[];
  rows: GroupLevel;
  columns: GroupLevel;
  measures: readonly string[];
  meta: Meta | null | undefined;
  locale: string | undefined;
}): Pivot {
  const none = frameworkCopy().list.noValue;
  // A period without a date is web-ui's empty key: it says «sin fecha» and a chart keeps it last.
  const keyFor = (level: GroupLevel) => {
    const said = new Map<string, string>();
    const taken = new Set<string>();
    return (bucket: Bucket<T>): string => {
      const key = groupKeyOf(bucket);
      if (level.grain !== undefined) return key;
      const known = said.get(key);
      if (known !== undefined) return known;
      const read = key === "" ? none : groupNameOf(bucket, meta, locale, key);
      let own = read;
      for (let nth = 2; taken.has(own); nth += 1) own = `${read} (${nth})`;
      said.set(key, own);
      taken.add(own);
      return own;
    };
  };
  const rowKeyOf = keyFor(rows);
  const columnKeyOf = keyFor(columns);
  const cellOf = (bucket: Bucket<T>): PivotCell => ({
    count: bucket.count,
    values: Object.fromEntries(
      measures.map((name) => {
        const value = bucket.measures?.[name];
        return [name, value === null || value === undefined ? null : Number(value)];
      }),
    ),
  });

  const rowKeys: PivotKey[] = crossed.map((bucket) => [rowKeyOf(bucket)]);
  // Columns in the server's order of the columns alone; any value only a crossing has, after.
  const seen = new Set<string>(byColumn.map(columnKeyOf));
  const columnKeys: string[] = [...seen];
  for (const outer of crossed)
    for (const inner of outer.groups ?? []) {
      const key = columnKeyOf(inner);
      if (!seen.has(key)) {
        seen.add(key);
        columnKeys.push(key);
      }
    }

  const at = new Map<string, PivotCell>();
  const rowTotals = new Map<string, PivotCell>();
  for (const outer of crossed) {
    const row = rowKeyOf(outer);
    rowTotals.set(row, cellOf(outer));
    for (const inner of outer.groups ?? [])
      at.set(`${row}\u0000${columnKeyOf(inner)}`, cellOf(inner));
  }
  const columnTotals = new Map(
    byColumn.map((bucket) => [columnKeyOf(bucket), cellOf(bucket)]),
  );

  return {
    rows: {
      levels: [{ ...rows, label: fieldLabelOf(meta, rows.field, locale) }],
      keys: rowKeys,
    },
    columns: {
      levels: [{ ...columns, label: fieldLabelOf(meta, columns.field, locale) }],
      keys: columnKeys.map((key) => [key]),
    },
    measures: measures.map((name) => ({
      id: name,
      header: fieldLabelOf(meta, name, locale),
      format: (value: number) => textOf(meta, name, value, locale) ?? String(value),
      // Under a chart's tick: «Bs 120 k», never the bare number.
      formatShort: (value: number) => shortTextOf(meta, name, value, locale) ?? String(value),
      // Folded by a sum (`measuresOf`'s default): two piles together are the sum of their folds,
      // so a chart may gather a tail into «otros». An average, a minimum, a maximum are not.
      additive: (totalOf(meta, name) ?? "sum") === "sum",
    })),
    cell: (row, column) => at.get(`${row[0] ?? ""}\u0000${column[0] ?? ""}`),
    rowTotal: (row) => rowTotals.get(row[0] ?? ""),
    columnTotal: (column) => columnTotals.get(column[0] ?? ""),
  };
}
