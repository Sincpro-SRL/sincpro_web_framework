"use client";

import type { Entity } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { isEmptyValue } from "@sincpro/web-framework/core/emptyValue";
import { fieldMetaOf, valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { keyFieldOf } from "@sincpro/web-framework/core/identity";
import { viewOf } from "@sincpro/web-framework/core/present";
import { relationFieldOf } from "@sincpro/web-framework/core/relation";
import { type ValueModel, valueModelOf } from "@sincpro/web-framework/core/valueModel";
import type { FieldControl } from "@sincpro/web-framework/web/entity/control";
import { OwnChooser } from "@sincpro/web-framework/web/entity/opening";
import { RelationPicker } from "@sincpro/web-framework/web/entity/RelationPicker";
import { ValueControl } from "@sincpro/web-framework/web/entity/ValueControl";
import { Field } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/**
 * A field an action asks for before it runs: a field of the entity by its name — `"areas"` —,
 * or an object that says more about it — its starting value, a hint, its own control —, or
 * describes one the entity does not have.
 *
 *     <CommandButton entity={cuentas} command="delegar_areas" id={cuenta.id} record={cuenta}
 *       label="Delegar áreas…" ask={["areas"]} />
 *     ask={[{ name: "motivo", label: "Motivo", widget: "textarea" }]}
 *     ask={[{ name: "role", label: "Rol", choices: ROLES, initial: "member", hint: "Lo que podrá hacer" }]}
 *     ask={[{ name: "observacion", label: "Motivo", widget: "textarea", required: true }]}
 *
 * Context: a Command that needs input could not live among a record's actions, so a screen drew
 * its fields in the record's body with a button of their own. What the dialog shows is the
 * screen's: the backend adds nothing for it. A field is read as the entity's field of that name
 * when it has one — its label, its choices in their words, its control, its help — and what the
 * object says goes OVER that, key by key: `{ name: "areas", hint }` is the entity's field with a
 * hint, `{ name: "motivo", label, widget }` a field the entity lacks. A control of the
 * application's goes in with `as`, never a widget named in a string (`widget` takes only the
 * framework's own).
 *
 * A required answer (`required`, or a field the model marks required) keeps «Confirmar» off
 * until it is given, and the dialog says what is missing: a reason left empty used to reach the
 * server only to be refused (422). Only the presence is checked here — how long or what shape an
 * answer must have is the use case's rule, and its refusal lands on the field.
 */
export type AskField =
  | string
  | {
      name: string;
      /** Its word on screen — the entity's label for a field of that name when not given. */
      label?: string;
      /** The type of its value as the model writes it — `text` (the default), `number`, `date`,
       *  `boolean`, `text[]`. */
      type?: string;
      /** The values it takes, each with its word: a select, or checks for a `text[]`. */
      choices?: readonly { value: unknown; label: string }[];
      /** One of the framework's own widgets: `textarea`, several lines of prose. */
      widget?: "textarea";
      /** The application's own control. */
      as?: (control: FieldControl) => ReactNode;
      /** What it starts with when the record holds nothing under its name: a role that starts at
       *  «Miembro». What the record holds still wins — the action starts from the record. */
      initial?: unknown;
      /** What is expected, said by the field — over the backend's own help for it. */
      hint?: string;
      /** It must be answered before the action runs — over the model's `required` for a field of
       *  the entity. «Confirmar» stays off while it is empty. */
      required?: boolean;
    };

/** A field ready to draw: its name, its label, its control. */
export type AskedField = {
  name: string;
  label: string;
  /** What is expected — the action's hint, or the model's help for the field. */
  hint?: string | undefined;
  /** It must be answered before the action runs. */
  required: boolean;
  /** It draws its own label — a yes/no, a list of checks —: not wrapped in a `Field`. */
  labelled: boolean;
  draw: (control: FieldControl) => ReactNode;
};

/** What a form of asked fields needs to be drawn and filled. */
export type AskForm = {
  fields: readonly AskedField[];
  initial: Readonly<Record<string, unknown>>;
};

/** Whether a field's control names itself: a checkbox and a list of checks carry their label. */
function labels({
  type,
  choices = [],
}: Pick<ValueModel, "type"> & Partial<ValueModel>): boolean {
  return type === "boolean" || (type.endsWith("[]") && choices.length > 0);
}

/**
 * The asked fields, drawn from the entity's model with what each says over it, and what they
 * start with: the record's own values, else the field's `initial`. Its key is never asked by
 * name — the action already knows whose record it is.
 */
export function askFormOf(
  fields: readonly AskField[],
  options: {
    meta: Meta | null | undefined;
    locale?: string | undefined;
    record?: AnyRecord | undefined;
    /** The declared entity a relation points at, to choose it with its picker. */
    entityFor?: (target: string) => Entity | undefined;
  },
): AskForm {
  const { meta, locale, record } = options;
  const key = keyFieldOf(meta);
  const asked: AskedField[] = [];
  const initial: Record<string, unknown> = {};
  for (const one of fields) {
    if (typeof one === "string" && (one === key || one === "id")) continue;
    const said = typeof one === "string" ? { name: one } : one;
    const field = fieldMetaOf(meta, said.name);
    // A field of the entity is read from the model; one it lacks only as the action says.
    const view = field === undefined ? undefined : viewOf(meta, said.name, locale);
    const relation = field === undefined ? undefined : relationFieldOf(meta, said.name);
    // A many2one is chosen by its key, with the picker of the entity it points at — unless the
    // action says how it is written: then it writes the name it gave.
    const target =
      relation === undefined ||
      relation.many ||
      said.as !== undefined ||
      said.type !== undefined ||
      said.choices !== undefined
        ? undefined
        : options.entityFor?.(relation.target);
    const name = target === undefined || relation === undefined ? said.name : relation.key;
    // What the action says of its value is over what the model does.
    const model = {
      ...(field === undefined ? { type: "text" } : valueModelOf(meta, said.name, locale)),
      ...(said.type === undefined ? {} : { type: said.type }),
      ...(said.widget === undefined ? {} : { widget: said.widget }),
      ...(said.choices === undefined ? {} : { choices: said.choices }),
    };
    const label = said.label ?? view?.label ?? said.name;
    const hint = said.hint ?? view?.help;
    // The model's fixed `required` only: a `required_when` speaks of the record's form.
    const required = said.required ?? field?.required === true;
    asked.push({
      name,
      label,
      hint,
      required,
      labelled: said.as === undefined && target === undefined && labels(model),
      draw:
        said.as ??
        (target === undefined
          ? (control) => <ValueControl control={control} {...model} />
          : (control) => (
              <RelationPicker
                target={target}
                value={
                  control.value === null || control.value === undefined
                    ? null
                    : String(control.value)
                }
                onChange={(id) => control.set(id)}
                label={control.label}
                clearable
              />
            )),
    });
    // What the record holds wins; a field it leaves empty starts at what the action says.
    const held = valueAt(meta, record, name);
    const start = held === undefined || held === null ? (said.initial ?? held) : held;
    if (start !== undefined) initial[name] = start;
  }
  return { fields: asked, initial };
}

/**
 * The labels of the required answers still empty, in the order they are asked: what keeps an
 * action from running, as the dialog says it.
 *
 *     unansweredOf(form, { observacion: "" })   -> ["Motivo"]
 */
export function unansweredOf(
  form: AskForm,
  values: Readonly<Record<string, unknown>>,
): string[] {
  return form.fields
    .filter((one) => one.required && isEmptyValue(values[one.name]))
    .map((one) => one.label);
}

/** The asked fields, each with its label, its control and what is expected of it. */
export function AskFields({
  fields,
  values,
  set,
}: {
  fields: readonly AskedField[];
  values: Readonly<Record<string, unknown>>;
  set: (name: string, value: unknown) => void;
}) {
  // They are asked in a window: nothing of the workspace opens from inside it.
  return (
    <OwnChooser>
      {fields.map((field) => {
        const control = {
          value: values[field.name],
          set: (next: unknown) => set(field.name, next),
          readonly: false,
          invalid: false,
          label: field.label,
        };
        // A control that names itself is not wrapped in a `Field` (its name would double): what is
        // expected goes under it.
        return field.labelled ? (
          <div key={field.name} className="flex flex-col gap-1">
            {field.draw(control)}
            {field.hint === undefined ? null : (
              <p className="text-meta text-muted">{field.hint}</p>
            )}
          </div>
        ) : (
          <Field
            key={field.name}
            label={field.label}
            required={field.required}
            hint={field.hint}
          >
            {field.draw(control)}
          </Field>
        );
      })}
    </OwnChooser>
  );
}

/** The name an asked field answers under. */
type NameOf<F> = F extends string
  ? F
  : F extends { name: infer N extends string }
    ? N
    : never;

/** The values a field's `choices` offer. */
type ChoiceOf<F> = F extends { choices: readonly { value: infer V }[] } ? V : never;

/**
 * What one asked field answers with: a choice, its values; a `text[]`, a list (of its choices'
 * values when it has them); a `number`, a `boolean`; a field of the entity named by itself, its
 * type on the subject. What the field cannot say — the application's own control (`as`), a type
 * written as a plain `string` — answers `unknown`.
 */
type AnswerOf<F, S> = F extends string
  ? F extends keyof S
    ? S[F]
    : unknown
  : F extends { as: unknown }
    ? unknown
    : F extends { type: infer T extends string }
      ? string extends T
        ? unknown
        : T extends `${string}[]`
          ? [ChoiceOf<F>] extends [never]
            ? string[]
            : ChoiceOf<F>[]
          : T extends "number"
            ? number
            : T extends "boolean"
              ? boolean
              : [ChoiceOf<F>] extends [never]
                ? string
                : ChoiceOf<F>
      : [ChoiceOf<F>] extends [never]
        ? string
        : ChoiceOf<F>;

/**
 * What an action's `run` receives, read from what it asks: each field under its name, typed as
 * the field says — and possibly missing unless it is `required`, which keeps «Confirmar» off
 * until it is given.
 *
 *     ask={[{ name: "situacion", label: "Situación", choices: BAJAS, required: true },
 *           { name: "motivo", label: "Motivo", widget: "textarea" }]}
 *     run={(colegiado, { situacion, motivo }) => cambiar(colegiado, situacion, motivo ?? "")}
 *                       ↑ "SUSPENDIDO" | "RETIRADO" | "FALLECIDO"   ↑ string | undefined
 *
 * Context: the answers reached `run` as a record of `unknown`, and every application wrapped
 * them in `String(…)` or cast them back to the type its own `choices` already said. A list of
 * fields that is not written out (`readonly AskField[]`) still answers `Asked`, as before.
 */
export type AnswersOf<F extends readonly AskField[], S = AnyRecord> =
  string extends NameOf<F[number]>
    ? Readonly<Record<string, unknown>>
    : {
        readonly [Field in F[number] as NameOf<Field>]: Field extends { required: true }
          ? AnswerOf<Field, S>
          : AnswerOf<Field, S> | undefined;
      };

/** What a form of `ask` filled, read as what `ask` says it answers — the one place it is. */
export function answersOf<F extends readonly AskField[], S = AnyRecord>(
  asked: Readonly<Record<string, unknown>>,
): AnswersOf<F, S> {
  // The form draws exactly the fields `ask` names, with their controls and choices, and a
  // required one is given before it runs: what it filled IS what `ask` answers.
  return asked as AnswersOf<F, S>;
}
