"use client";

import { changeAt, keyTextOf, valueAt } from "@sincpro/client-framework/fields";
import { type StageAhead, stagesAhead, stagesOf } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import type { StagesProps } from "@sincpro/web-framework/domains/collections/entrypoints";
import { wayOf } from "@sincpro/web-framework/domains/collections/entrypoints/internal";
import { stagesCopy } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { lookOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import { RecordField } from "@sincpro/web-framework/domains/records/entrypoints";
import { Disclosure } from "@sincpro/web-framework/domains/screens/components/recordScreen/layout";
import {
  recordPart,
  type RecordScreenState,
  useScreenState,
} from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Block, FormSection, Record } from "@sincpro/web-ui";

/** What the way still asks of the record: at its next stage, and further on. */
export type StillAsked = {
  next: StageAhead | undefined;
  /** The stages after the next one that ask for something nobody gave yet. */
  later: readonly StageAhead[];
};

/**
 * What is ahead of the STORED record: what is typed fills it, never moves it — nor takes a field
 * out of «Further on» under the hand that types it.
 */
export function stillAskedOf(
  reading: RecordScreenState["reading"],
  asked: StagesProps,
): StillAsked {
  const { meta, locale, definition, record, edit } = reading;
  // A record that does not exist yet goes nowhere: its form asks for what it needs to exist.
  const way = reading.isNew
    ? undefined
    : wayOf("RecordScreen", { ...definition, look: lookOf(definition) }, meta, asked);
  if (way === undefined) return { next: undefined, later: [] };
  const options = { ...way.path, locale };
  const stage = valueAt(meta, record, way.field);
  const typed = { ...edit.values, ...changeAt(meta, edit.values, way.field, stage) };
  const [next] = stagesAhead(meta, typed, way.field, options);
  const later = stagesAhead(meta, record, way.field, options)
    .slice(1)
    .map((one) => ({
      ...one,
      missing: one.missing.filter((name) => !next?.needs.some((need) => need.name === name)),
    }))
    .filter((one) => one.missing.length > 0);
  return { next: next !== undefined && next.needs.length > 0 ? next : undefined, later };
}

/** The fields the way asks for, which the form does not repeat. */
export function askedFields({ next, later }: StillAsked): ReadonlySet<string> {
  return new Set([
    ...(next?.needs.map((one) => one.name) ?? []),
    ...later.flatMap((one) => one.missing),
  ]);
}

/**
 * Where the record stands on its way, in the rail: the stages of the model, the current one lit.
 *
 *     <RecordScreen entity={shipments} {...props}>
 *       <RecordScreen.Stages />
 *     </RecordScreen>
 *
 * Written alone it adds to the default screen, and with it `NextStage` opens the paper: the bar
 * says where it is and the block what it takes to go on. A record off the path — cancelled —
 * draws no bar: its tag says it, and a way it left would say it is still on it.
 *
 * In a screen written by parts it goes at the top too, as `Actions` does: the root takes the bar to
 * the rail. The paper asks for the next stage when it draws its default content; one written by
 * hand says where, with `NextStage`.
 *
 * Context: every application declared the list of stages again beside the model to draw web-ui's
 * bar (forge's `ISSUE_STAGES`). Which values are ways out is said once with how they look
 * (`RecordLook.exits`); the stages, their names and their order are the structure's.
 */
export const Stages = recordPart<StagesProps>("Stages", (asked, { reading }) => {
  const { meta, locale, definition, record } = reading;
  const going = { ...definition, look: lookOf(definition) };
  const way = wayOf("RecordScreen.Stages", going, meta, asked);
  if (way === undefined) return null;
  const stages = stagesOf(meta, way.field, { ...way.path, locale });
  const current = keyTextOf(valueAt(meta, record, way.field));
  if (!stages.some((one) => one.id === current)) return null;
  return (
    <Record.Status
      stages={stages.map(({ id, label }) => ({ id, label }))}
      current={current}
      failed={way.toneOf(current) === "bad"}
    />
  );
});

/**
 * What the record's next stage asks for, with the control of each and how much of it is there:
 * the invoice's number is typed right there, its PDF uploaded right there. What the stages after
 * it will ask for waits folded under it («Further on»), so a person sees the step they are on and
 * may still get ahead.
 *
 * What it draws the default form does not repeat. It does not move the record: that is the
 * application's Command, an `<Action>` of the screen. Nothing when nothing is asked, on the last
 * stage and off the path.
 */
export function NextStage<T extends object = AnyRecord>(asked: StagesProps<T>) {
  const state = useScreenState("NextStage");
  const { reading } = state;
  const { next, later } = stillAskedOf(reading, asked);
  const copy = stagesCopy();
  const done = next === undefined ? 0 : next.needs.length - next.missing.length;
  return (
    <>
      {next === undefined ? null : (
        <Block
          title={copy.next(next.label)}
          status={
            next.missing.length === 0
              ? { label: copy.complete, tone: "good" }
              : { label: copy.progress(done, next.needs.length), tone: "warn" }
          }
        >
          <FormSection columns={state.columns}>
            {next.needs.map(({ name }) => (
              <RecordField key={name} record={reading} name={name} />
            ))}
          </FormSection>
        </Block>
      )}
      {later.length === 0 ? null : (
        <Disclosure
          id="stages"
          title={copy.later}
          names={later.flatMap((one) => one.missing)}
          detail={later.map((one) => one.label).join(" · ")}
        />
      )}
    </>
  );
}
