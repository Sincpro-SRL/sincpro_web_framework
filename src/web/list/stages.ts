import type { Entity } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import type { StagesAsked } from "@sincpro/web-framework/core/stages";
import { summaryFieldsOf } from "@sincpro/web-framework/core/summary";
import { presentationOf } from "@sincpro/web-framework/web/list/presentation";
import type { Tone } from "@sincpro/web-ui";

/** Which way is drawn, when it is not the one the entity declares. */
export type StagesProps = {
  /** The field that says where a record stands. Without it, the entity's state
   *  (`summary.state`, or the model's `state` / `status`). */
  field?: string | undefined;
  /** The values that are ways out. Without it, the ones the entity declares
   *  (`presented(entity, { exits })`). */
  exits?: readonly string[] | undefined;
  /** Exactly these stages, in this order, whatever the entity declares: this place looks at a
   *  stretch of the way. */
  only?: readonly string[] | undefined;
};

/** The way as it is drawn: its field, its stages and the colour of each. */
export type Way = {
  field: string;
  /** Which of the field's values are stages: what `stagesOf` takes. */
  path: Pick<StagesAsked, "exits" | "only">;
  toneOf: (id: string) => Tone | undefined;
};

/**
 * The way the records of an entity go, for every place that draws it — a list's figures, a
 * record's bar, what its next stage asks —: said once with the entity, or by the part.
 *
 * Throws when the model has no such field: a way over a field that does not exist is a mistake
 * of whoever wrote the screen, and drawing nothing would hide it. `undefined` while there is no
 * model yet.
 */
export function wayOf<T extends AnyRecord>(
  part: string,
  entity: Entity<T>,
  meta: Meta | null | undefined,
  asked: StagesProps,
): Way | undefined {
  if (!meta) return undefined;
  const state = summaryFieldsOf(meta, {}, entity.summary).state;
  const field = asked.field ?? state;
  if (field === undefined || !(field in meta.fields))
    throw new Error(
      `${part}: ${entity.key} has no ${field === undefined ? "state" : `field «${field}»`}. ` +
        "Name the field that says where a record stands, or declare it: entity(…, { summary: { state } }).",
    );
  const look = presentationOf(entity);
  const tones: Readonly<Record<string, Tone>> | undefined =
    look.tones?.[field as keyof T & string];
  // A stretch asked for by name is said whole: what the entity leaves out does not cut it.
  const declared = field === state && asked.only === undefined ? look.exits : undefined;
  return {
    field,
    path: { exits: asked.exits ?? declared, only: asked.only },
    toneOf: (id) => tones?.[id],
  };
}
