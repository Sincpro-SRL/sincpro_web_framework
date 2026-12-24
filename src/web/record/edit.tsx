"use client";

import { type Entity } from "@sincpro/client-framework";
import { type AnyRecord, choicesOf } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { errorAt } from "@sincpro/web-framework/core/edit";
import { holdsFile, type UploadAbout } from "@sincpro/web-framework/core/files";
import { editableLines } from "@sincpro/web-framework/core/lines";
import {
  fieldAt,
  fieldMetaOf,
  isMoneyDefinition,
  textOf,
  valueAt,
  viewOf,
} from "@sincpro/web-framework/core/present";
import { relationFieldOf } from "@sincpro/web-framework/core/relation";
import { holdsRichText } from "@sincpro/web-framework/core/richText";
import { useEntityFor, useFramework } from "@sincpro/web-framework/react/context";
import { useNameOf } from "@sincpro/web-framework/react/useNameOf";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import { attachmentOf } from "@sincpro/web-framework/web/files";
import { FileShown } from "@sincpro/web-framework/web/FileShown";
import type { EntityListProps } from "@sincpro/web-framework/web/list/EntityList";
import {
  controlFor,
  type FieldControl,
  RelationPicker,
} from "@sincpro/web-framework/web/record/control";
import { FileControl } from "@sincpro/web-framework/web/record/fileControl";
import { FilesControl, type FilesLook } from "@sincpro/web-framework/web/record/filesControl";
import { handInTyped } from "@sincpro/web-framework/web/record/handIn";
import { type LinesLook, RecordLinesEditor } from "@sincpro/web-framework/web/record/lines";
import {
  type RecordOpening,
  useRecordOpening,
} from "@sincpro/web-framework/web/record/opening";
import { isPersonEntity, PersonValue } from "@sincpro/web-framework/web/record/person";
import { RecordLines } from "@sincpro/web-framework/web/record/record";
import { RelatedList } from "@sincpro/web-framework/web/record/RelatedList";
import { RichTextControl } from "@sincpro/web-framework/web/record/richText";
export type { FieldControl } from "@sincpro/web-framework/web/record/control";
import {
  Checkbox,
  type DirtyState,
  Field,
  FormSection,
  type OpenTarget,
  ReadValue,
  RelationValue,
  type RelationValueProps,
  useFormStyle,
} from "@sincpro/web-ui";
import { type ReactNode, useId } from "react";

/** `value` with `path` (`numero`, or `emisor.nit`) set to `next` — a new object, the rest kept. */
function setAt(value: unknown, path: string, next: unknown): Record<string, unknown> {
  const base =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const dot = path.indexOf(".");
  if (dot < 0) return { ...base, [path]: next };
  const head = path.slice(0, dot);
  return { ...base, [head]: setAt(base[head], path.slice(dot + 1), next) };
}

/** A key alone, read: the name of the record it points at, asked once by key — the key until
 *  then, and when nothing answers. */
function KeyValue({
  target,
  id,
  ...rest
}: { target: Entity; id: string } & Omit<RelationValueProps, "name">) {
  const name = useNameOf(target, id);
  return <RelationValue name={name ?? id} {...rest} />;
}

/** Whose a field is, for what is sent apart from the record: the entity, the record's id — a
 *  new one's too, the id it was given here (`newEntityId`) —, the field. */
function aboutOf(record: RecordReading<AnyRecord>, name: string): UploadAbout {
  const { meta, edit } = record;
  const key = meta?.get_id || meta?.identity || "id";
  const held = edit.values[key];
  const id =
    record.id !== "" ? record.id : held === null || held === undefined ? "" : String(held);
  return {
    entity: meta?.aggregate ?? record.entity.key,
    id: id === "" ? null : id,
    field: name,
  };
}

/** A key alone to a person, read: named by key, drawn with their initials. */
function KeyPerson({
  target,
  id,
  opening,
}: {
  target: Entity;
  id: string;
  opening: RecordOpening | null;
}) {
  const name = useNameOf(target, id);
  return <PersonValue target={target} id={id} name={name ?? id} opening={opening} />;
}

/**
 * One field of a record being edited, from the model: its word, whether it is required or
 * read-only now (the hints, evaluated over what is on screen), the server's error for it, and a
 * control chosen by its type.
 *
 * Context: forge's forms wrote `<Field label="Nombre" required><TextInput … /></Field>` once per
 * field, with the label, the «required» and the value plumbing by hand, while the server already
 * said all three. Here a field is a NAME. The control by type is a default, never the only way:
 * `as` draws any control — a rich text, a domain widget — and still receives the value, the
 * setter and the state.
 *
 * A many2one needs no `as`: the model says what it points at (`relation: "Cliente"`, the key
 * `customer_id` it is written by), the application declared that entity
 * (`SincproApp entities`), so the field is an `EntityPicker` of it — the server's literal
 * search, the ten first, «Buscar más…» — and, read-only, the record's name as a link. Where it
 * opens is the view's (`RecordOpening`: a modal in a workspace, nothing outside one).
 *
 * A one2many is a block: its lines (`lines`) or its related list (`list`), each with every piece
 * replaceable the screen's way.
 *
 * A value the record embeds (a payment's receipt) is drawn from its definition: `name="recibo"`
 * is a section of its fields, and `name="recibo.numero"` is one of them — its label and type the
 * definition's, read only when the embedded value is, and written back into the value whole.
 *
 *     <RecordField record={invoice} name="due_date" />
 *     <RecordField record={invoice} name="customer_id" />
 *     <RecordField record={invoice} name="lines" lines={{ controls: { qty: Stepper } }} />
 *     <RecordField record={pago} name="recibo.numero" />
 *     <RecordField record={visit} name="note" file={{ microphone: true, accept: "audio/*" }} />
 */

export function RecordField<T extends Record<string, unknown>>({
  record,
  name,
  as,
  bare = false,
  lines: look,
  list: listed,
  file: given,
}: {
  record: RecordReading<T>;
  name: string;
  as?: (control: FieldControl) => ReactNode;
  /** The control without its label — inside a page or a section that already names it. */
  bare?: boolean;
  /** Lines (a one2many of no entity of its own), the screen's way: where a line is written,
   *  which columns, a cell or a control of its own, columns that are not fields, the dialog. */
  lines?: LinesLook;
  /** A one2many of a declared entity, the screen's way: anything `EntityList` takes — its
   *  cells, row actions, commands, faces of its own. What it passes wins over the defaults. */
  list?: Omit<EntityListProps<AnyRecord>, "listing" | "embedded">;
  /** A file, or several, the screen's way: whether the camera or the microphone is offered beside
   *  the file dialog, what the dialog offers first; and of several, whether they are a grid of
   *  pictures or a list. */
  file?: FilesLook;
}) {
  const { meta, locale, edit } = record;
  const view = viewOf(meta, name, locale);
  // A field of an embedded value (`recibo.numero`): the embedded value's state, its own hints.
  const place = fieldAt(meta, name);
  const nested = place.meta !== meta;
  const head = nested ? name.slice(0, name.indexOf(".")) : name;
  const part = nested ? place.meta?.fields[place.name] : undefined;
  const whole = edit.state(head);
  const state = nested
    ? {
        visible: whole.visible,
        readonly: whole.readonly || part?.readonly === true,
        required: !whole.readonly && part?.required === true,
      }
    : whole;
  const relation = nested ? undefined : relationFieldOf(meta, name);
  const target = useEntityFor(relation?.target);
  const opening = useRecordOpening();
  const { uploads, changes } = useFramework();
  const settings = useFormStyle() === "settings";
  // Bare, its refusal is said under the control — and tied to it by this id.
  const refusalId = useId();
  if (!state.visible) return null;
  // A one2many is a BLOCK, named by a section — never a `Field`: web-ui's controls read the
  // id and the label of the `Field` around them, and every cell and the list's search bar
  // took the same id and the relation's name.
  // A one2many of a declared entity is that entity's own list, filtered to this record by
  // the server — never the page the record happened to bring — and a row opens its record.
  // A one2many of no declared entity (the lines of an invoice): edited inside the record as a
  // whole list (`RecordLinesEditor`) — or, when the record brought only a page, that page read
  // only with its real total.
  // A list of values inside the record (`field.embedded(definition, { many: true })`: a
  // project's channels, an inventory's components) — no model of its own, no id — is edited the
  // same way as lines: a whole list, local keys, through the record's own save.
  const own = meta?.fields[name];
  const parts = Object.keys(own?.definition?.fields ?? {});
  if (
    as === undefined &&
    own?.type === "embedded" &&
    own.many !== true &&
    own.definition &&
    own.widget !== "money" &&
    !holdsFile(own) &&
    !isMoneyDefinition(own.definition)
  ) {
    // One value the record embeds: its fields, each by its label — a section of the record.
    const block = parts.map((one) => (
      <RecordField key={one} record={record} name={`${name}.${one}`} />
    ));
    return bare ? <>{block}</> : <FormSection title={view.label}>{block}</FormSection>;
  }
  // Where a refusal of this field, or of anything under it, takes the person (`goToField`): by
  // the path the server says it with.
  const at = name.replaceAll(".", "/");
  const inSection = (content: ReactNode): ReactNode => {
    const marked = (
      <div data-field-name={at} className="contents">
        {content}
      </div>
    );
    return bare ? marked : <FormSection title={view.label}>{marked}</FormSection>;
  };
  if (
    as === undefined &&
    own?.type === "embedded" &&
    own.many === true &&
    own.definition &&
    !holdsFile(own)
  ) {
    // A page of them stays read only, as a one2many's: written back whole it would drop what
    // it did not bring.
    const whole = editableLines(edit.values[name]);
    const lines =
      whole === null ? (
        <RecordLines
          record={record.record ?? {}}
          meta={meta}
          name={name}
          entity={record.entity}
          locale={locale}
          columns={look?.columns}
          tones={look?.tones}
        />
      ) : (
        <RecordLinesEditor record={record} name={name} lines={whole} look={look} />
      );
    return inSection(lines);
  }
  if (as === undefined && relation?.field.type === "one2many" && target === undefined) {
    // Editable when the record holds ALL its lines; a page of them stays read only, and so do
    // the records it only references — nothing it saves writes them.
    const whole = editableLines(edit.values[name], relation.field);
    const lines =
      whole === null ? (
        <RecordLines
          record={record.record ?? {}}
          meta={meta}
          name={name}
          entity={record.entity}
          locale={locale}
          columns={look?.columns}
          tones={look?.tones}
        />
      ) : (
        <RecordLinesEditor record={record} name={name} lines={whole} look={look} />
      );
    return inSection(lines);
  }
  if (as === undefined && relation?.field.type === "one2many" && target !== undefined) {
    const list = <RelatedList record={record} name={name} entity={target} {...listed} />;
    return inSection(list);
  }
  const value = nested ? valueAt(meta, edit.values, name) : edit.values[name];
  const error = errorAt(edit.errors, name);
  const control: FieldControl = {
    value,
    // A field of an embedded value is written back into the value, whole.
    set: nested
      ? (next) => edit.set(head, setAt(edit.values[head], name.slice(head.length + 1), next))
      : (next) => edit.set(name, next),
    readonly: state.readonly,
    invalid: error !== undefined,
    label: view.label,
    about: aboutOf(record, name),
    // Bare, no `Field` names it: the control carries its label as its accessible name, and
    // what is wrong with it as its description.
    ...(bare
      ? { unlabelled: true, ...(error === undefined ? {} : { describedBy: refusalId }) }
      : {}),
  };
  const field = fieldMetaOf(meta, name);
  const isFile = as === undefined && holdsFile(field);
  // Another edit — another record, a discarded one —, or another field drawn in the same place,
  // starts with nothing on its way.
  const sitting = `${edit.key} ${name}`;
  const sending = {
    onSending: (work: Promise<boolean>) => edit.hold(work, name),
    onNotSent: (is: boolean) => edit.notSent(name, is),
  };
  // The backend put the file in the record by itself: a write no operation announced. Said, what
  // was remembered of the record is forgotten, and its list reads it again as this form does.
  const storedApart = () => {
    const { entity, id } = record;
    changes.announce({
      operation: `${entity.key}.upload`,
      entities: [entity.model],
      keys: id === "" ? {} : { [entity.model]: [id] },
    });
    record.refresh();
  };
  // Several — the photos of a delivery — are a block, as any list inside a record is.
  if (isFile && field?.many === true)
    return inSection(
      <div className="flex min-w-0 flex-col gap-1">
        <FilesControl
          key={sitting}
          {...sending}
          {...given}
          control={nested ? { ...control, readonly: true } : control}
          image={field.widget === "image"}
          onStored={storedApart}
        />
        {error === undefined ? null : (
          <p role="alert" className="text-meta text-bad">
            {error}
          </p>
        )}
      </div>,
    );

  /** A file is ONE value — its picture or its kind, the name it was sent with, its type and
   *  size —, never a section of its parts. Another one is given through the application's
   *  uploads (`FrameworkProvider uploads`); without them, it is only read. */
  function fileOf(): ReactNode {
    if (!state.readonly && uploads !== undefined && !nested)
      return (
        <FileControl
          key={sitting}
          {...sending}
          {...given}
          control={control}
          image={field?.widget === "image"}
          stored={record.record?.[name]}
          onKept={({ value: kept }) => {
            if (kept !== undefined) control.set(kept);
            else storedApart();
          }}
        />
      );
    const file = attachmentOf(value);
    return file === null ? <ReadValue value="—" /> : <FileShown file={file} size="md" />;
  }

  /** A many2one of a declared entity: chosen by the server's literal search, opened where the
   *  view says. Written by its key; read by the record it points at. */
  function manyToOne(): ReactNode {
    if (relation === undefined || target === undefined) return null;
    const key = edit.values[relation.key];
    const id = key === null || key === undefined ? "" : String(key);
    if (state.readonly) {
      const opens =
        opening === null || id === ""
          ? {}
          : {
              onOpenIn: (to: OpenTarget) => opening.open(target.ref(id), to),
              openTargets: opening.targets,
            };
      // A person reads as their face and name; their card opens their record.
      if (isPersonEntity(target) && id !== "")
        return relation.held ? (
          <PersonValue
            target={target}
            id={id}
            name={
              textOf(meta, relation.relation, edit.values[relation.relation], locale) ?? id
            }
            held={edit.values[relation.relation] as AnyRecord | null | undefined}
            opening={opening}
          />
        ) : (
          <KeyPerson target={target} id={id} opening={opening} />
        );
      // A relation held beside its key names itself; a key alone (`EntityID`) asks its name.
      if (!relation.held) return <KeyValue target={target} id={id} {...opens} />;
      return (
        <RelationValue
          name={textOf(meta, relation.relation, edit.values[relation.relation], locale) ?? id}
          {...opens}
        />
      );
    }
    return (
      <RelationPicker
        target={target}
        value={id}
        onChange={(next) => edit.set(relation.key, next)}
        label={view.label}
        // Not required, it can be emptied: the key — and the record held beside it — go null.
        // The relation's own state, and its key's: a screen may name either.
        onClear={
          state.required || edit.state(relation.key).required
            ? undefined
            : () => {
                edit.set(relation.key, null);
                if (relation.held) edit.set(relation.relation, null);
              }
        }
      />
    );
  }

  // A list of checks names itself, as a checkbox does: inside a `Field` it would read twice.
  const choices = choicesOf(place.meta, place.name, locale);
  if (
    as === undefined &&
    !isFile &&
    !state.readonly &&
    view.type.endsWith("[]") &&
    choices.length > 0 &&
    relation === undefined
  )
    return controlFor(control, view.type, false, choices, field?.widget);

  if (view.type === "boolean" && as === undefined)
    return (
      <Checkbox
        checked={value === true}
        onChange={control.set}
        label={view.label}
        disabled={state.readonly}
      />
    );

  const input =
    as !== undefined ? (
      as(control)
    ) : isFile ? (
      fileOf()
    ) : relation !== undefined && !relation.many && target !== undefined ? (
      manyToOne()
    ) : holdsRichText(field) ? (
      // Formatted text: the editor, or — read only — the HTML cleaned of what runs.
      <RichTextControl control={control} />
    ) : state.readonly ? (
      <ReadValue value={textOf(meta, name, value, locale) ?? "—"} />
    ) : (
      controlFor(
        control,
        view.type,
        field?.exact === true,
        choices,
        // A value object of an amount and a currency is a money, whatever it is called.
        field?.widget ?? (isMoneyDefinition(field?.definition) ? "money" : undefined),
        settings && state.required,
      )
    );
  // Bare: the section around it already names it — the control takes the whole width, and only
  // a refusal is said under it.
  if (bare)
    return (
      <div data-field-name={at} className="flex min-w-0 flex-col gap-1">
        {input}
        {error === undefined ? null : (
          <p id={refusalId} role="alert" className="text-meta text-bad">
            {error}
          </p>
        )}
      </div>
    );
  return (
    <Field
      name={at}
      label={view.label}
      required={state.required && !state.readonly}
      // Said only in web-ui's «settings» form style: a field that may stay empty, and is typed in.
      optional={!state.required && !state.readonly}
      hint={view.help}
      error={error}
    >
      {input}
    </Field>
  );
}

/**
 * The record's «save / discard», for `<Record dirty={…}>`: present only while something changed,
 * off while saving, and off with the reason while a required field is empty.
 */
export function dirtyOf<T extends Record<string, unknown>>(
  record: RecordReading<T>,
): DirtyState | undefined {
  const { edit, meta, locale } = record;
  if (!edit.dirty) return undefined;
  const missing = edit.missing.map((name) => viewOf(meta, name, locale).label);
  // How many fields changed: the floating pill writes «3 cambios sin guardar» — the marks of
  // the fields themselves may be far up the form, out of sight.
  const changes = Object.keys(edit.changed).length;
  return {
    onSave: () => {
      handInTyped();
      void edit.save();
    },
    onDiscard: edit.discard,
    saving: edit.saving,
    ...(changes === 0 ? {} : { changes }),
    ...(missing.length === 0 ? {} : { blocked: frameworkCopy().record.missing(missing) }),
  };
}
