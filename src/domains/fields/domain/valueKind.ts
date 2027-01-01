import type { ValueModel } from "@sincpro/client-framework/records";

/**
 * What a value is for whoever draws its control: one of these, whatever the model calls its type.
 * `words` is a list of texts; `choice`, one of the values its model names, and `choices`, several.
 */
export type ValueKind =
  | "text"
  | "textarea"
  | "number"
  | "money"
  | "date"
  | "datetime"
  | "boolean"
  | "words"
  | "choice"
  | "choices";

/** What the model says of a value, as far as its control goes; an action that asks says less. */
export type ValueSaid = Pick<ValueModel, "type"> & Partial<Omit<ValueModel, "type">>;

/**
 * The kind of a value: what it may be chosen from first, the widget its model names next, its type
 * last. A type nobody knows is written as a text.
 *
 *     valueKindOf({ type: "text", choices: [paid, due] })   ->  "choice"
 *     valueKindOf({ type: "number", widget: "money" })      ->  "money"
 *     valueKindOf({ type: "integer" })                      ->  "number"
 */
export function valueKindOf({ type, widget, choices = [] }: ValueSaid): ValueKind {
  if (choices.length > 0) return type.endsWith("[]") ? "choices" : "choice";
  if (widget === "money") return "money";
  switch (type) {
    case "boolean":
    case "date":
    case "datetime":
      return type;
    case "integer":
    case "number":
      return "number";
    case "text[]":
      return "words";
    default:
      return widget === "textarea" ? "textarea" : "text";
  }
}
