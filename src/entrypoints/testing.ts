/**
 * Browser tests of an application on this stack, with Playwright: the backend from zero, each person at
 * a browser, a record used by the words on screen.
 *
 * Context: an entry of its own that nothing here imports. `@playwright/test` is an optional peer, and
 * nothing in it draws: it runs in Node, so it never imports React, web-ui or the composer.
 */
export * from "@sincpro/web-framework/domains/testing/entrypoints";
