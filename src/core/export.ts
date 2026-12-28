import type { Meta } from "@sincpro/criteria";
import { labelOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { defaultFields } from "@sincpro/web-framework/core/present";

/**
 * A list exported for a person: the records of the list's question — its filter and its order —
 * as the server exports them (JSON Lines), written as a CSV a spreadsheet opens the region's way.
 *
 *     const csv = csvOf(jsonLines, exportColumnsOf(meta, "es"), "es-BO");
 *     // BOM + "Número;Cliente;Total\nF-2026-0001;Globex Bolivia;1150,50\n…"
 *
 * Context: sincpro_framework exports Parquet, Arrow or JSON Lines (web-framework#32) — formats for
 * analysis. Whoever asks «export it for the accountant» opens a spreadsheet: a CSV with the
 * model's words as its headers. Where the region writes a decimal comma (`es-BO`: «1150,50»), a
 * spreadsheet expects `;` between cells, so that is what is written; a BOM in front keeps the
 * accents. A value is written as it is — a number without thousands, a day as `2026-11-30` —: a
 * spreadsheet reads them as numbers and dates, not as text a person typed.
 */

/** One column of an export: the field it reads, and the header a person reads. */
export type ExportColumn = { field: string; label: string };

/** The model's fields a list shows, each headed by its label in `locale`. */
export function exportColumnsOf(
  meta: Meta | null | undefined,
  locale?: string,
): ExportColumn[] {
  return defaultFields(meta).map((field) => ({ field, label: labelOf(meta, field, locale) }));
}

/** How the region writes a decimal: «,» in `es-BO`, «.» in `en-US`. */
export function decimalOf(region: string | undefined): string {
  return (1.5).toLocaleString(region).includes(",") ? "," : ".";
}

/** In front of the file: a spreadsheet reads it as UTF-8, and the accents stay. */
const BOM = String.fromCharCode(0xfeff);

/** One cell: quoted when it holds the separator, a quote or a line break. */
function cellOf(value: unknown, separator: string, decimal: string): string {
  const copy = frameworkCopy().value;
  const text =
    value === null || value === undefined
      ? ""
      : typeof value === "number"
        ? String(value).replace(".", decimal)
        : typeof value === "boolean"
          ? value
            ? copy.yes
            : copy.no
          : typeof value === "object"
            ? JSON.stringify(value)
            : String(value);
  return /["\n\r]/.test(text) || text.includes(separator)
    ? `"${text.replaceAll('"', '""')}"`
    : text;
}

/**
 * The CSV of JSON Lines — one record per line, blank lines skipped —: the headers, then a row per
 * record with each column's value.
 */
export function csvOf(
  jsonLines: Iterable<string>,
  columns: readonly ExportColumn[],
  region: string | undefined,
): string {
  const decimal = decimalOf(region);
  const separator = decimal === "," ? ";" : ",";
  const rows = [columns.map((one) => cellOf(one.label, separator, decimal)).join(separator)];
  for (const line of jsonLines) {
    if (line.trim() === "") continue;
    const record = JSON.parse(line) as Record<string, unknown>;
    rows.push(
      columns
        .map((one) => cellOf(valueAt(null, record, one.field), separator, decimal))
        .join(separator),
    );
  }
  return `${BOM}${rows.join("\n")}\n`;
}
