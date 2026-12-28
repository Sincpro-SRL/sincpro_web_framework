"use client";

import { fieldPathOf } from "@sincpro/web-framework/core/fieldPlace";
import type { UploadAbout } from "@sincpro/web-framework/core/files";
import { type FieldView, viewOf } from "@sincpro/web-framework/core/present";
import { useFramework } from "@sincpro/web-framework/react/context";
import type { FieldControl } from "@sincpro/web-framework/web/entity/control";
import type { FieldReading } from "@sincpro/web-framework/web/record/recordField/reading";
import { Field, FormSection } from "@sincpro/web-ui";
import { type ReactNode, useId, useMemo } from "react";

/** What each piece of a field takes: the field as it is now, and whether a section around it
 *  already names it (`bare`). */
export type FieldPiece = FieldReading & { bare: boolean };

/** A field about to be drawn: its words, what its control receives, and the id its refusal is said
 *  under. */
export type DrawnField = { view: FieldView; control: FieldControl; refusalId: string };

/** What a field's control receives, its writes going where the field lives. */
export function useDrawnField(field: FieldPiece): DrawnField {
  // A value is written in the zone, the currency and the region of the provider: a field is drawn
  // again when another one is installed, though nothing of the record changed.
  useFramework();
  const { meta, locale, name, value, error, bare, isReadonly, owner, ownerId, set } = field;
  const view = viewOf(meta, name, locale);
  const refusalId = useId();
  const about = useMemo<UploadAbout>(
    () => ({ entity: owner, id: ownerId, field: name }),
    [owner, ownerId, name],
  );
  const control: FieldControl = {
    value,
    set: (next) => set(name, next),
    readonly: isReadonly,
    invalid: error !== undefined,
    label: view.label,
    about,
    // Bare, no `Field` names it: the control carries its label as its accessible name, and
    // what is wrong with it as its description.
    ...(bare
      ? { unlabelled: true, ...(error === undefined ? {} : { describedBy: refusalId }) }
      : {}),
  };
  return { view, control, refusalId };
}

/** What the server refused of a field, said under it where no `Field` says it. */
export function Refusal({ id, children }: { id?: string; children: string | undefined }) {
  return children === undefined ? null : (
    <p id={id} role="alert" className="text-meta text-bad">
      {children}
    </p>
  );
}

/**
 * A field's place in the form: its word, its hint and its refusal around the control. Bare — the
 * section around it already names it —, the control takes the whole width, and only a refusal is
 * said under it.
 *
 * Every place carries where the server points at the field (`fieldPathOf`): a refusal of it, or of
 * anything under it, takes the person there (`goToField`).
 */
export function FieldPlace({
  field,
  drawn: { view, refusalId },
  children,
}: {
  field: FieldPiece;
  drawn: DrawnField;
  children: ReactNode;
}) {
  const { name, error, bare, isReadonly, isRequired } = field;
  if (bare)
    return (
      <div data-field-name={fieldPathOf(name)} className="flex min-w-0 flex-col gap-1">
        {children}
        <Refusal id={refusalId}>{error}</Refusal>
      </div>
    );
  return (
    <Field
      name={fieldPathOf(name)}
      label={view.label}
      required={isRequired && !isReadonly}
      // Said only in web-ui's «settings» form style: a field that may stay empty, and is typed in.
      optional={!isRequired && !isReadonly}
      hint={view.help}
      error={error}
    >
      {children}
    </Field>
  );
}

/**
 * The place of a control that says its own name — a checkbox, a list of checks —: inside a `Field`
 * it would read twice. What was refused of it is said under it, as under any other.
 */
export function SelfNamedPlace({
  field: { name, error },
  refusalId,
  children,
}: {
  field: FieldPiece;
  refusalId: string;
  children: ReactNode;
}) {
  return (
    <div
      data-field-name={fieldPathOf(name)}
      className={error === undefined ? "contents" : "flex min-w-0 flex-col gap-1"}
    >
      {children}
      <Refusal id={refusalId}>{error}</Refusal>
    </div>
  );
}

/**
 * A field that is a BLOCK of the record — its lines, a list, several files —, named by a section
 * and never by a `Field`: web-ui's controls read the id and the label of the `Field` around them,
 * and every cell and the list's search bar took the same id and the relation's name.
 */
export function FieldBlock({
  field: { meta, locale, name, bare },
  children,
}: {
  field: Pick<FieldPiece, "meta" | "locale" | "name" | "bare">;
  children: ReactNode;
}) {
  const block = (
    <div data-field-name={fieldPathOf(name)} className="contents">
      {children}
    </div>
  );
  if (bare) return block;
  return <FormSection title={viewOf(meta, name, locale).label}>{block}</FormSection>;
}
