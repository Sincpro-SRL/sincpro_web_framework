import { expect } from "@playwright/test";
import {
  type BackendReport,
  browserTest,
  Person,
  SPANISH_SCREEN_WORDS,
} from "@sincpro/web-framework/testing";

import { clientes, type Factura, FACTURAS, facturas } from "../../stories/support/ventas";

type RecordedReport = BackendReport & { readonly holder: string };

/** The backend's environment, kept in memory: what was asked of it. */
class RecordedEnvironment {
  readonly requestHeaders = { "x-correlation-id": "test-run-0123456789abcdef" };
  holder = "";
  isFinished = false;
  problems: string[] = [];

  async startTestRun({ holder }: { holder: string }): Promise<void> {
    this.holder = holder;
  }

  async finishTestRun(): Promise<RecordedReport> {
    this.isFinished = true;
    return { problems: this.problems, business_rule_violations: [], holder: this.holder };
  }
}

/** As a generated client's: it reads more than the framework asks of a report. */
const summarizeReport = (report: RecordedReport) =>
  `${report.holder}: ${report.problems.length} problems`;

class Accountant extends Person {
  async greet(): Promise<string> {
    return `${this.name} is here`;
  }
}

const test = browserTest({
  // Given the system, as an application writes it: the environment keeps its own type.
  createEnvironment: (_system) => new RecordedEnvironment(),
  summarizeReport,
  words: SPANISH_SCREEN_WORDS,
  person: Accountant,
});

const DRAFT = numberOf("draft");

function numberOf(state: Factura["state"]): string {
  return FACTURAS.find((invoice) => invoice.state === state)!.number;
}

test("a record is opened by its entity and identity, and its fields are read", async ({
  openBrowser,
}) => {
  const accountant = await openBrowser("the accountant");
  expect(await accountant.greet()).toBe("the accountant is here");
  const invoice = await accountant.openRecord(facturas, DRAFT);
  await invoice.expectTitle(DRAFT);
  await invoice.expectField(
    "Nombre del cliente",
    FACTURAS.find((one) => one.number === DRAFT)!.customer_name,
  );

  const posted = await accountant.openRecord(facturas, numberOf("posted"));
  await posted.expectTitle(numberOf("posted"));
  await posted.expectField("Forma de pago", /Efectivo|Tarjeta/); // only read by now
});

test("a record is written by the labels a person reads, and saved", async ({
  openBrowser,
}) => {
  const accountant = await openBrowser("the accountant");
  const invoice = await accountant.openRecord(facturas, DRAFT);
  await invoice.fill({
    Nota: "Llamar antes",
    Vence: "2026-12-31",
    "Forma de pago": "Efectivo",
    Urgente: true,
  });
  await invoice.save();
  await invoice.expectField("Nota", "Llamar antes");

  await accountant.openList(facturas);
  await accountant.openRecord(facturas, DRAFT);
  await invoice.expectField("Nota", "Llamar antes");
  await invoice.expectField("Vence", "2026-12-31"); // a day is read as it was written
  await invoice.expectField("Forma de pago", "Efectivo");
});

test("a record is opened from the list, by what its row says", async ({ openBrowser }) => {
  const accountant = await openBrowser("the accountant");
  await accountant.openList(clientes);
  const client = await accountant.chooseRow("Agroindustrial Chiquitano");
  await client.expectTitle("Agroindustrial Chiquitano");
  await client.expectField("NIT", "1020335676"); // only read: no control
});

test("an action that asks is answered, and one refused says why", async ({ openBrowser }) => {
  const accountant = await openBrowser("the accountant");
  const invoice = await accountant.openRecord(facturas, DRAFT);

  const window = await invoice.startAction("Observar");
  await window.fill({ Motivo: "imposible" });
  await window.confirm();
  await window.expectRefusal("No se puede observar.");
  await window.fill({ Motivo: "falta el sello" });
  await window.confirm();
  await window.expectClosed();
  await expect(accountant.page).toHaveTitle("Observada: falta el sello");

  await invoice.runAction("Observar", { Motivo: "sin firma" });
  await expect(accountant.page).toHaveTitle("Observada: sin firma");
  await invoice.expectActionNotOffered("Borrar todo");
});

test("each request to the application carries the test run, and each person has a session", async ({
  environment,
  openBrowser,
}) => {
  expect(environment.holder).toContain("each request to the application carries");
  const [first, second] = [await openBrowser("the first"), await openBrowser("the second")];
  const request = first.page.waitForRequest((one) => one.url().includes("main.tsx"));
  await first.openList(facturas);
  expect(await (await request).headerValue("x-correlation-id")).toBe(
    environment.requestHeaders["x-correlation-id"],
  );
  expect(first.page.context()).not.toBe(second.page.context());
});

test("a test that passed fails when the backend found something wrong", async ({
  environment,
}) => {
  test.fail();
  environment.problems.push("a monkey patch was never used");
});
