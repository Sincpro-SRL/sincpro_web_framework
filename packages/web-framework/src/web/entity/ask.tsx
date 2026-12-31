"use client";

import type { Entity } from "@sincpro/client-framework";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import { isEmptyValue } from "@sincpro/web-framework/core/emptyValue";
import { fieldMetaOf, valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { keyFieldOf } from "@sincpro/web-framework/core/identity";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { viewOf } from "@sincpro/web-framework/core/present";
import { entityFor, relationFieldOf } from "@sincpro/web-framework/core/relation";
import { type ValueModel, valueModelOf } from "@sincpro/web-framework/core/valueModel";
import { useGlobalContextIfAny } from "@sincpro/web-framework/react/globalContext";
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

/** A field as the action says it: only its name, when it says no more. */
type SaidField = Exclude<AskField, string>;

/** What the fields are read with: the entity's model, the record they start from. */
export type AskContext = {
  meta: Meta | null | undefined;
  locale?: string | undefined;
  record?: AnyRecord | undefined;
  /** The declared entity a relation points at, to choose it with its picker. */
  entityFor?: ((target: string) => Entity | undefined) | undefined;
};

/** A many2one is chosen by its key, with the picker of the entity it points at — unless the action
 *  says how it is written: then it writes the name it gave. */
function chosenBy(
  { name, type, choices }: SaidField,
  { meta, entityFor }: AskContext,
): { key: string; target: Entity } | undefined {
  const relation = relationFieldOf(meta, name);
  if (relation === undefined || relation.many || type !== undefined || choices !== undefined)
    return undefined;
  const target = entityFor?.(relation.target);
  return target && { key: relation.key, target };
}

/**
 * One asked field, ready to draw: what the action says of it goes over what the model does. Drawn
 * by the application's own control (`as`), by the picker of the entity it points at, or by what
 * edits a value of its type.
 */
function askedFieldOf(said: SaidField, context: AskContext): AskedField {
  const { meta, locale } = context;
  const { name, as: draw } = said;
  const field = fieldMetaOf(meta, name);
  const view = field === undefined ? undefined : viewOf(meta, name, locale);
  const words = {
    label: said.label ?? view?.label ?? name,
    hint: said.hint ?? view?.help,
    // The model's fixed `required` only: a `required_when` speaks of the record's form.
    required: said.required ?? field?.required === true,
  };
  if (draw !== undefined) return { ...words, name, labelled: false, draw };
  const chosen = chosenBy(said, context);
  if (chosen !== undefined)
    return {
      ...words,
      name: chosen.key,
      labelled: false,
      draw: ({ value, set, label }) => (
        <RelationPicker
          target={chosen.target}
          value={value === null || value === undefined ? null : String(value)}
          onChange={set}
          label={label}
          clearable
        />
      ),
    };
  const known: Pick<ValueModel, "type"> & Partial<ValueModel> =
    field === undefined ? { type: "text" } : valueModelOf(meta, name, locale);
  const model = {
    ...known,
    // Asked as a type of its own, it is answered in that type: not as the money the model holds.
    ...(said.type === undefined
      ? {}
      : { type: said.type, widget: field?.widget, currency: undefined }),
    ...(said.widget === undefined ? {} : { widget: said.widget }),
    choices: said.choices ?? known.choices,
  };
  return {
    ...words,
    name,
    labelled: labels(model),
    draw: (control) => <ValueControl control={control} {...model} />,
  };
}

/**
 * The asked fields, drawn from the entity's model with what each says over it, and what they
 * start with: the record's own values, else the field's `initial`. Its key is never asked by
 * name — the action already knows whose record it is.
 */
export function askFormOf(fields: readonly AskField[], context: AskContext): AskForm {
  const { meta, record } = context;
  const key = keyFieldOf(meta);
  const asked: AskedField[] = [];
  const initial: Record<string, unknown> = {};
  for (const one of fields) {
    if (one === key || one === "id") continue;
    const said = typeof one === "string" ? { name: one } : one;
    const field = askedFieldOf(said, context);
    asked.push(field);
    // What the record holds wins; a field it leaves empty starts at what the action says.
    const held = valueAt(meta, record, field.name);
    const start = held ?? said.initial ?? held;
    if (start !== undefined) initial[field.name] = start;
  }
  return { fields: asked, initial };
}

/**
 * `askFormOf` with what the screens around know — the models, the language, the declared entities a
 * relation is chosen among. Outside a provider the fields are drawn by what the action says.
 */
export function useAskFormOf(): (
  fields: readonly AskField[],
  about: {
    /** Whose fields they are: its model, or the entity it is read from. */
    meta?: Meta | null | undefined;
    entity?: Entity | undefined;
    record?: AnyRecord | undefined;
  },
) => AskForm {
  const framework = useGlobalContextIfAny();
  return (fields, { entity, record, ...given }) => {
    if (framework === null) return askFormOf(fields, { meta: given.meta, record });
    const { metas, entities, locale } = framework;
    return askFormOf(fields, {
      meta: given.meta ?? (entity && knownModelOf(metas, entity)),
      locale,
      record,
      entityFor: (target) => entityFor(entities, target, metas.get),
    });
  };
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
          <div key={field.name} data-field-name={field.name} className="flex flex-col gap-1">
            {field.draw(control)}
            {field.hint === undefined ? null : (
              <p className="text-meta text-muted">{field.hint}</p>
            )}
          </div>
        ) : (
          <Field
            key={field.name}
            name={field.name}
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
type NameOf<Field> = Field extends string
  ? Field
  : Field extends { name: infer Name extends string }
    ? Name
    : never;

/** The values a field's `choices` offer. */
type ChoiceOf<Field> = Field extends { choices: readonly { value: infer Value }[] }
  ? Value
  : never;

/**
 * What one asked field answers with: a choice, its values; a `text[]`, a list (of its choices'
 * values when it has them); a `number`, a `boolean`; a field of the entity named by itself, its
 * type on the subject. What the field cannot say — the application's own control (`as`), a type
 * written as a plain `string` — answers `unknown`.
 */
type AnswerOf<Field, Subject> = Field extends string
  ? Field extends keyof Subject
    ? Subject[Field]
    : unknown
  : Field extends { as: unknown }
    ? unknown
    : Field extends { type: infer T extends string }
      ? string extends T
        ? unknown
        : T extends `${string}[]`
          ? [ChoiceOf<Field>] extends [never]
            ? string[]
            : ChoiceOf<Field>[]
          : T extends "number"
            ? number
            : T extends "boolean"
              ? boolean
              : [ChoiceOf<Field>] extends [never]
                ? string
                : ChoiceOf<Field>
      : [ChoiceOf<Field>] extends [never]
        ? string
        : ChoiceOf<Field>;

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
export type AnswersOf<Fields extends readonly AskField[], Subject = AnyRecord> =
  string extends NameOf<Fields[number]>
    ? Readonly<Record<string, unknown>>
    : {
        readonly [Field in Fields[number] as NameOf<Field>]: Field extends { required: true }
          ? AnswerOf<Field, Subject>
          : AnswerOf<Field, Subject> | undefined;
      };

/** What a form of `ask` filled, read as what `ask` says it answers — the one place it is. */
export function answersOf<Fields extends readonly AskField[], Subject = AnyRecord>(
  asked: Readonly<Record<string, unknown>>,
): AnswersOf<Fields, Subject> {
  // The form draws exactly the fields `ask` names, with their controls and choices, and a
  // required one is given before it runs: what it filled IS what `ask` answers.
  return asked as AnswersOf<Fields, Subject>;
}
