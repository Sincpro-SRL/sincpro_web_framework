import type { SummaryFields } from "@sincpro/client-framework";
import type { CollectionFrom } from "@sincpro/client-framework/react";
import {
  type CollectionDefinition,
  defineCollection,
  isCollectionDefinition,
  type RecordDefinition,
  type RelationField,
  type ResourceRef,
} from "@sincpro/client-framework/records";
import type {
  AnyRecord,
  Archived,
  Expression,
  FieldMeta,
  Meta,
  Source,
} from "@sincpro/criteria";

/**
 * What a field points at, as whoever draws it needs it: the ones there are to choose from, who makes
 * a new one, which fields name one, and where one of them is opened.
 *
 * Context: a picker, a lines editor and a record's field asked for an entity, and used these of it.
 * Said apart, they know none: an entity is one of these as it is, and so is a structure of one's
 * own that has the same.
 */
export type RelationTarget<T extends object = AnyRecord> = {
  readonly key: string;
  readonly name: string;
  readonly identity: string;
  readonly meta?: Meta | undefined;
  readonly summary: SummaryFields;
  /** Where they are looked for. Nobody chooses among the ones that are not searched. */
  readonly collection: CollectionDefinition<T> | undefined;
  /** Who stores a new one. */
  readonly record: RecordDefinition<T> | undefined;
  /** Where one of them opens; with no id, whether any does is asked. */
  ref(id?: string): ResourceRef;
  /** Where the blank form of a new one opens. */
  newRef(values?: AnyRecord): ResourceRef;
  /** Where its list opens to choose from it, on what was typed and under a cut. */
  chooserRef(query?: string, scope?: Expression, archived?: Archived): ResourceRef;
  /** What it is a cut of, when it is one («active customers»): what opens when nobody draws the cut. */
  readonly whole?: RelationTarget<T> | undefined;
};

/** One whose records are searched: what a picker asks for. */
export type SearchedTarget<T extends object = AnyRecord> = RelationTarget<T> & {
  readonly collection: CollectionDefinition<T>;
};

/** What records are chosen from: rows in hand, whatever answers for them, a collection — or what a
 *  field points at, which also says where one of them opens. */
export type ChosenFrom<T extends object = AnyRecord> = CollectionFrom<T> | SearchedTarget<T>;

/** Whether there are any to choose from. */
export function isSearched<T extends object>(
  target: RelationTarget<T> | undefined,
): target is SearchedTarget<T> {
  return target?.collection !== undefined;
}

/** Whether what was given is one, not rows nor what answers them. */
function isTarget<T extends object>(given: object): given is SearchedTarget<T> {
  return "collection" in given && "ref" in given;
}

/** What is chosen from, apart: who has them, and what they are when they have a place of their own. */
export function chosenFrom<T extends object>(
  from: ChosenFrom<T>,
): { from: CollectionFrom<T>; target: SearchedTarget<T> | undefined } {
  return isTarget<T>(from)
    ? { from: from.collection, target: from }
    : { from: from, target: undefined };
}

/** Who has them, as a collection, for what is not drawn: a piece asks `useDefinition`. */
export function collectionOf<T extends object>(
  from: CollectionFrom<T>,
): CollectionDefinition<T> {
  if (isCollectionDefinition(from)) return from as CollectionDefinition<T>;
  return Array.isArray(from)
    ? defineCollection<T>({ rows: from as readonly T[] })
    : defineCollection<T>({ source: from as Source<T> });
}

/** A field that holds the key of another record and does not say so: one chosen from what a screen
 *  says (`RecordField from`). */
export const keyAlone = (name: string, field: FieldMeta): RelationField => ({
  key: name,
  relation: name,
  target: name,
  many: false,
  held: false,
  field,
});
