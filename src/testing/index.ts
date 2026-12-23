/**
 * Browser tests of an application on this stack, with Playwright: the backend from zero, each person at
 * a browser, a record used by the words on screen.
 *
 * Context: an entry of its own that nothing here imports. `@playwright/test` is an optional peer, and
 * nothing in it draws: it runs in Node, so it never imports React, web-ui or the composer.
 */
export {
  type BackendEnvironment,
  type BackendReport,
  browserTest,
  type BrowserTestFixtures,
  type BrowserTestOptions,
} from "@sincpro/web-framework/testing/browserTest";
export { type BackendClock, TestClock } from "@sincpro/web-framework/testing/clock";
export { type FieldValue, type FieldValues } from "@sincpro/web-framework/testing/fields";
export {
  type EntityReference,
  Person,
  type PersonSettings,
} from "@sincpro/web-framework/testing/person";
export { ActionWindow, RecordOnScreen } from "@sincpro/web-framework/testing/record";
export {
  numberOfSystems,
  type TestSystem,
  testSystem,
} from "@sincpro/web-framework/testing/system";
export {
  ENGLISH_SCREEN_WORDS,
  type ScreenWords,
  SPANISH_SCREEN_WORDS,
} from "@sincpro/web-framework/testing/words";
