/**
 * The system a suite runs on, as `python -m sincpro_framework.test_environment run` declares it: where the
 * web, the backend and its test environment answer.
 *
 * Context: every test empties the backend it runs on, so two at a time need two of them. `run --systems 3`
 * starts three whole systems — a backend, a database and a web each — and each worker of Playwright takes
 * the one of its number, for as long as it runs.
 */
export type TestSystem = {
  /** Where a process answers: `address("web")`. */
  address: (process: string) => string;
  /** Where a process's test environment answers: what the generated client is given. */
  testEnvironment: (process: string) => string;
};

type Declared = Readonly<Record<string, string | undefined>>;

/** Playwright's number of the worker this runs in, from zero, given again to the one that replaces it. */
const WORKER = "TEST_PARALLEL_INDEX";

function declaredSystems(): readonly Declared[] {
  const written = process.env["SINCPRO_TEST_SYSTEMS"];
  return written === undefined ? [process.env] : (JSON.parse(written) as Declared[]);
}

/** How many systems there are: Playwright's `workers`. */
export function numberOfSystems(): number {
  return declaredSystems().length;
}

/** The system of the worker this runs in. */
export function testSystem(): TestSystem {
  const read = (kind: "ADDRESS" | "SERVICE", name: string): string => {
    const systems = declaredSystems();
    const number = Number(process.env[WORKER] ?? 0);
    const system = systems[number];
    if (system === undefined)
      throw new Error(
        `worker ${number + 1} has no system, there are ${systems.length}: ` +
          "write `workers: numberOfSystems()` in playwright.config.ts",
      );
    const variable = `SINCPRO_TEST_${kind}__${name.toUpperCase()}`;
    const value = system[variable];
    if (value === undefined || value === "")
      throw new Error(
        `${variable} is not declared: run the suite with ` +
          "`python -m sincpro_framework.test_environment run`",
      );
    return value;
  };
  return {
    address: (name) => read("ADDRESS", name),
    testEnvironment: (name) => read("SERVICE", name),
  };
}
