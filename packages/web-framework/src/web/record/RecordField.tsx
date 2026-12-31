"use client";

import type { AnyRecord } from "@sincpro/criteria";
import { fieldKindOf } from "@sincpro/web-framework/core/fieldKind";
import type { FieldName } from "@sincpro/web-framework/core/fieldPlace";
import { relationFieldOf } from "@sincpro/web-framework/core/relation";
import { useEntityFor } from "@sincpro/web-framework/react/globalContext";
import type { RecordReading } from "@sincpro/web-framework/react/useRecord";
import type { FieldControl } from "@sincpro/web-framework/web/entity/control";
import type { EntityListProps } from "@sincpro/web-framework/web/list/entityList/props";
import type { FilesLook } from "@sincpro/web-framework/web/record/filesControl";
import type { LinesLook } from "@sincpro/web-framework/web/record/linesEditor/look";
import { fieldByKind } from "@sincpro/web-framework/web/record/recordField/byKind";
import {
  FileField,
  FilesField,
  type SentApart,
} from "@sincpro/web-framework/web/record/recordField/files";
import { LinesField } from "@sincpro/web-framework/web/record/recordField/lines";
import { FieldBlock } from "@sincpro/web-framework/web/record/recordField/place";
import {
  fieldsOfRecord,
  readField,
} from "@sincpro/web-framework/web/record/recordField/reading";
import { OwnField } from "@sincpro/web-framework/web/record/recordField/values";
import { RelatedList } from "@sincpro/web-framework/web/record/RelatedList";
import type { ReactNode } from "react";

/**
 * What a `<RecordField>` takes: the record, the field by its name, and what replaces a default.
 */
export type RecordFieldProps<T extends Record<string, unknown>> = {
  /** The record on screen, as `useRecord` answers it. */
  record: RecordReading<T>;
  /** The field, or a part of an embedded value by its path: `receipt.number`. */
  name: FieldName<T>;
  /** The control, the screen's way, in place of the one the model asks for. */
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
};

/** What a file field needs besides itself: the record it is sent apart from. */
const sentApartOf = (
  { entity, id, edit, record, refresh }: RecordReading<AnyRecord>,
  name: string,
): Omit<SentApart, "isImage"> => ({
  entity,
  recordId: id,
  stored: record?.[name],
  hold: edit.hold,
  notSent: edit.notSent,
  refresh,
  sitting: `${edit.key} ${name}`,
});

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
 * (`UserWorkspace entities`), so the field is an `EntityPicker` of it — the server's literal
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
  record: given,
  name,
  as,
  bare = false,
  lines,
  list,
  file,
}: RecordFieldProps<T>) {
  const record = given as RecordReading<AnyRecord>;
  const { meta } = record;
  const target = useEntityFor(relationFieldOf(meta, name)?.target);
  const holder = fieldsOfRecord(record);
  const { isVisible, ...reading } = readField(holder, name);
  if (!isVisible) return null;
  const field = { ...reading, bare };
  if (as !== undefined) return <OwnField {...field} as={as} />;

  const model = fieldKindOf(meta, name, target);
  switch (model.kind) {
    case "lines":
      return <LinesField {...field} record={record} model={model.field} look={lines} />;
    case "related":
      // That entity's own list, filtered to this record by the server — never the page the
      // record happened to bring — and a row opens its record.
      return (
        <FieldBlock field={field}>
          <RelatedList record={record} name={name} entity={model.target} {...list} />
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
