import { type AnyRecord, choicesOf, type Meta } from "@sincpro/criteria";
import { needsToReach, type StageNeed } from "@sincpro/web-framework/core/edit";

/** One stage of the way a record goes: a value of the field that says where it stands. */
export type RecordStage = {
  /** The value as text: what keys it. */
  id: string;
  /** The value as the model publishes it: what a criteria compares. */
  value: unknown;
  label: string;
};

/** Which stages: a path of values, in order. Without it, every value the model has. */
export type StagesAsked = {
  only?: readonly string[] | undefined;
  locale?: string | undefined;
};

/**
 * The stages a record goes through, in order: the choices of the field that says where it
 * stands, as the model publishes them.
 *
 *     stagesOf(importMeta, "state")
 *     stagesOf(importMeta, "state", { only: ["ordered", "invoiced", "shipped"] })
 *
 * Context: the order IS the way, and the backend already says it — an enum's values come as they
 * were written. `only` leaves out the exits («Cancelled»): the model does not say which value is
 * a stage and which a way out, so the screen does. A value the model does not have is dropped:
 * nobody can stand there.
 */
export function stagesOf(
  meta: Meta | null | undefined,
  field: string,
  { only, locale }: StagesAsked = {},
): RecordStage[] {
  const all = choicesOf(meta, field, locale).map(({ value, label }) => ({
    id: String(value),
    value,
    label,
  }));
  if (only === undefined) return all;
  return only.flatMap((id) => all.find((one) => one.id === id) ?? []);
}

/** A stage a record has not reached, and what the model asks for there. */
export type StageAhead = RecordStage & {
  needs: readonly StageNeed[];
  /** The fields still empty among `needs`. */
  missing: readonly string[];
};

/**
 * The stages a record still has ahead, the next one first, each with what the model requires
 * from there on (`needsToReach`) — a field is said once, at the first stage that asks for it.
 * None on the last stage, and none for a record off the path: a cancelled one goes nowhere.
 *
 *     const [next, ...later] = stagesAhead(importMeta, shipment, "state");
 *     next -> { id: "packed", label: "Packing list", missing: ["packing_list"],
 *               needs: [{ name: "packages", done: true }, { name: "packing_list", done: false }] }
 *
 * It says which stage FOLLOWS, never that the record may go there: that is the server's, when the
 * Command runs.
 */
export function stagesAhead(
  meta: Meta | null | undefined,
  record: AnyRecord,
  field: string,
  asked: StagesAsked = {},
): StageAhead[] {
  const stages = stagesOf(meta, field, asked);
  const at = stages.findIndex((one) => one.id === String(record[field]));
  const said = new Set<string>();
  return (at === -1 ? [] : stages.slice(at + 1)).map((stage) => {
    const needs = needsToReach(meta, record, { [field]: stage.value }).filter(
      (need) => !said.has(need.name),
    );
    for (const need of needs) said.add(need.name);
    return {
      ...stage,
      needs,
      missing: needs.filter((need) => !need.done).map((need) => need.name),
    };
  });
}
