import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import { defineConfig, mergeConfig } from "vitest/config";

import viteConfig from "./vite.config";

/**
 * Context: ONE runner for everything, the same as `@sincpro/web-composer`:
 *
 *   model      the plain logic — transport, model definition, hints, history — in Node, no
 *              browser, under a second
 *   storybook  every use case rendered in a real Chrome, its `play` awaited to the end and its
 *              a11y check — the story IS the test, nothing is written twice. The same tests run
 *              from Storybook's sidebar («Run tests»), so what CI checks is what you look at.
 *
 * `channel: "chrome"` uses the Chrome already installed (and on the CI runner) instead of
 * downloading one per project.
 */
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: "model",
            environment: "node",
            include: ["tests/**/*.test.{ts,tsx}"],
            // The composer imports a directory of @atlaskit/pragmatic-drag-and-drop, which Node's
            // ESM refuses when it is loaded as is; bundled by Vite, it resolves like in the browser.
            // web-ui imports its components' stylesheets (`canvas.css`), which Node cannot load:
            // bundled by Vite, a stylesheet is a module like any other.
            server: { deps: { inline: [/@sincpro\/web-composer/, /@sincpro\/web-ui/] } },
          },
        },
        {
          extends: true,
          plugins: [storybookTest({ configDir: ".storybook" })],
          test: {
            name: "storybook",
            // The time a play has, its accessibility scan included. On the CI runner a list of 64
            // rows took ten times what it takes here (1.6 s) and ran out of 15 s in three runs of
            // five. What never comes still fails in five (`asyncUtilTimeout`).
            testTimeout: 30_000,
            browser: {
              enabled: true,
              headless: true,
              provider: playwright({ launchOptions: { channel: "chrome" } }),
              instances: [{ browser: "chromium" }],
            },
          },
        },
      ],
    },
  }),
);
