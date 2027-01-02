import { fieldAliasesOf, type FieldName } from "@sincpro/client-framework/fields";
import { formOf, summaryFieldsOf } from "@sincpro/client-framework/records";
import type { ReadyRecord } from "@sincpro/client-framework/screens";
import type { AnyRecord } from "@sincpro/criteria";
import type { StagesProps } from "@sincpro/web-framework/domains/collections/entrypoints";
import { isPageOf } from "@sincpro/web-framework/domains/screens/components/recordScreen/pages";
import {
  askedFields,
  stillAskedOf,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/stages";
import type { ScreenState } from "@sincpro/web-framework/domains/screens/components/recordScreen/state";

/**
 * Which fields of a record its screen draws, and where: in its form, as sections, as pages.
 *
 * 1. The ones the screen names, else the model's (`formOf`). Named fields are the whole form: the
 *    embedded values come as sections only with the model's.
 * 2. What the heading already says — the name, the state, the type — is not a field too, unless it
 *    can be typed in now: then it is its control, not a repetition.
 * Final: what the next stage asks for is drawn there (`NextStage`), never twice.
 */
export function formOnScreen<T extends object>(
  reading: ReadyRecord<T>,
  named: { fields: readonly string[] | undefined; pages: readonly string[] | undefined },
  asked: StagesProps | undefined,
): Pick<ScreenState, "fields" | "sections" | "pages"> {
  const { meta, record, definition, isNew, edit } = reading;
  const model = formOf(meta, definition.summary);
  const heading = summaryFieldsOf(meta, record, definition.summary);
  const said = new Set([meta?.display, heading.state, heading.type]);
  const isSaid = (name: string) =>
    !isNew && said.has(name) && edit.state(name as FieldName<T>).readonly;
  const byItsWay =
    asked === undefined
      ? undefined
      : askedFields(stillAskedOf(reading as ReadyRecord<AnyRecord>, asked));
  const isAsked = (name: string) =>
    fieldAliasesOf(meta, name).some((one) => byItsWay?.has(one) === true);
  return {
    fields: (named.fields ?? model.fields.filter((name) => !isSaid(name))).filter(
      (name) => !isAsked(name),
    ),
    sections:
      named.fields === undefined ? model.sections.filter((name) => !isAsked(name)) : [],
    pages: (named.pages ?? model.pages).filter(
      (name) => !isAsked(name) && isPageOf(reading, name),
    ),
  };
}
