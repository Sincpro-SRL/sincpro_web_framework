import type { BrowserContext } from "@playwright/test";

/** The clock of a generated client: what time the application believes it is. */
export type BackendClock = {
  travelTo(moment: Date | string): Promise<Date>;
  advance(milliseconds: number): Promise<Date>;
};

/**
 * What time it is in a test: for the backend, in every process, and for every browser of the test.
 *
 *     await clock.travelTo("2027-01-31T23:50:00-04:00");
 *     await clock.advance(8 * 60 * 60_000); // the session is over
 *
 * Context: a page reads the hour of its own machine. Moved in the backend alone, an invoice is overdue
 * there while the screen still counts its days. The page's timers go on as they were: none is fired.
 */
export class TestClock {
  private readonly contexts: BrowserContext[] = [];
  /** How far from the real time the test is. */
  private offset = 0;

  constructor(private readonly backend: BackendClock | undefined) {}

  /** It is `moment`, and goes on from there until the test ends. */
  async travelTo(moment: Date | string): Promise<void> {
    await this.show(await this.ofTheBackend().travelTo(moment));
  }

  /** So many milliseconds later. */
  async advance(milliseconds: number): Promise<void> {
    await this.show(await this.ofTheBackend().advance(milliseconds));
  }

  /** A browser of the test, at its hour from now on. */
  async join(context: BrowserContext): Promise<void> {
    this.contexts.push(context);
    if (this.offset !== 0) await context.clock.setSystemTime(Date.now() + this.offset);
  }

  private ofTheBackend(): BackendClock {
    if (this.backend === undefined)
      throw new Error(
        "the backend's client has no clock: generate it again with sincpro_framework 3.66 or later",
      );
    return this.backend;
  }

  private async show(now: Date): Promise<void> {
    this.offset = now.getTime() - Date.now();
    await Promise.all(this.contexts.map((context) => context.clock.setSystemTime(now)));
  }
}
