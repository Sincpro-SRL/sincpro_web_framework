"use client";

import {
  dayOf,
  type Entity,
  instantOf,
  Money,
  timeZoneNow,
  wallTimeOf,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import type { UploadAbout } from "@sincpro/web-framework/core/files";
import { currencyNow } from "@sincpro/web-framework/core/present";
import { EntityPicker } from "@sincpro/web-framework/web/record/EntityPicker";
import {
  Checkbox,
  CheckList,
  DatePicker,
  DateTimePicker,
  NumberInput,
  SegmentedControl,
  Select,
  TagsField,
  TextArea,
  TextInput,
} from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** What a control of a field receives: its value, how to change it, and its state now. */
export type FieldControl = {
  value: unknown;
  set: (value: unknown) => void;
  readonly: boolean;
  invalid: boolean;
  label: string;
  /** No `Field` names it — a cell of a table: the control carries its label itself. Inside a
   *  `Field` it must not, or React Aria reads both and names it «Precio Precio». */
  standalone?: boolean;
  /** No `Field` names it, yet it keeps its full look — a `RecordField bare`, inside a section
   *  that already says what it is: it carries `label` as its accessible name, a textarea still
   *  a textarea (`standalone` would make it a cell's one-line input). */
  unlabelled?: boolean;
  /** With `unlabelled`, the id of what is said under it — its refusal —, so the control reads it
   *  as its description (what `Field` wires when it wraps one). */
  describedBy?: string;
  /** Whose field it is — the entity, the record's id, the field —, for what is sent apart from
   *  the record: a file, a picture inside a rich text. `RecordField` says it. */
  about?: UploadAbout;
};

/** A choice answered with one press — a segmented control — instead of a select: up to three
 *  options that fit side by side. */
const FEW_CHOICES = 3;
const SHORT_LABEL = 24;

/**
 * The control a field's TYPE asks for — a choice, several of a choice (checks), a number, a
 * date, a date and time, a yes/no, a list of words, a text — or the one its `widget` names when the model names one of the
 * framework's own: `textarea`, several lines of prose.
 * Shared by a record's field (`RecordField`) and a line's cell and dialog (`RecordLinesEditor`):
 * one rule for what a value is edited with.
 *
 * Context: sincpro_framework publishes each field's widget — its type's, or the one
 * `presentation(widgets=…)` names — and a screen that ignored it drew a one-line input for a
 * note, so every application passed `as` for each long text. Only the framework's own names are
 * read here: a name an application registers is drawn with `as`, never looked up in a registry
 * of strings.
 *
 * `segmented`: the form asks for a short choice to be a segmented control — web-ui's «settings»
 * form style, for a REQUIRED choice (a segmented control cannot be emptied). It still is a select
 * in a cell, and with more than three options or a label that would not fit beside the others.
 */
export function controlFor(
  control: FieldControl,
  type: string,
  exact: boolean,
  choices: { value: unknown; label: string }[],
  widget?: string,
  segmented = false,
): ReactNode {
  const { value, set } = control;
  const named =
    control.standalone === true || control.unlabelled === true
      ? {
          "aria-label": control.label,
          // No `Field` around it says it is wrong and why: the control says it itself.
          ...(control.unlabelled === true ? { invalid: control.invalid } : {}),
          ...(control.unlabelled === true && control.describedBy !== undefined
            ? { describedBy: control.describedBy }
            : {}),
        }
      : {};
  // Several of the values at once — a list whose values are a choice: each one a check, the
  // list's label above them.
  if (choices.length > 0 && type.endsWith("[]"))
    return (
      <CheckList
        label={control.label}
        items={choices.map((one) => ({ value: String(one.value), label: one.label }))}
        value={Array.isArray(value) ? value.map(String) : []}
        onChange={set}
      />
    );
  if (
    segmented &&
    control.standalone !== true &&
    choices.length > 0 &&
    choices.length <= FEW_CHOICES &&
    choices.every((one) => one.label.length <= SHORT_LABEL)
  )
    return (
      <SegmentedControl
        value={value === null || value === undefined ? "" : String(value)}
        options={choices.map((one) => ({ value: String(one.value), label: one.label }))}
        onChange={set}
      />
    );
  if (choices.length > 0)
    return (
      <Select
        value={value === null || value === undefined ? "" : String(value)}
        options={choices.map((one) => ({ value: String(one.value), label: one.label }))}
        onChange={set}
        {...named}
      />
    );
  if (widget === "money") return moneyInput(control, exact, named);
  switch (type) {
    case "boolean":
      return <Checkbox checked={value === true} onChange={set} label={control.label} />;
    case "integer":
    case "number":
      return (
        <NumberInput
          value={value === null || value === undefined || value === "" ? "" : Number(value)}
          // A decimal travels as text so no digit is lost; the server reads it that way back.
          onChange={(next) => set(next === "" ? null : exact ? String(next) : next)}
          {...named}
        />
      );
    case "datetime": {
      // An instant from the server, typed on the wall clock of the installed zone.
      const zone = timeZoneNow();
      return (
        <DateTimePicker
          value={typeof value === "string" && value !== "" ? wallTimeOf(value, zone) : null}
          onChange={(wall) => set(wall === null ? null : instantOf(wall, zone))}
          {...named}
        />
      );
    }
    case "date": {
      // «Today» is the business's day, on the installed zone — never the browser's.
      const today = dayOf(new Date().toISOString(), timeZoneNow());
      return (
        <DatePicker
          {...(today === null ? {} : { today })}
          value={typeof value === "string" && value !== "" ? value : null}
          onChange={set}
          {...named}
        />
      );
    }
    case "text[]": {
      // A list of words is chips: each word is its own key, and typing a new one adds it.
      const words = Array.isArray(value) ? value.map(String) : [];
      return (
        <TagsField
          value={words}
          options={words.map((word) => ({ value: word, label: word }))}
          onChange={set}
          onCreate={(word) => word}
          {...named}
        />
      );
    }
    default:
      // Not in a cell: a row of a table is one line high, and the dialog has the room.
      if (widget === "textarea" && control.standalone !== true)
        return (
          <TextArea
            value={value === null || value === undefined ? "" : String(value)}
            onChange={set}
          />
        );
      return (
        <TextInput
          value={value === null || value === undefined ? "" : String(value)}
          onChange={set}
          {...named}
        />
      );
  }
}

/**
 * A many2one's control: the picker of the entity it points at — the server's literal search,
 * the first ten, «Buscar más…» — opening the chosen one where the view says.
 *
 * Context: shared by a record's field and a line. Where it opens is `EntityPicker`'s — the
 * workspace's when there is one. Inside a line the lines editor gives an opening without the
 * workspace's chooser (`RecordLinesEditor`), so «Buscar más…» is the picker's own there;
 * `ownChooser` asks for it anywhere else.
 */
export function RelationPicker({
  target,
  value,
  onChange,
  label,
  ownChooser = false,
  standalone = false,
  onClear,
}: {
  target: Entity;
  value: string;
  onChange: (id: string, chosen?: AnyRecord) => void;
  label: string;
  ownChooser?: boolean;
  /** The choice can be removed — a field that is not required. */
  onClear?: () => void;
  /** No `Field` names it (a cell): it carries `label` itself — as `FieldControl.standalone`. */
  standalone?: boolean;
}) {
  // Opening the chosen record and «Buscar más…» are the workspace's when there is one: the
  // picker reads it (`RecordOpening`); a line keeps its own chooser.
  return (
    <EntityPicker
      entity={target}
      value={value}
      onChange={onChange}
      // «Buscar más…» is an option of the picker already: no second button beside it.
      browse={false}
      ownChooser={ownChooser}
      {...(onClear === undefined ? {} : { onClear })}
      {...(standalone ? { "aria-label": label } : {})}
    />
  );
}

/** Whether `Intl` writes `code` as a currency — an ISO 4217 code —, asked once per code. */
const knownCurrencies = new Map<string, boolean>();
function isCurrency(code: string): boolean {
  let known = knownCurrencies.get(code);
  if (known === undefined) {
    try {
      new Intl.NumberFormat(undefined, { style: "currency", currency: code });
      known = true;
    } catch {
      known = false;
    }
    knownCurrencies.set(code, known);
  }
  return known;
}

/**
 * An amount typed as money — «Bs 1.150,50» while it is typed, grouped and in its currency's
 * decimals: a money (`{ amount, currency }`) keeps its own currency, a bare amount the model draws
 * as money is in the business's (`FrameworkProvider currency`). What is typed goes back in the
 * shape it came: a money whole, its amount as text; a bare exact amount as text — no digit passes
 * through a float on its way to the server.
 *
 * Context: a money field was edited with a plain number input — no currency, no grouping —,
 * while the same value read beside it as «Bs 1.150,50». web-ui's `NumberInput` types a currency
 * through `format`; a code `Intl` does not know (a loyalty point) is its unit instead.
 */
function moneyInput(
  control: FieldControl,
  exact: boolean,
  named: { "aria-label"?: string },
): ReactNode {
  const { value, set } = control;
  const held = Money.isMoney(value) ? value : null;
  const code = held?.currency ?? currencyNow();
  const amount = held === null ? value : held.amount;
  const typed =
    amount === null || amount === undefined || amount === "" ? "" : Number(amount);
  const decimals = code === undefined ? 2 : Money.decimalsOf(code);
  const known = code !== undefined && isCurrency(code);
  const format: Intl.NumberFormatOptions = {
    ...(known ? { style: "currency", currency: code } : {}),
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  };
  return (
    <NumberInput
      value={Number.isNaN(typed) ? "" : typed}
      format={format}
      {...(code !== undefined && !known ? { unit: code } : {})}
      onChange={(next) => {
        if (next === "") return set(null);
        if (held !== null) return set({ amount: String(next), currency: held.currency });
        set(exact ? String(next) : next);
      }}
      {...named}
    />
  );
}
