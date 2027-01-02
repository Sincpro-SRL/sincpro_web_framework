/**
 * Public entry of @sincpro/web-framework — the web client of sincpro_framework, married to
 * `@sincpro/web-ui` (how it looks) and `@sincpro/web-composer` (where it opens).
 *
 * It draws. What it draws — a record and its draft, a list and its groups, a question that is kept —
 * is `@sincpro/client-framework`'s, the same on a phone, and what a screen writes of it every day is
 * offered here too: a screen of the web imports from one place.
 *
 * Context: who wants only a level asks for its door — `/records`, `/views`, `/workspace` —, and this
 * one holds them all. What each domain is and what it may know are in `docs/ARCHITECTURE.md`.
 */
// What a screen says of its data, and how a value and a failure read. What an application runs — its use
// cases, its process and the wire to its server — is the client's own door.
export {
  type Asking,
  type CollectionDefinition,
  dayTextOf,
  Decimal,
  type DecimalLike,
  defineCollection,
  defineEntity,
  defineList,
  defineMeta,
  defineRecord,
  type Entity,
  explain,
  type Failure,
  failureOf,
  type Field,
  field,
  instantTextOf,
  type ListDefinition,
  type MetaOf,
  Money,
  moneyTextOf,
  newEntityId,
  type NewRecord,
  numberTextOf,
  type Ordering,
  type RecordDefinition,
  type RecordEdit,
  type RecordOf,
  refusalOf,
  type Related,
  relatedOf,
  type ResourceRef,
  type Selection,
  type Splitting,
  startingValuesOf,
  textOf,
  WordedError,
} from "@sincpro/client-framework";
export * from "@sincpro/client-framework/react";
export * from "@sincpro/web-framework/entrypoints/records";
export * from "@sincpro/web-framework/entrypoints/views";
export * from "@sincpro/web-framework/entrypoints/workspace";
// The web's module says what its views are, and its actions what the web draws them with.
export type { RecordAction } from "@sincpro/web-framework/domains/actions/entrypoints";
export { defineAction } from "@sincpro/web-framework/domains/entities/entrypoints";
export type { ApplicationModule } from "@sincpro/web-framework/domains/workspace/entrypoints";
