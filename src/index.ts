/**
 * Public entry of @sincpro/web-framework — the web client of sincpro_framework, married to
 * `@sincpro/web-ui` (how it looks) and `@sincpro/web-composer` (where it opens).
 *
 * It draws. What it draws — a record and its draft, a list and its groups, a question that is kept —
 * is `@sincpro/client-framework`'s, the same on a phone, and is offered here too: an application of
 * the web imports from one place.
 */
export * from "@sincpro/client-framework/react";
export * from "@sincpro/client-framework/records";
export * from "@sincpro/web-framework/device";
export * from "@sincpro/web-framework/web";
// The web's module says what its views are, and its actions what the web draws them with.
export {
  defineAction,
  type RecordAction,
} from "@sincpro/web-framework/web/entity/action/published";
export type { ApplicationModule } from "@sincpro/web-framework/web/workspace/applicationModules";
