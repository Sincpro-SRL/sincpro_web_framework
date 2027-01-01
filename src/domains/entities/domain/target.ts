import {
  type Entity,
  isList,
  listChooserRef,
  type ListDefinition,
  type ListedEntity,
} from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import { lookOf, type RecordLook } from "@sincpro/web-framework/domains/fields/entrypoints";
import type { SearchedTarget } from "@sincpro/web-framework/domains/relations/entrypoints";

/** What is listed or chosen from by its name: an entity, or a named list of one. */
export type Listed<T extends AnyRecord> = ListedEntity<T> | ListDefinition<T>;

/** The entity of what is listed: itself, or the one the list is of. */
export function entityOf<T extends AnyRecord>(of: Entity<T> | ListDefinition<T>): Entity<T> {
  return isList<T>(of) ? of.entity : of;
}

/** How the records of an entity look — or of a named list of one, when it was not given its own. */
export function presentationOf<T extends AnyRecord>(
  of: Entity<T> | ListDefinition<T>,
): RecordLook<T> {
  return "look" in of ? lookOf<T>(of) : lookOf<T>(entityOf(of));
}

/**
 * An entity — or a named list of one — as what a picker chooses from: who searches them, who stores a
 * new one, and where each opens. A named list opens its own view to choose, and the entity's list
 * when nobody draws that one (`whole`).
 */
export function targetOf<T extends AnyRecord>(of: Listed<T>): SearchedTarget<T> {
  if (!isList<T>(of)) return of;
  const list = of;
  const { entity } = list;
  return {
    ...entity,
    collection: list,
    chooserRef: (query, scope, archived) => listChooserRef(list, query, scope, archived),
    whole: entity,
  };
}
