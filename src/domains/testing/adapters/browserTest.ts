import { type BrowserContext, expect, test as base, type TestInfo } from "@playwright/test";
import {
  type BackendClock,
  TestClock,
} from "@sincpro/web-framework/domains/testing/adapters/clock";
import {
  Person,
  type PersonSettings,
} from "@sincpro/web-framework/domains/testing/adapters/person";
import {
  type TestSystem,
  testSystem,
} from "@sincpro/web-framework/domains/testing/adapters/system";
import {
  ENGLISH_SCREEN_WORDS,
  type ScreenWords,
} from "@sincpro/web-framework/domains/testing/adapters/words";

/** What a test needs of the backend's report to say whether it holds. */
export type BackendReport = {
  readonly problems: readonly unknown[];
  readonly business_rule_violations: readonly unknown[];
};

/** The client sincpro_framework generates from the backend (`generate-client --language typescript`). */
export type BackendEnvironment<Report extends BackendReport = BackendReport> = {
  startTestRun(options: { holder: string }): Promise<unknown>;
  finishTestRun(): Promise<Report>;
  readonly requestHeaders: Readonly<Record<string, string>>;
  readonly clock?: BackendClock;
};

/**
 * How an application's browser tests reach its system: its test environment, its web, its
 * person.
 */
export type BrowserTestOptions<
  Environment extends BackendEnvironment,
  Report extends BackendReport = BackendReport,
  PersonType extends Person = Person,
> = {
  /** The backend's test environment, once for each test:
   *  `(system) => new ShopTestEnvironment({ address: system.testEnvironment("shop") })`. */
  createEnvironment: (system: TestSystem) => BackendEnvironment<Report> & Environment;
  /** The process of the system that serves the web: what `page.goto("/")` opens. Playwright's `baseURL`
   *  when it is not given. */
  web?: string;
  /** The report in a few lines: the generated client's `summarizeReport`. */
  summarizeReport: (report: Report) => string;
  /** The path of the page that holds the workspace; `/` by default. */
  workspacePath?: string;
  /** The words of the buttons the stack draws; English by default, `SPANISH_SCREEN_WORDS`. */
  words?: ScreenWords;
  /** The application's own person, who knows how to sign in. */
  person?: new (name: string, page: Person["page"], settings: PersonSettings) => PersonType;
};

/** What each browser test is handed. */
export type BrowserTestFixtures<Environment, PersonType> = {
  /** The backend, from zero: its data prepared, a dependency made to fail, what it did. */
  environment: Environment;
  /** What time it is, for the backend and for every browser: `await clock.travelTo(moment)`. */
  clock: TestClock;
  /** A person at a browser of their own, part of the test run: `await openBrowser("the treasurer")`. */
  openBrowser: (name: string) => Promise<PersonType>;
};

const attachJson = (testInfo: TestInfo, name: string, value: unknown) =>
  testInfo.attach(name, {
    body: JSON.stringify(value, null, 2),
    contentType: "application/json",
  });

/**
 * Playwright's `test`, with the backend's test environment and the people of the test.
 *
 *     // frontend/e2e/support/test.ts
 *     export const test = browserTest({
 *       web: "web",
 *       createEnvironment: (system) =>
 *         new ShopTestEnvironment({ address: system.testEnvironment("shop") }),
 *       summarizeReport,
 *       person: ShopPerson,
 *     });
 *
 *     // frontend/e2e/orders/rejecting_an_order.spec.ts
 *     test("a rejected order says why", async ({ environment, openBrowser }) => {
 *       const created = await environment.data.populate(new PendingOrderDataset());
 *       const treasurer = await openBrowser("the treasurer");
 *       await treasurer.signIn(created.treasurer, created.password);
 *
 *       const order = await treasurer.openRecord(orders, created.order_id);
 *       await order.runAction("Reject", { Reason: "The proof cannot be read" });
 *       await order.expectField("Status", "Rejected");
 *     });
 *
 * Context: every application wrote this again — the test run opened and ended, its identity put on
 * what the browser sends to the backend and on nothing else, the report attached, each person's screen
 * kept when it fails. The run ends whatever happens; a test that passed fails when the backend found
 * something wrong: a business rule broken, a monkey patch nobody used.
 */
export function browserTest<
  Environment extends BackendEnvironment,
  Report extends BackendReport = BackendReport,
  PersonType extends Person = Person,
>(options: BrowserTestOptions<Environment, Report, PersonType>) {
  const settings: PersonSettings = {
    workspacePath: options.workspacePath ?? "/",
    words: options.words ?? ENGLISH_SCREEN_WORDS,
  };
  const PersonOfTheApplication = (options.person ?? Person) as NonNullable<
    typeof options.person
  >;

  return base.extend<BrowserTestFixtures<Environment, PersonType>>({
    baseURL: async ({ baseURL }, provide) => {
      await provide(options.web === undefined ? baseURL : testSystem().address(options.web));
    },

    // Playwright reads which fixtures one needs from this pattern: empty, it needs none.
    // eslint-disable-next-line no-empty-pattern
    environment: async ({}, provide, testInfo) => {
      const environment = options.createEnvironment(testSystem());
      await environment.startTestRun({ holder: testInfo.titlePath.join(" › ") });
      await provide(environment);
      const report = await environment.finishTestRun();
      await testInfo.attach("what the backend did", {
        body: options.summarizeReport(report),
        contentType: "text/plain",
      });
      await attachJson(testInfo, "what the backend did, whole", report);
      // One that failed already says why.
      if (testInfo.status !== "passed") return;
      expect(report.problems, "what the backend found wrong").toEqual([]);
      expect(report.business_rule_violations, "the business rules it broke").toEqual([]);
    },

    clock: async ({ environment }, provide) => {
      await provide(new TestClock(environment.clock));
    },

    openBrowser: async ({ browser, baseURL, clock, environment }, provide, testInfo) => {
      const opened: { person: PersonType; context: BrowserContext }[] = [];
      await provide(async (name) => {
        const context = await browser.newContext();
        await clock.join(context);
        // Only what goes to the application says which test it is part of: never a third party.
        await context.route(`${baseURL ?? ""}/**`, (route) =>
          route.fallback({
            headers: { ...route.request().headers(), ...environment.requestHeaders },
          }),
        );
        const person = new PersonOfTheApplication(name, await context.newPage(), settings);
        opened.push({ person, context });
        return person;
      });
      for (const { person, context } of opened) {
        if (testInfo.status !== testInfo.expectedStatus && !person.page.isClosed())
          await testInfo.attach(`${person.name}, at ${person.page.url()}`, {
            body: await person.page.screenshot(),
            contentType: "image/png",
          });
        await context.close();
      }
    },
  });
}
