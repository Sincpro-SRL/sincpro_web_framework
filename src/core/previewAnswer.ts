import type { AnyRecord, Meta } from "@sincpro/criteria";
import type { FieldStates } from "@sincpro/web-framework/core/fieldState";
import { keyTextOf } from "@sincpro/web-framework/core/identity";
import { editableLines, lineIdentityOf } from "@sincpro/web-framework/core/lines";
import type { Advice } from "@sincpro/web-framework/core/refusals";

/** sincpro_framework's `ResponsePreviewEntity` (3.28.2): computed values, each field's state
 *  (`states`, a list's lines in `items`), and what the domain warned (`warnings`). */
export type Preview = { values?: AnyRecord; states?: FieldStates; warnings?: Advice[] };

const isPosition = (name: string) => name === String(Number(name));

/** The ids made up for the lines that were sent without one, each with its line's position: of the
 *  names the answer uses, in order, the ones nobody sent. */
function madeUpIds(
  sent: readonly AnyRecord[],
  named: readonly string[],
  identity: string,
): ReadonlyMap<string, number> {
  const own = sent.map((line) => keyTextOf(line[identity]));
  const unnamed = own.flatMap((id, position) => (id === "" ? [position] : []));
  const madeUp = named.filter((id) => !own.includes(id) && !isPosition(id));
  return new Map(
    unnamed.flatMap((position, turn) => {
      const id = madeUp[turn];
      return id === undefined ? [] : [[id, position]];
    }),
  );
}

/**
 * A preview's answer that names no line by an id it made up: one that was sent without an id is
 * named as the screen names it, by its position.
 *
 *     withoutMadeUpIds(saleMeta, { lines: [{ quantity: 0 }] }, {
 *       values: { lines: [{ id: "0192…", quantity: 0, amount: "0.00" }] },
 *       warnings: [{ message: "One at least.", path: ["lines", "0192…", "quantity"] }],
 *     })
 *       ->  { values: { lines: [{ quantity: 0, amount: "0.00" }] },
 *             warnings: [{ message: "One at least.", path: ["lines", 0, "quantity"] }] }
 *
 * Context: a line that is not stored has no id, and sincpro_framework makes one up to compute it,
 * another each time it is asked. Taken for the line's own, it was another line on screen: its row was
 * drawn again under the hands of who was writing it, and what they typed next went nowhere. What the
 * answer says of that line — a rule it breaks, a field it asks for — it says by that same id.
 */
export function withoutMadeUpIds(
  meta: Meta | null | undefined,
  sent: AnyRecord,
  { values, states, warnings }: Preview,
): Preview {
  const answer: Preview = { values, states, warnings };
  for (const [name, lines] of Object.entries(sent)) {
    const identity = lineIdentityOf(meta?.fields[name]);
    if (!Array.isArray(lines) || identity === "") continue;
    const answered: unknown = values?.[name];
    // A list nothing was computed of is left out of the values, and its states still name each line.
    const computed = answered === undefined ? null : editableLines(answered);
    const items = states?.[name]?.items ?? {};
    const named = computed?.map((line) => keyTextOf(line[identity])) ?? Object.keys(items);
    const madeUp = madeUpIds(lines as AnyRecord[], named, identity);
    if (madeUp.size === 0) continue;
    if (computed !== null)
      answer.values = {
        ...answer.values,
        [name]: computed.map((line) => {
          const { [identity]: id, ...own } = line;
          return madeUp.has(keyTextOf(id)) ? own : line;
        }),
      };
    const said = Object.entries(items).map(
      ([id, fields]) => [String(madeUp.get(id) ?? id), fields] as const,
    );
    answer.states = {
      ...answer.states,
      [name]: { ...states?.[name], items: Object.fromEntries(said) },
    };
    answer.warnings = answer.warnings?.map((one) => {
      const [field, id, ...rest] = one.path ?? [];
      const position = field === name ? madeUp.get(String(id)) : undefined;
      return position === undefined ? one : { ...one, path: [name, position, ...rest] };
    });
  }
  return answer;
}
