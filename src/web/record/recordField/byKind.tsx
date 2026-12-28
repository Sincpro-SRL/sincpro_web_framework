import type { FieldKind } from "@sincpro/web-framework/core/fieldKind";
import { valueAt } from "@sincpro/web-framework/core/fieldPlace";
import { viewOf } from "@sincpro/web-framework/core/present";
import { ShownFiles } from "@sincpro/web-framework/web/record/recordField/files";
import type { FieldPiece } from "@sincpro/web-framework/web/record/recordField/place";
import type { FieldsHolder } from "@sincpro/web-framework/web/record/recordField/reading";
import { RelationField } from "@sincpro/web-framework/web/record/recordField/relation";
import {
  BooleanField,
  ChoicesField,
  PlainField,
  RichTextField,
  WholeField,
} from "@sincpro/web-framework/web/record/recordField/values";
import { FormSection } from "@sincpro/web-ui";
import { Fragment, type ReactElement } from "react";

const isStructure = (value: unknown): boolean => typeof value === "object" && value !== null;

/** The record's key a field is written by, as its picker takes it. */
const keyTextOf = (key: unknown): string =>
  key === null || key === undefined ? "" : String(key);

/**
 * A field drawn by what it is (`fieldKindOf`), wherever it is held: a record's form and a line's
 * dialog share it. What only a record has — its lines, a related list, a file sent apart — is
 * `RecordField`'s; held anywhere else, it is read.
 *
 * `partOf` draws a field of a value that is embedded: with the piece that drew this one.
 */
export function fieldByKind(
  model: FieldKind,
  field: FieldPiece,
  holder: FieldsHolder,
  partOf: (path: string) => ReactElement,
): ReactElement {
  const { meta, name, locale, bare } = field;
  switch (model.kind) {
    case "embedded": {
      // One value that is held whole: its fields, each by its label — a section of the form.
      const parts = model.parts.map((part) => {
        const path = `${name}.${part}`;
        return <Fragment key={part}>{partOf(path)}</Fragment>;
      });
      if (bare) return <>{parts}</>;
      return <FormSection title={viewOf(meta, name, locale).label}>{parts}</FormSection>;
    }
    case "relation": {
      const { key, relation, held } = model.relation;
      return (
        <RelationField
          {...field}
          target={model.target}
          relation={relation}
          id={keyTextOf(valueAt(meta, holder.values, key))}
          held={valueAt(meta, holder.values, relation)}
          isHeld={held}
          keepsChosen={holder.keepsChosen}
          isKeyRequired={holder.state(key).required}
          keyName={key}
        />
      );
    }
    case "file":
    case "files":
      return <ShownFiles {...field} />;
    case "choices":
      return <ChoicesField {...field} />;
    case "boolean":
      return <BooleanField {...field} />;
    case "richText":
      return <RichTextField {...field} />;
    case "plain":
      // A structure of a type the model does not say (a JSON column) has no control either.
      return isStructure(field.value) && viewOf(meta, name).type === "unknown" ? (
        <WholeField {...field} />
      ) : (
        <PlainField {...field} />
      );
    default:
      return <WholeField {...field} />;
  }
}
