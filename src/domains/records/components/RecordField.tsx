"use client";

import {
  fieldKindOf,
  type FieldName,
  type FieldValue,
  type LineOf,
  relationFieldOf,
} from "@sincpro/client-framework/fields";
import {
  fieldsOfRecord,
  readField,
  type RecordReading,
} from "@sincpro/client-framework/react";
import type { AnyRecord } from "@sincpro/criteria";
import type {
  FieldControl,
  FilesLook,
} from "@sincpro/web-framework/domains/fields/entrypoints";
import type { LinesLook } from "@sincpro/web-framework/domains/records/components/linesEditor/look";
import { fieldByKind } from "@sincpro/web-framework/domains/records/components/recordField/byKind";
import {
  FileField,
  FilesField,
  type SentApart,
} from "@sincpro/web-framework/domains/records/components/recordField/files";
import { LinesField } from "@sincpro/web-framework/domains/records/components/recordField/lines";
import { FieldBlock } from "@sincpro/web-framework/domains/records/components/recordField/place";
import { OwnField } from "@sincpro/web-framework/domains/records/components/recordField/values";
import {
  RelatedList,
  type RelatedListLook,
} from "@sincpro/web-framework/domains/records/components/RelatedList";
import type { ChosenFrom } from "@sincpro/web-framework/domains/relations/entrypoints";
import {
  isSearched,
  useTarget,
} from "@sincpro/web-framework/domains/relations/entrypoints/internal";
import type { ReactNode } from "react";

/**
 * What a `<RecordField>` takes: the record, the field by its name, and what replaces a default.
 * What it says of the records a field holds (`lines`, `list`) names the fields of one of them.
 */
export type RecordFieldProps<T extends object, Name extends FieldName<T> = FieldName<T>> = {
  /** The record on screen, as `useRecord` answers it. */
  record: RecordReading<T>;
  /** The field, or a part of an embedded value by its path: `receipt.number`. */
  name: Name;
  /** The control, the screen's way, in place of the one the structure asks for: it is handed what this
   *  field holds (`FieldControl<string>`). */
  as?: (control: FieldControl<FieldValue<T, Name>>) => ReactNode;
  /**
   * What it is chosen from — rows, a source, a collection —, or, of a field that holds many, what
   * lists them. Without it, what the application declared for what the field points at.
   *
   *     <RecordField record={due} name="customer_id" from={customers} />
   */
  from?: ChosenFrom;
  /** The control without its label — inside a page or a section that already names it. */
  bare?: boolean;
  /** Lines (a one2many that the record holds and saves), the screen's way: where a line is written,
   *  which columns, a cell or a control of its own, columns that are not fields, the dialog. */
  lines?: LinesLook<LineOf<T, Name>>;
  /** A one2many of records somewhere else, the screen's way: anything `CollectionList` takes — its
   *  cells, row actions, commands, faces of its own. What it passes wins over the defaults. */
  list?: RelatedListLook<LineOf<T, Name>>;
  /** A file, or several, the screen's way: whether the camera or the microphone is offered beside
   *  the file dialog, what the dialog offers first; and of several, whether they are a grid of
   *  pictures or a list. */
  file?: FilesLook;
};

/** What a file field needs besides itself: the record it is sent apart from. */
const sentApartOf = (
  { definition, id, edit, record, reload }: RecordReading<AnyRecord>,
  name: string,
): Omit<SentApart, "isImage"> => ({
  definition,
  recordId: id,
  stored: record?.[name],
  hold: edit.hold,
  notSent: edit.notSent,
  reload,
  sitting: `${edit.key} ${name}`,
});

/**
 * One field of a record being edited, from its structure: its word, whether it is required or
 * read-only now (the hints, evaluated over what is on screen), what was refused of it, and a
 * control chosen by its type. The record is whatever `useRecord` opened: an object written by hand,
 * what a use case answers, a server's.
 *
 * Context: forge's forms wrote `<Field label="Nombre" required><TextInput … /></Field>` once per
 * field, with the label, the «required» and the value plumbing by hand, while the structure already
 * said all three. Here a field is a NAME. The control by type is a default, never the only way:
 * `as` draws any control — a rich text, a domain widget — and still receives the value, the
 * setter and the state.
 *
 * A many2one needs no `as`: it is chosen from what the screen says (`from`), or from what the
 * application declared for what it points at (`relation: "Customer"`, the key `customer_id` it is
 * written by): a `RecordPicker` — the literal search, the ten first, «Buscar más…» — and, read-only,
 * the record's name. Where it opens is the view's (`RecordOpening`: a modal in a workspace, nothing
 * outside one).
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
 *     <RecordField record={expense} name="country" from={[{ id: "bo", name: "Bolivia" }, …]} />
 *     <RecordField record={invoice} name="lines" lines={{ controls: { qty: Stepper } }} />
 *     <RecordField record={pago} name="recibo.numero" />
 *     <RecordField record={visit} name="note" file={{ microphone: true, accept: "audio/*" }} />
 */
export function RecordField<T extends object, Name extends FieldName<T>>({
  record: given,
  name,
  as: own,
  from,
  bare = false,
  lines,
  list,
  file,
}: RecordFieldProps<T, Name>) {
  const record = given as RecordReading<AnyRecord>;
  const { meta } = record;
  const pointed = useTarget(relationFieldOf(meta, name)?.target);
  const target = from ?? (isSearched(pointed) ? pointed : undefined);
  const holder = fieldsOfRecord(record);
  const { isVisible, ...reading } = readField(holder, name);
  if (!isVisible) return null;
  const field = { ...reading, bare };
  if (own !== undefined)
    return <OwnField {...field} as={own as (control: FieldControl) => ReactNode} />;

  const model = fieldKindOf(meta, name, target);
  switch (model.kind) {
    case "lines":
      return (
        <LinesField
          {...field}
          record={record}
          model={model.field}
          look={lines as LinesLook | undefined}
        />
      );
    case "related":
      // Their own list, filtered to this record by whoever has them — never the page the
      // record happened to bring — and a row opens its record.
      return (
        <FieldBlock field={field}>
          <RelatedList
            record={record}
            name={name}
            from={model.target as ChosenFrom<AnyRecord>}
            {...(list as RelatedListLook<AnyRecord> | undefined)}
          />
        </FieldBlock>
      );
    case "file":
    case "files": {
      // Inside an embedded value it is no field of the record a file could be sent to.
      if (meta?.fields[name] === undefined) break;
      const FileKind = model.kind === "files" ? FilesField : FileField;
      return (
        <FileKind
          {...field}
          {...sentApartOf(record, name)}
          {...file}
          isImage={model.isImage}
        />
      );
    }
    default:
      break;
  }
  return fieldByKind(model, field, holder, (path) => (
    <RecordField record={record} name={path} />
  ));
}
