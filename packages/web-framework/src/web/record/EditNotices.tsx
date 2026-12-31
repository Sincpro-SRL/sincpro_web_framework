"use client";

import type { AnyRecord } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { fieldErrorsOf } from "@sincpro/web-framework/core/explain";
import { placeLabelOf } from "@sincpro/web-framework/core/present";
import { pathOfAdvice } from "@sincpro/web-framework/core/refusals";
import { isPlaceOf } from "@sincpro/web-framework/core/relation";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import { Refused } from "@sincpro/web-framework/web/Refused";
import { Button, Callout, FormProblems } from "@sincpro/web-ui";

/** What an `<EditNotices>` takes: the record being edited. */
export type EditNoticesProps<T extends AnyRecord> = { reading: RecordReading<T> };

/**
 * What happened to an edit where no record's frame says it — a cell's window, a wizard's step, a
 * record drawn as a block —, over its fields: a kept draft came back, or someone saved first.
 * `RecordScreen.Notices` says the same in the frame of a record's screen.
 */
export function EditNotices<T extends AnyRecord>({ reading }: EditNoticesProps<T>) {
  const { conflict, restored, discard } = reading.edit;
  const copy = frameworkCopy().record;
  return (
    <>
      {restored ? (
        <Callout tone="info" title={copy.restored}>
          <Button size="sm" role="secondary" onClick={discard}>
            {copy.discardAggregate}
          </Button>
        </Callout>
      ) : null}
      {conflict ? (
        <Callout tone="bad" title={copy.conflict}>
          <Button size="sm" role="secondary" onClick={reading.reload}>
            {copy.reload}
          </Button>
        </Callout>
      ) : null}
    </>
  );
}

/** What an `<UnsaidNotices>` takes: the record being edited, and what is already said of it. */
export type UnsaidNoticesProps<T extends AnyRecord> = {
  /** The record being edited. */
  reading: RecordReading<T>;
  /** The fields on screen, which already say what was refused of them. */
  drawn: readonly string[];
};

/**
 * What the server refused or warned about that none of the fields `drawn` says by itself: the
 * record as a whole — the server is down, a rule of the domain —, or a field nobody draws here,
 * by its word.
 *
 * Context: a wizard said what was refused of its fields and nothing else. With the cash box closed,
 * «Register» came back to life and nothing on the screen said that it had not registered.
 */
export function UnsaidNotices<T extends AnyRecord>({
  reading,
  drawn,
}: UnsaidNoticesProps<T>) {
  const { edit, meta, locale } = reading;
  const isSaid = (place: string) => drawn.some((name) => isPlaceOf(meta, name, place));
  const refused = Object.entries(edit.errors).filter(([place]) => !isSaid(place));
  const warned = edit.advice.filter((one) => !isSaid(pathOfAdvice(one)));
  // One that named fields is said by them, and is over once they are written again.
  const isAboutFields = Object.keys(fieldErrorsOf(edit.failure)).length > 0;
  return (
    <>
      {edit.failure == null || isAboutFields ? null : <Refused error={edit.failure} />}
      {refused.length === 0 ? null : (
        <FormProblems
          items={refused.map(([place, message]) => ({
            id: place,
            label: placeLabelOf(meta, place, edit.values, locale),
            message,
          }))}
        />
      )}
      {warned.map((one) => (
        <Callout key={one.message} tone={one.blocks_save === true ? "warn" : "info"}>
          {one.message}
        </Callout>
      ))}
    </>
  );
}
