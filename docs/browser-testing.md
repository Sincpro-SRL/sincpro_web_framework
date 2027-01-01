# Browser tests

`@sincpro/web-framework/testing` · [`src/domains/testing/`](../src/domains/testing) · proved in
[`tests/browser/`](../tests/browser)

## The problem

A treasurer rejects a payment. The backend's tests prove the rule; only a browser proves that the
person can do it: the button is offered, its window asks why, the record says «Rejected» after.
Written by hand, that test is mostly not about the payment. It opens a session, tags every request
so the backend knows which test it belongs to, finds a window, a text box by a name that carries
«, required», a second button. Each application writes it again, and each breaks when a text becomes
a choice.

## The concept

- **End-to-end test**, at the top of the
  [test pyramid](https://martinfowler.com/articles/practical-test-pyramid.html): few, only for what
  must never break.
- **[Page object](https://martinfowler.com/bliki/PageObject.html)**: the test says what a person does;
  one object knows how the screen is operated.
- **[User-visible locators](https://playwright.dev/docs/best-practices)**: a control is found by the
  role and the name a person reads, never by its place in the page.

## The alternatives

| Approach                              | What it costs                                                             |
| ------------------------------------- | ------------------------------------------------------------------------- |
| Playwright's locators in each test    | Every test knows how a window, a picker and a date are operated           |
| A page object written for each screen | As many classes as screens, each kept by hand                             |
| One object for any record             | Works because the framework draws every record: **this one**              |
| A story with its `play`               | The right place for a component's use case; there is no backend behind it |

## How Sincpro does it, and why

- **One object for every record.** The framework draws every entity's screen the same way, so
  `RecordOnScreen` operates any of them. The application writes no page object for a record.
- **By the words on screen.** `runAction("Reject", { Reason: "…" })` names what a person reads. A field
  is filled the same whether it is a text, a choice or a day.
- **The backend is part of the test.** `browserTest` opens a test run of the backend's
  [test environment](https://github.com/Sincpro-SRL/sincpro_framework/blob/main/docs/application_components/test-environment.md)
  and ends it. A test that passed on screen still fails when the backend found a rule broken.
- **Only the application's requests are tagged.** A third party never receives a test's identity.
- **Signing in is the application's.** It extends `Person`.

```mermaid
sequenceDiagram
  participant Test
  participant Backend as Backend's test environment
  participant Person as Person (a browser)
  Test->>Backend: start the test run, create the data
  Test->>Person: open the record, run the action
  Person->>Backend: requests, tagged with the test run
  Test->>Person: what the screen says
  Test->>Backend: what was executed, what is stored
  Backend-->>Test: the report: broken rules, unused patches
```

## An application's test

```bash
npm install --save-dev @playwright/test
```

```ts
// frontend/e2e/support/test.ts
import { browserTest, Person } from "@sincpro/web-framework/testing";

import { ShopTestEnvironment, summarizeReport } from "../clients/shop_test_environment.js";

export class ShopPerson extends Person {
  async signIn(username: string, password: string): Promise<void> {
    await this.page.goto("/sign-in");
    await this.page.getByRole("textbox", { name: "User" }).fill(username);
    await this.page.getByRole("textbox", { name: "Password" }).fill(password);
    await this.page.getByRole("button", { name: "Sign in" }).click();
    await this.page.waitForURL("**/admin");
  }
}

export const test = browserTest({
  web: "web", // the process that serves it
  createEnvironment: (system) =>
    new ShopTestEnvironment({ address: system.testEnvironment("shop") }),
  summarizeReport,
  workspacePath: "/admin",
  person: ShopPerson,
});
```

```ts
// frontend/e2e/payments/rejecting_a_payment.spec.ts
test("a rejected payment says why", async ({ environment, openBrowser }) => {
  const created = await environment.data.populate(new PendingPaymentDataset());
  const treasurer = await openBrowser("the treasurer");
  await treasurer.signIn(created.treasurer, created.password);

  const payment = await treasurer.openRecord(payments, created.payment_id);
  await payment.runAction("Reject", { Reason: "The proof cannot be read" });

  await payment.expectField("Status", "Rejected");
  expect(await environment.proxy.executions.payments.countExecutions("RejectPayment")).toBe(
    1,
  );
});
```

`payments` is the entity the generated client declares, imported from its `entities.ts`: it loads in
Node. A module with screens does not — it brings stylesheets.

How the backend and the web are started for it:
`python -m sincpro_framework.test_environment guide`.

## In parallel

Every test empties the backend it runs on, so two at a time need two of them. `run --systems 3` starts
three whole systems, and each worker takes the one of its number:

```ts
// frontend/playwright.config.ts
import { numberOfSystems } from "@sincpro/web-framework/testing";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: numberOfSystems(),
});
```

## What time it is

An invoice that falls due, a session that ends: a test says the hour instead of waiting for it, or of
writing a date near today.

```ts
test("an invoice is overdue the day after", async ({ clock, environment, openBrowser }) => {
  const created = await environment.data.populate(new PendingInvoiceDataset());
  await clock.advance(31 * 24 * 60 * 60_000);
  …
});
```

`clock` moves the backend, in every process, and every browser of the test, those opened later too: a page
reads the hour of its own machine, and would still count the days left. It needs a client generated with
sincpro_framework 3.66 or later, and its `testing` extra in the backend.

## With an agent

[Playwright's agents](https://playwright.dev/docs/test-agents) plan, write and repair tests in a real
browser. `npx playwright init-agents --loop=claude` writes them; four things make them write **these**
tests and not raw clicks:

1. **A seed that is already inside.** The agent starts where it ends:

   ```ts
   // frontend/e2e/seed.spec.ts
   test("seed", async ({ environment, openBrowser }) => {
     const created = await environment.data.populate(new PendingPaymentDataset());
     const treasurer = await openBrowser("the treasurer");
     await treasurer.signIn(created.treasurer, created.password);
   });
   ```

2. **The system up around its server.** In `.mcp.json` the command is a target of the `Makefile` that
   runs `python -m sincpro_framework.test_environment run tests.system:processes -- npx playwright
run-test-mcp-server`. It prints nothing of its own: that output is the protocol.

3. **The words of the application**, in the repository's `AGENTS.md`: a test creates its data with a
   dataset, operates a record with `openRecord` and `runAction`, and ends with what the backend
   executed.

4. **A healer that repairs only how the screen is operated.** As Playwright writes it, it may correct
   the expected values and skip with `test.fixme()` a test it cannot pass: a bug would end as a green
   suite. Take both lines out of `.claude/agents/playwright-test-healer.md`, and write that an
   expectation is never changed: when the product no longer meets it, a person decides.

A plan and a test an agent wrote are reviewed as any other code.

## The reference

| `browserTest` option | What it is                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------ |
| `createEnvironment`  | The client generated from the backend, made once for each test                             |
| `web`                | The process of the system that serves the web; Playwright's `baseURL` when it is not given |
| `summarizeReport`    | The generated client's: the report in a few lines, attached to the test                    |
| `workspacePath`      | The page that holds the workspace, `/` by default                                          |
| `words`              | The buttons the stack draws: `ENGLISH_SCREEN_WORDS` (default), `SPANISH_SCREEN_WORDS`      |
| `person`             | The application's class, extending `Person`                                                |

| `Person`                 | What it does                                                          |
| ------------------------ | --------------------------------------------------------------------- |
| `openRecord(entity, id)` | Goes straight to a record, as a link does; answers a `RecordOnScreen` |
| `openList(entity)`       | Goes to an entity's list                                              |
| `chooseRow(text)`        | Opens a record from the list on screen, by words only its row says    |
| `expectMessage(text)`    | What the application told them, wherever it is written                |
| `record`, `page`         | The record on screen; Playwright's page, for all that is not a record |

A name that two buttons, or two rows, could be is an error that shows them: the first is never taken for the
one meant.

A row is pressed on the first of the words it was found by, never in its middle: with another font — a
CI's —, the middle of a row may be the button that copies a value.

`testSystem()` answers where each process of the worker's system is — `address(name)`,
`testEnvironment(name)` —, and `numberOfSystems()` how many there are.

| `RecordOnScreen`                                 | What it does                                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `runAction(label, answers?)`                     | Presses, answers, confirms, and waits for its window to close                                                   |
| `startAction(label)`                             | Presses and answers its `ActionWindow`: `fill`, `confirm`, `expectRefusal`, `expectClosed`, `close`             |
| `fill(values)`, `save()`                         | Writes fields by label; saves and waits until nothing is left                                                   |
| `expectField(label, value)`                      | What a field says, whole: «Paid» is not «Not paid». A part of it is asked with a `RegExp`; `""` is an empty one |
| `expectTitle(title)`                             | The record's name                                                                                               |
| `expectActionOffered` / `expectActionNotOffered` | Whether an action is there                                                                                      |

When a test fails, its report has each person's screen and what the backend did.

## What it does not do

- A date is given as a day, `2026-12-31`, and reads the same while it can be written. An instant with
  its hour is not filled by `fill`.
- Lines of a one2many, files and the search bar are operated with Playwright on `person.page`.
- It starts no process and creates no data: the backend's test environment does.
- It runs no more tests at a time than systems there are: a worker without one says so.
