/**
 * Levels 1 and 4: a value, and the data it is part of — many (`CollectionList`), one (`RecordForm`,
 * `RecordField`), what is chosen from (`RecordPicker`) and what is done with them (`Action`) —, a board
 * and a process. Each is handed a collection or a record of `@sincpro/client-framework/react`
 * (`useCollection`, `useRecord`), whoever answers it: none of them knows an entity, opens a window nor
 * asks for a workspace.
 */
// What its pieces are handed: a component of the application that draws one says it in its properties.
export type { Collection, RecordReading } from "@sincpro/client-framework/react";
export * from "@sincpro/web-framework/domains/actions/entrypoints";
export * from "@sincpro/web-framework/domains/boards/entrypoints";
export * from "@sincpro/web-framework/domains/collections/entrypoints";
export * from "@sincpro/web-framework/domains/common/entrypoints";
export * from "@sincpro/web-framework/domains/device/entrypoints";
export * from "@sincpro/web-framework/domains/fields/entrypoints";
export * from "@sincpro/web-framework/domains/interactions/entrypoints";
export * from "@sincpro/web-framework/domains/records/entrypoints";
export * from "@sincpro/web-framework/domains/relations/entrypoints";
