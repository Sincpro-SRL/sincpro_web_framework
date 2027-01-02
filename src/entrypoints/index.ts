/**
 * Public entry of @sincpro/web-framework — the web client of sincpro_framework, married to
 * `@sincpro/web-ui` (how it looks) and `@sincpro/web-composer` (where it opens).
 *
 * It draws. What it draws — a record and its draft, a list and its groups, a question that is kept —
 * is `@sincpro/client-framework`'s, the same on a phone, and is offered here too: an application of
 * the web imports from one place.
 *
 * Context: who wants only a level asks for its door — `/records`, `/views`, `/workspace` —, and this
 * one holds them all. What each domain is and what it may know are in `docs/ARCHITECTURE.md`.
 */
export * from "@sincpro/client-framework/react";
export * from "@sincpro/client-framework/records";
export * from "@sincpro/web-framework/entrypoints/records";
export * from "@sincpro/web-framework/entrypoints/views";
export * from "@sincpro/web-framework/entrypoints/workspace";
// The web's module says what its views are, and its actions what the web draws them with.
export type { RecordAction } from "@sincpro/web-framework/domains/actions/entrypoints";
export { defineAction } from "@sincpro/web-framework/domains/entities/entrypoints";
export type { ApplicationModule } from "@sincpro/web-framework/domains/workspace/entrypoints";
