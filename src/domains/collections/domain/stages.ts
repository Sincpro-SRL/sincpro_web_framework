import type { SummaryFields } from "@sincpro/client-framework/contracts";
import type { ChoiceOf, FieldName, FieldValue } from "@sincpro/client-framework/fields";
import { type StagesAsked, summaryFieldsOf } from "@sincpro/client-framework/records";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import type { RecordLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import {
  type RecordStateOf,
  tonesOf,
} from "@sincpro/web-framework/domains/fields/entrypoints/internal";
import type { Tone } from "@sincpro/web-ui";

/** The way a field goes, by the values it holds. */
type WayOver<Field, Value> = {
  /** The field that says where a record stands. Without it, its state
   *  (`summary.state`, or the structure's `state` / `status`). */
  field: Field;
  /** The values that are ways out. Without it, the ones their look declares
   *  (`RecordLook.exits`). */
  exits?: readonly ChoiceOf<Value>[] | undefined;
  /** Exactly these stages, in this order, whatever their look declares: this place looks at a
   *  stretch of the way. */
  only?: readonly ChoiceOf<Value>[] | undefined;
};

/** Which way is drawn, when it is not the one their look declares. */
export type StagesProps<T extends object = AnyRecord> =
  | { [Name in FieldName<T>]: WayOver<Name, FieldValue<T, Name>> }[FieldName<T>]
  | Partial<WayOver<undefined, RecordStateOf<T>>>;

/** The way as it is drawn: its field, its stages and the colour of each. */
export type Way = {
  field: string;
  /** Which of the field's values are stages: what `stagesOf` takes. */
  path: Pick<StagesAsked, "exits" | "only">;
  toneOf: (id: string) => Tone | undefined;
};

/** What goes along a way: what it is called, which field is its state, how it looks. */
type Going<T> = {
  readonly key: string;
  readonly name?: string | undefined;
  readonly summary: SummaryFields;
  readonly look: RecordLook<T>;
};

/**
 * The way the records of a structure go, for every place that draws it — a list's figures, a
 * record's bar, what its next stage asks —: said once with how they look, or by the part.
 *
 * Throws when the structure has no such field: a way over a field that does not exist is a mistake
 * of whoever wrote the screen, and drawing nothing would hide it. `undefined` while there is no
 * structure yet.
 */
export function wayOf<T>(
  part: string,
  { key, name = key, summary, look }: Going<T>,
  meta: Meta | null | undefined,
  asked: StagesProps,
): Way | undefined {
  if (!meta) return undefined;
  const state = summaryFieldsOf(meta, {}, summary).state;
  const field = asked.field ?? state;
  if (field === undefined || !(field in meta.fields))
    throw new Error(
      `${part}: ${name} has no ${field === undefined ? "state" : `field «${field}»`}. ` +
        "Name the field that says where a record stands, or declare it: `summary: { state }`.",
    );
  const tones = tonesOf(look.tones, field);
  // A stretch asked for by name is said whole: what their look leaves out does not cut it.
  const declared = field === state && asked.only === undefined ? look.exits : undefined;
  return {
    field,
    path: { exits: asked.exits ?? declared, only: asked.only },
    toneOf: (id) => tones?.[id],
  };
}
