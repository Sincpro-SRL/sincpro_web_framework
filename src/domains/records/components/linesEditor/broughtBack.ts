import type { AnyRecord } from "@sincpro/criteria";
import type { LinesModel } from "@sincpro/web-framework/domains/records/components/linesEditor/model";

/**
 * The lines with one taken out before put back where it was — by the «Deshacer» of its notice, which
 * outlives the edit it was taken out of:
 *
 * - discarded since, the line is back already: the lines are left as they are, the same ones;
 * - saved since, the server has no such line any more (`stored`, what the record holds there): it
 *   comes back as a new one, because the server refuses an id it does not know.
 */
export function broughtBack(
  { identity, keyOf }: LinesModel,
  lines: readonly AnyRecord[],
  line: AnyRecord,
  index: number,
  stored: readonly AnyRecord[],
): readonly AnyRecord[] {
  const isThere = (held: readonly AnyRecord[]) =>
    held.some((one) => keyOf(one) === keyOf(line));
  if (isThere(lines)) return lines;
  const { [identity]: id, ...asNew } = line;
  const isNew = id === undefined || id === null || id === "";
  return lines.toSpliced(index, 0, isNew || isThere(stored) ? line : asNew);
}
