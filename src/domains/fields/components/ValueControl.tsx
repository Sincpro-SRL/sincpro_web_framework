"use client";

import { dayOf, instantOf, timeZoneNow, wallTimeOf } from "@sincpro/client-framework";
import type { ValueChoice } from "@sincpro/client-framework/records";
import { keyTextOf } from "@sincpro/client-framework/records";
import { MoneyControl } from "@sincpro/web-framework/domains/fields/components/MoneyControl";
import {
  type FieldControl,
  ownWordsOf,
} from "@sincpro/web-framework/domains/fields/domain/fieldControl";
import {
  valueKindOf,
  type ValueSaid,
} from "@sincpro/web-framework/domains/fields/domain/valueKind";
import { useFieldControls } from "@sincpro/web-framework/domains/fields/infrastructure/fieldControls";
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

type Controlled = { control: FieldControl };
type Chosen = Controlled & { choices: readonly ValueChoice[] };

/** Up to three options that fit side by side are answered with one press. */
const FEW_CHOICES = 3;
const SHORT_LABEL = 24;

const NO_CHOICES: readonly ValueChoice[] = [];

const textsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.map(keyTextOf) : [];

const optionsOf = (choices: readonly ValueChoice[]) =>
  choices.map((one) => ({ value: keyTextOf(one.value), label: one.label }));

/** Several of the values at once: each one a check, the list's label above them. */
function ChecksControl({ control, choices }: Chosen) {
  return (
    <CheckList
      label={control.label}
      items={optionsOf(choices)}
      value={textsOf(control.value)}
      onChange={control.set}
    />
  );
}

function SegmentsControl({ control, choices }: Chosen) {
  const { "aria-label": name, describedBy } = ownWordsOf(control);
  return (
    <SegmentedControl
      value={keyTextOf(control.value)}
      options={optionsOf(choices)}
      onChange={control.set}
      aria-label={name}
      describedBy={describedBy}
    />
  );
}

function ChoiceControl({ control, choices }: Chosen) {
  return (
    <Select
      value={keyTextOf(control.value)}
      options={optionsOf(choices)}
      onChange={control.set}
      {...ownWordsOf(control)}
    />
  );
}

function BooleanControl({ control }: Controlled) {
  return (
    <Checkbox checked={control.value === true} onChange={control.set} label={control.label} />
  );
}

/** A decimal travels as text (`isExact`) so no digit is lost; the server reads it that way back. */
function NumberControl({ control, isExact }: Controlled & { isExact: boolean }) {
  const { value, set } = control;
  return (
    <NumberInput
      value={value === null || value === undefined || value === "" ? null : Number(value)}
      onChange={(next) => set(next !== null && isExact ? String(next) : next)}
      {...ownWordsOf(control)}
    />
  );
}

/** An instant from the server, typed on the wall clock of the installed zone. */
function InstantControl({ control }: Controlled) {
  const { value, set } = control;
  const zone = timeZoneNow();
  return (
    <DateTimePicker
      value={typeof value === "string" && value !== "" ? wallTimeOf(value, zone) : null}
      onChange={(wall) => set(wall === null ? null : instantOf(wall, zone))}
      {...ownWordsOf(control)}
    />
  );
}

/** A day has no zone; «today» is the business's, on the installed one — never the browser's. */
function DayControl({ control }: Controlled) {
  const { value, set } = control;
  const today = dayOf(new Date().toISOString(), timeZoneNow());
  return (
    <DatePicker
      today={today ?? undefined}
      value={typeof value === "string" && value !== "" ? value : null}
      onChange={set}
      {...ownWordsOf(control)}
    />
  );
}

/** A list of words is chips: each word is its own key, and typing a new one adds it. */
function WordsControl({ control }: Controlled) {
  const words = textsOf(control.value);
  return (
    <TagsField
      value={words}
      options={words.map((word) => ({ value: word, label: word }))}
      onChange={control.set}
      onCreate={(word) => word}
      {...ownWordsOf(control)}
    />
  );
}

/** Several lines of prose. */
function ProseControl({ control }: Controlled) {
  return (
    <TextArea
      value={keyTextOf(control.value)}
      onChange={control.set}
      {...ownWordsOf(control)}
    />
  );
}

function TextControl({ control }: Controlled) {
  return (
    <TextInput
      value={keyTextOf(control.value)}
      onChange={control.set}
      {...ownWordsOf(control)}
    />
  );
}

const fitsSegments = (choices: readonly ValueChoice[]): boolean =>
  choices.length <= FEW_CHOICES && choices.every((one) => one.label.length <= SHORT_LABEL);

/**
 * The control a value's TYPE asks for — a choice, several of a choice (checks), a number, a date,
 * a date and time, a yes/no, a list of words, a text — or the one its `widget` names when the
 * model names one of the framework's own: `textarea`, several lines of prose; `money`.
 * Shared by a record's field (`RecordField`), a line's cell and dialog (`RecordLinesEditor`) and
 * what an action asks (`AskFields`): one rule for what a value is edited with.
 *
 * Context: sincpro_framework publishes each field's widget — its type's, or the one
 * `presentation(widgets=…)` names — and a screen that ignored it drew a one-line input for a
 * note, so every application passed `as` for each long text. Only the framework's own names are
 * read here: a name an application registers is drawn with `as`, never looked up in a registry
 * of strings. The control of a whole kind is the application's to change, once
 * (`FieldControlsProvider`).
 */
export function ValueControl({
  control,
  isSegmented = false,
  ...said
}: Controlled &
  // What the model says of the value (`valueModelOf`), or an action does.
  ValueSaid & {
    /**
     * The form asks for a short choice to be a segmented control — web-ui's «settings» form style,
     * for a REQUIRED choice (a segmented control cannot be emptied). It still is a select in a cell,
     * and with more options or longer labels than fit beside each other.
     */
    isSegmented?: boolean;
  }) {
  const kind = valueKindOf(said);
  const own = useFieldControls()[kind];
  if (own !== undefined) return <>{own(control, said)}</>;
  const isInCell = control.standalone === true;
  const { choices = NO_CHOICES, isExact = false, currency } = said;
  switch (kind) {
    case "choices":
      return <ChecksControl control={control} choices={choices} />;
    case "choice":
      return isSegmented && !isInCell && fitsSegments(choices) ? (
        <SegmentsControl control={control} choices={choices} />
      ) : (
        <ChoiceControl control={control} choices={choices} />
      );
    case "money":
      return <MoneyControl control={control} isExact={isExact} currency={currency} />;
    case "boolean":
      return <BooleanControl control={control} />;
    case "number":
      return <NumberControl control={control} isExact={isExact} />;
    case "datetime":
      return <InstantControl control={control} />;
    case "date":
      return <DayControl control={control} />;
    case "words":
      return <WordsControl control={control} />;
    case "textarea":
      // Not in a cell: a row of a table is one line high, and the dialog has the room.
      return isInCell ? (
        <TextControl control={control} />
      ) : (
        <ProseControl control={control} />
      );
    default:
      return <TextControl control={control} />;
  }
}
