"use client";

import type { Entity } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { textOf } from "@sincpro/web-framework/core/present";
import { useFrameworkIfAny } from "@sincpro/web-framework/react/context";
import { presentationOf } from "@sincpro/web-framework/web/list/presentation";
import { Tag, type Tone } from "@sincpro/web-ui";

/** A choice's value as a tag: its word and its tone. */
export type ChoiceTagLook = { label: string; tone: Tone };

/**
 * A value of a choice as a tag: its word, the model's (`textOf`), in the tone the entity declared
 * for it (`presented(entity, { tones })`), `neutral` when none was.
 *
 *     choiceTagOf(pagos, meta, "estado", "PAGADO", "es")   -> { label: "Pagado", tone: "good" }
 *
 * Context: a member's own page showed a payment's state outside any list. The tone was declared
 * once and the word was the model's, but nothing public drew the pair, so the application wrote
 * `presentationOf(entity).tones` plus `textOf` by hand (#42).
 */
export function choiceTagOf<T extends AnyRecord>(
  entity: Entity<T>,
  meta: Meta | null | undefined,
  field: keyof T & string,
  value: unknown,
  locale?: string,
): ChoiceTagLook {
  const tones = presentationOf(entity).tones?.[field];
  return {
    label: textOf(meta, field, value, locale) ?? String(value ?? ""),
    tone: tones?.[String(value)] ?? "neutral",
  };
}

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
}: {
  entity: Entity<T>;
  field: keyof T & string;
  value: unknown;
  meta?: Meta | null;
}) {
  const framework = useFrameworkIfAny();
  const model =
    meta ?? (framework === null ? undefined : knownModelOf(framework.metas, entity)) ?? null;
  const look = choiceTagOf(entity, model, field, value, framework?.locale);
  return <Tag tone={look.tone}>{look.label}</Tag>;
}
