"use client";

import { textOf } from "@sincpro/client-framework";
import { keyTextOf, knownModelOf } from "@sincpro/client-framework/fields";
import { useGlobalContextIfAny } from "@sincpro/client-framework/screens";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import {
  lookOf,
  type RecordLook,
  tonesOf,
} from "@sincpro/web-framework/domains/fields/domain/look";
import { Tag, type Tone } from "@sincpro/web-ui";

/** A choice's value as a tag: its word and its tone. */
export type ChoiceTagLook = { label: string; tone: Tone };

/** What a choice is one of: a collection, a record or an entity — or only a structure and a look. */
type Described<T> = {
  readonly _record?: T;
  readonly meta?: Meta | null | undefined;
  readonly look?: RecordLook<T> | undefined;
};

/**
 * A value of a choice as a tag: its word, the structure's (`textOf`), in the tone its look gives it
 * (`RecordLook.tones`), `neutral` when none does:
 *
 *     choiceTagOf(dueEntity, "state", "PAID", "en")                 -> { label: "Paid", tone: "good" }
 *     choiceTagOf({ meta: dueMeta, look: dueLook }, "state", "PAID") — with no entity
 */
export function choiceTagOf<T extends object = AnyRecord>(
  of: Described<T>,
  field: keyof T & string,
  value: unknown,
  locale?: string,
): ChoiceTagLook {
  const tones = tonesOf(lookOf<T>(of).tones, field);
  return {
    label: textOf(of.meta, field, value, locale) ?? "",
    tone: tones?.[keyTextOf(value)] ?? "neutral",
  };
}

/** What a `<ChoiceTag>` takes: whose field it is, and the value it draws. */
export type ChoiceTagProps<T extends object> = {
  /** Whose field it is — a collection, a record, an entity —: what the value is called, and the
   *  colour it was given. */
  of: Described<T> & { readonly key: string; readonly meta?: Meta | undefined };
  /** The choice, by its name. */
  field: keyof T & string;
  /** What the record holds in it: the value, never its word. */
  value: unknown;
  /** The structure it came with. Without it, the one known of it. */
  meta?: Meta | null;
};

/**
 * A value of a choice, drawn as a list draws it — anywhere: a panel, a page of the application's
 * own. Its structure is the one given, else the one already known of it; without either, the value
 * itself is the word.
 *
 *     <ChoiceTag of={dueEntity} field="state" value={due.state} />
 */
export function ChoiceTag<T extends object>({ of, field, value, meta }: ChoiceTagProps<T>) {
  const framework = useGlobalContextIfAny();
  const known = framework === null ? of.meta : knownModelOf(framework.metas, of);
  const described: Described<T> = { ...of, meta: meta ?? known };
  const { tone, label } = choiceTagOf<T>(described, field, value, framework?.locale);
  return <Tag tone={tone}>{label}</Tag>;
}
