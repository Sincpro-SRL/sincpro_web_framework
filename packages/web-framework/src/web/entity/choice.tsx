"use client";

import type { Entity } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { keyTextOf } from "@sincpro/web-framework/core/identity";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { textOf } from "@sincpro/web-framework/core/present";
import { useGlobalContextIfAny } from "@sincpro/web-framework/react/globalContext";
import { presentationOf } from "@sincpro/web-framework/web/entity/presentation";
import { Tag, type Tone } from "@sincpro/web-ui";

/** A choice's value as a tag: its word and its tone. */
export type ChoiceTagLook = { label: string; tone: Tone };

/**
 * A value of a choice as a tag: its word, the model's (`textOf`), in the tone the entity declared
 * for it (`presented(entity, { tones })`), `neutral` when none was. The model is the entity's own
 * (a generated entity carries it), or the one given:
 *
 *     choiceTagOf(pagos, "estado", "PAGADO", "es")         -> { label: "Pagado", tone: "good" }
 *     choiceTagOf(pagos, meta, "estado", "PAGADO", "es")   — a model of the caller's
 *
 * Context: a member's own page showed a payment's state outside any list. The tone was declared
 * once and the word was the model's, but nothing public drew the pair, so the application wrote
 * `presentationOf(entity).tones` plus `textOf` by hand (#42). A row of data drawn by the
 * application took it as `choiceTagOf(pagos, pagos.meta, …)`: the entity named twice (#140).
 */
export function choiceTagOf<T extends AnyRecord>(
  entity: Entity<T>,
  field: keyof T & string,
  value: unknown,
  locale?: string,
): ChoiceTagLook;
export function choiceTagOf<T extends AnyRecord>(
  entity: Entity<T>,
  meta: Meta | null | undefined,
  field: keyof T & string,
  value: unknown,
  locale?: string,
): ChoiceTagLook;
export function choiceTagOf<T extends AnyRecord>(
  entity: Entity<T>,
  ...given:
    | [field: keyof T & string, value: unknown, locale?: string]
    | [
        meta: Meta | null | undefined,
        field: keyof T & string,
        value: unknown,
        locale?: string,
      ]
): ChoiceTagLook {
  const [meta, field, value, locale] =
    typeof given[0] === "string"
      ? [entity.meta, ...(given as [keyof T & string, unknown, string?])]
      : (given as [Meta | null | undefined, keyof T & string, unknown, string?]);
  const tones = presentationOf(entity).tones?.[field];
  return {
    label: textOf(meta, field, value, locale) ?? "",
    tone: tones?.[keyTextOf(value)] ?? "neutral",
  };
}

/** What a `<ChoiceTag>` takes: whose field it is, and the value it draws. */
export type ChoiceTagProps<T extends AnyRecord> = {
  /** Whose field it is: what its model calls the value, and the colour it was given. */
  entity: Entity<T>;
  /** The choice, by its name. */
  field: keyof T & string;
  /** What the record holds in it: the value, never its word. */
  value: unknown;
  /** The model the record came with. Without it, the one known of the entity. */
  meta?: Meta | null;
};

/**
 * A value of a choice, drawn as the framework draws it in a list — anywhere: a panel, a page of
 * the application's own. Its model is the one given, else the one the provider already read for
 * the entity; without either, the value itself is the word.
 *
 *     <ChoiceTag entity={pagos} field="estado" value={pago.estado} />
 */
export function ChoiceTag<T extends AnyRecord>({
  entity,
  field,
  value,
  meta,
}: ChoiceTagProps<T>) {
  const framework = useGlobalContextIfAny();
  const model =
    meta ?? (framework === null ? undefined : knownModelOf(framework.metas, entity)) ?? null;
  const look = choiceTagOf(entity, model, field, value, framework?.locale);
  return <Tag tone={look.tone}>{look.label}</Tag>;
}
