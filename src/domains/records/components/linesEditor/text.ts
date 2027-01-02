import { textOf } from "@sincpro/client-framework";
import { valueAt } from "@sincpro/client-framework/fields";
import type { AnyRecord } from "@sincpro/criteria";
import type { LinesModel } from "@sincpro/web-framework/domains/records/components/linesEditor/model";

/** How a field of a line reads: a many2one's key, by the name of what it points at. */
export function lineTextOf(
  { definition, locale, relationOf }: LinesModel,
  field: string,
  line: AnyRecord,
): string {
  const read = (name: string) =>
    textOf(definition, name, valueAt(definition, line, name), locale);
  const relation = relationOf(field);
  return (relation === undefined ? null : read(relation.relation)) ?? read(field) ?? "";
}

/** The key of a line's many2one whose record is not beside it: what its name is asked by. */
export function unnamedKeyOf(
  { definition, relationOf }: LinesModel,
  field: string,
  line: AnyRecord,
): string | undefined {
  const relation = relationOf(field);
  if (relation === undefined || relation.many) return undefined;
  const isNamed = relation.held && valueAt(definition, line, relation.relation) != null;
  const key = valueAt(definition, line, relation.key);
  return isNamed || key === null || key === undefined || key === "" ? undefined : String(key);
}
