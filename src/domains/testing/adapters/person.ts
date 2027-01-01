import { expect, type Page, test } from "@playwright/test";
import type { Entity } from "@sincpro/client-framework/records";
import { RecordOnScreen } from "@sincpro/web-framework/domains/testing/adapters/record";
import type { ScreenWords } from "@sincpro/web-framework/domains/testing/adapters/words";

/** Where an entity's screens are: what `entity.ref(id)` answers. */
export type EntityReference = Pick<Entity<never>, "ref">;

/** What a person needs of the application to use it: where its workspace is, and its words. */
export type PersonSettings = {
  /** The path of the page that holds the workspace: `/`, `/panel`. */
  workspacePath: string;
  words: ScreenWords;
};

/**
 * One person at a browser of their own. An application adds what only it knows — how somebody signs
 * in — by extending it:
 *
 *     export class ShopPerson extends Person {
 *       async signIn(username: string, password: string) { … }
 *     }
 */
export class Person {
  /** The record on their screen. */
  readonly record: RecordOnScreen;

  constructor(
    readonly name: string,
    readonly page: Page,
    protected readonly settings: PersonSettings,
  ) {
    this.record = new RecordOnScreen(page, settings.words);
  }

  /** Go straight to a record, as a link to it does. */
  async openRecord(entity: EntityReference, id: string): Promise<RecordOnScreen> {
    await this.open(entity, id);
    return this.record;
  }

  /** Go straight to an entity's list. */
  async openList(entity: EntityReference): Promise<void> {
    await this.open(entity);
  }

  /** The workspace keeps its place in the URL: this is @sincpro/web-composer's address of a page. */
  private async open(entity: EntityReference, id?: string): Promise<void> {
    const { domain, kind } = entity.ref();
    const reference = `${domain}:${kind}${id === undefined ? "" : `/${encodeURIComponent(id)}`}`;
    await test.step(`${this.name} opens ${reference}`, async () => {
      const place = `${this.settings.workspacePath}#/w?p=${encodeURIComponent(reference)}`;
      await this.page.goto(place);
    });
  }

  /** Open a record from the list on screen, by something only its row says. */
  async chooseRow(text: string | RegExp): Promise<RecordOnScreen> {
    const row = this.page.getByRole("row").filter({ hasText: text });
    await expect(row, `one row says ${String(text)}`).toHaveCount(1);
    // Its first words, never its middle: a text that several cells make up is the whole row's, and
    // the middle of a row is any button — the one that copies a value, by the width of a font.
    await row.getByText(text).first().getByText(/\S/).first().click();
    return this.record;
  }

  /** What the application told them, wherever it is written. */
  async expectMessage(text: string | RegExp): Promise<void> {
    await expect(this.page.getByText(text).first()).toBeVisible();
  }
}
