import { defineConfig } from "@playwright/test";

const PORT = Number(process.env["BROWSER_TEST_PORT"] ?? 6109);

/** `@sincpro/web-framework/testing`, proved on a small application (`application/`) served by Vite. */
export default defineConfig({
  testDir: ".",
  outputDir: "../../node_modules/.cache/browser-tests",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: "chrome",
    locale: "es-BO",
    timezoneId: "America/La_Paz",
  },
  webServer: {
    command: `npx vite serve tests/browser/application --config vite.config.ts --host 127.0.0.1 --port ${PORT} --strictPort`,
    cwd: "../..",
    url: `http://127.0.0.1:${PORT}`,
  },
});
