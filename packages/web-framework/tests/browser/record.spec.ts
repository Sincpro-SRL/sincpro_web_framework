import { expect } from "@playwright/test";
import {
  type BackendReport,
  browserTest,
  Person,
  SPANISH_SCREEN_WORDS,
} from "@sincpro/web-framework/testing";

import {
  CLIENTES,
  clientes,
  type Factura,
  FACTURAS,
  facturas,
} from "../../stories/support/ventas";

type RecordedReport = BackendReport & { readonly holder: string };

/** The backend's environment, kept in memory: what was asked of it. */
class RecordedEnvironment {
  readonly requestHeaders = { "x-correlation-id": "test-run-0123456789abcdef" };
  holder = "";
  isFinished = false;
  problems: string[] = [];
  now = new Date();

  /** As a generated client's: it answers what time the application believes it is. */
  readonly clock = {
    travelTo: async (moment: Date | string): Promise<Date> => (this.now = new Date(moment)),
    advance: async (milliseconds: number): Promise<Date> =>
      (this.now = new Date(this.now.getTime() + milliseconds)),
  };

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

test("a field says the whole value, not a part of it", async ({ openBrowser }) => {
  const accountant = await openBrowser("the accountant");
  await accountant.openList(clientes);
  const client = await accountant.chooseRow("Agroindustrial Chiquitano");
  await client.expectField("NIT", "1020335676"); // only read: no control
  await client.expectField("NIT", /^1020/);
  const { city } = CLIENTES.find(({ name }) => name === "Agroindustrial Chiquitano")!;
  await client.expectField("Ciudad", city);

  // A value that reads as its label is a value; a help that reads as one is not.
  await client.page.getByText("1020335676", { exact: true }).evaluate((value) => {
    const help = document.createElement("p");
    help.textContent = "the help";
    value.closest(".group\\/field")!.firstElementChild!.append(help);
    value.textContent = "NIT";
  });
  await client.expectField("NIT", "NIT");

  const isSaid = ([label, value]: [string, string]) =>
    client.expectField(label, value).then(
      () => true,
      () => false,
    );
  const notSaid: [string, string][] = [
    ["Ciudad", city.slice(1)], // «Paid» is not what «Not paid» says
    ["Ciudad", "Ciudad"], // nor is the label of the field
    ["NIT", "the help"],
    ["NIT", ""],
  ];
  expect(await Promise.all(notSaid.map(isSaid))).toEqual([false, false, false, false]);
});

test("an action that two buttons could be is not guessed", async ({ openBrowser }) => {
  const accountant = await openBrowser("the accountant");
  const invoice = await accountant.openRecord(facturas, DRAFT);
  await invoice.expectActionOffered("Observar");
  await accountant.page.evaluate(() => {
    const another = document.createElement("button");
    another.textContent = "Observar…";
    document.body.append(another);
  });
  await expect(invoice.startAction("Observar")).rejects.toThrow(/resolved to 2 elements/);
});

test("the application and every browser are at the moment the test says", async ({
  clock,
  environment,
  openBrowser,
}) => {
  const year = (person: Person) => person.page.evaluate(() => new Date().getFullYear());
  const [before, moment] = [new Date(), new Date("2031-12-31T23:50:00-04:00")];
  const first = await openBrowser("the first");
  await first.openList(facturas);

  await clock.travelTo(moment);
  expect(environment.now).toEqual(moment);
  expect(await year(first)).toBe(2031);
  await clock.advance(20 * 60_000);
  expect(await year(first)).toBe(2032);

  const second = await openBrowser("the second"); // opened later, the same hour
  await second.openList(facturas);
  expect(await year(second)).toBe(2032);
  expect(new Date().getFullYear()).toBe(before.getFullYear());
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

test("a row chosen by the words of several cells opens, whatever lies in its middle", async ({
  openBrowser,
}) => {
  const accountant = await openBrowser("the accountant");
  await accountant.openList(clientes);
  const row = accountant.page
    .getByRole("row")
    .filter({ hasText: "Agroindustrial Chiquitano" });
  // What another font does to the columns: the row's middle is the button that copies a value.
  await row.getByRole("button", { name: "Copiar «NIT»" }).evaluate((button) => {
    const { left, top, width, height } = button.closest("tr")!.getBoundingClientRect();
    const size = button.getBoundingClientRect();
    button.style.position = "fixed";
    button.style.left = `${left + (width - size.width) / 2}px`;
    button.style.top = `${top + (height - size.height) / 2}px`;
  });

  const client = await accountant.chooseRow(/C-005.*Agroindustrial Chiquitano/);

  await client.expectTitle("Agroindustrial Chiquitano");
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
