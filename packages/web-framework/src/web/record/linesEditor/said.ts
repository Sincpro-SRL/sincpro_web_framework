import type { AnyRecord } from "@sincpro/criteria";
import { fieldPathOf, isWithin } from "@sincpro/web-framework/core/fieldPlace";
import {
  adviceAt,
  errorAt,
  linePlacesOf,
  pathOf,
} from "@sincpro/web-framework/core/refusals";
import { fieldAliasesOf } from "@sincpro/web-framework/core/relation";
import type { Editing } from "@sincpro/web-framework/react/useRecord";
import type { LinesModel } from "@sincpro/web-framework/web/record/linesEditor/model";
import type { LineItemsProps } from "@sincpro/web-ui";

type LineItemsOfRecords = LineItemsProps<AnyRecord>;
type CellState = ReturnType<NonNullable<LineItemsOfRecords["cellState"]>>;
type LineFlag = ReturnType<NonNullable<LineItemsOfRecords["flag"]>>;

/** Where the server points at a line: by its identity, and by its position. */
const placesOf = ({ name, identity, indexOf }: LinesModel, line: AnyRecord): string[] =>
  linePlacesOf(name, line, indexOf(line), identity);

/** Where the server points at a field of a line: by each name of the line and each of the field. */
const cellPlacesOf = (model: LinesModel, line: AnyRecord, field: string): string[] => {
  const names = fieldAliasesOf(model.definition, field).map(fieldPathOf);
  return placesOf(model, line).flatMap((place) => names.map((name) => `${place}/${name}`));
};

/** What the server refused of a field of a line. */
export const cellRefusalOf = (
  model: LinesModel,
  { errors }: Editing,
  line: AnyRecord,
  field: string,
): string | undefined => errorAt(errors, ...cellPlacesOf(model, line, field));

/**
 * What a cell says of itself (web-ui's `cellState`): the line model's hints over the line, refined
 * by the server's word on it (`items[i]`), the refusal that points at it and its warning.
 */
export function cellStateOf(
  model: LinesModel,
  edit: Editing,
  line: AnyRecord,
  field: string,
): CellState {
  const { visible, readonly, required } = edit.cell(model.name, model.indexOf(line), field);
  const error = cellRefusalOf(model, edit, line, field);
  const [warned] = adviceAt(edit.advice, ...cellPlacesOf(model, line, field));
  return {
    readonly,
    required,
    hidden: !visible,
    error,
    flag:
      warned === undefined
        ? undefined
        : { tone: warned.blocks_save ? "bad" : "warn", label: warned.message },
  };
}

/**
 * What is said of a line and of no cell on screen: of the line as a whole, or of a field it has no
 * column for (an id the server does not know).
 */
export function lineFlagOf(model: LinesModel, edit: Editing, line: AnyRecord): LineFlag {
  const places = placesOf(model, line);
  const drawn = model.shown.flatMap((field) => cellPlacesOf(model, line, field));
  const isOnLine = (path: string) =>
    places.some((place) => isWithin(path, place)) &&
    !drawn.some((cell) => isWithin(path, cell));
  const error = Object.entries(edit.errors).find(([path]) => isOnLine(path))?.[1];
  if (error !== undefined) return { tone: "bad", label: error };
  const warned = edit.advice.find((one) => isOnLine(pathOf(one.path ?? [one.field ?? ""])));
  return warned === undefined
    ? null
    : { tone: warned.blocks_save ? "bad" : "warn", label: warned.message };
}
