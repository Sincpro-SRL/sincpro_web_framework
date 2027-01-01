import { expect, type Locator, type Page, test } from "@playwright/test";
import {
  fieldOf,
  type FieldValues,
  fillField,
  saidIn,
} from "@sincpro/web-framework/domains/testing/adapters/fields";
import type { ScreenWords } from "@sincpro/web-framework/domains/testing/adapters/words";

/** The window of an action: what it asks, what it would do, or why it was refused. */
export class ActionWindow {
  constructor(
    readonly window: Locator,
    private readonly words: ScreenWords,
  ) {}

  /** Answer what it asks, by label. */
  async fill(answers: FieldValues): Promise<void> {
    for (const [label, value] of Object.entries(answers))
      await fillField(this.window, label, value);
  }

  /** Send it. It is over when `expectClosed` holds, or refused when `expectRefusal` does. */
  async confirm(): Promise<void> {
    const { confirm, proceed } = this.words;
    await this.window
      .getByRole("button", { name: confirm, exact: true })
      .or(this.window.getByRole("button", { name: proceed, exact: true }))
      .click();
  }

  /** The backend refused it, and the window says so. */
  async expectRefusal(text: string | RegExp): Promise<void> {
    await expect(this.window).toContainText(text);
  }

  async expectClosed(): Promise<void> {
    await expect(this.window).toBeHidden();
  }

  async close(): Promise<void> {
    await this.window.getByRole("button", { name: this.words.close, exact: true }).click();
  }
}

/** How long a field has to say what is expected of it, and how long each look at it takes. */
const FIELD_SAYS_WITHIN = 10_000;
const EACH_LOOK = 500;

/** A record on screen, read and used by the words a person reads: the label of a field, of an action. */
export class RecordOnScreen {
  constructor(
    readonly page: Page,
    private readonly words: ScreenWords,
  ) {}

  /** What the action is called; its «…» may be left out. Two on screen with that name are an error that
   *  shows both: the first one may not be the one meant. */
  private action(label: string): Locator {
    const either = label.endsWith("…") ? [label] : [label, `${label}…`];
    const [first, second] = either.map((name) =>
      this.page.getByRole("button", { name, exact: true }),
    );
    return (second === undefined ? first! : first!.or(second)).filter({ visible: true });
  }

  /** Press an action, and keep its window: to read what it says, or be refused. */
  async startAction(label: string): Promise<ActionWindow> {
    await this.action(label).click();
    return new ActionWindow(this.page.getByRole("dialog").last(), this.words);
  }

  /**
   * Do an action to the end: pressed, answered, confirmed, its window closed. One that asks nothing
   * runs on the press.
   *
   *     await order.runAction("Reject", { Reason: "The proof cannot be read" });
   */
  async runAction(label: string, answers?: FieldValues): Promise<void> {
    await test.step(`runs «${label}»`, async () => {
      if (answers === undefined) {
        await this.action(label).click();
        return;
      }
      const window = await this.startAction(label);
      await window.fill(answers);
      await window.confirm();
      await window.expectClosed();
    });
  }

  async expectActionOffered(label: string): Promise<void> {
    await expect(this.action(label)).toBeVisible();
  }

  async expectActionNotOffered(label: string): Promise<void> {
    await expect(this.action(label)).toBeHidden();
  }

  /** Write fields, by label, without saving. */
  async fill(values: FieldValues): Promise<void> {
    for (const [label, value] of Object.entries(values))
      await fillField(this.page.locator("body"), label, value);
  }

  /** Save what was written, and wait until nothing is left to save. */
  async save(): Promise<void> {
    await test.step("saves the record", async () => {
      const save = this.page.getByRole("button", { name: this.words.save, exact: true });
      await save.click();
      await expect(save).toBeHidden();
    });
  }

  /** What a field says, whole, whether it can be written or only read; a part of it is asked with a
   *  `RegExp`, and `""` is a field with nothing in it. A day that can be written reads as it is filled, `2026-12-31`.
   *
   *  Context: which of the two it is may change while the screen reads the record again — after an
   *  action, a draft is only read —, so each look decides anew. */
  async expectField(label: string, value: string | RegExp): Promise<void> {
    const field = fieldOf(this.page.locator("body"), label);
    const control = field.locator("input:visible, textarea:visible").first();
    await expect(async () => {
      const look = { timeout: EACH_LOOK };
      await expect(field, `the field «${label}»`).toBeVisible(look);
      if (await control.count()) await expect(control).toHaveValue(value, look);
      else
        await expect(
          saidIn(field, value === "" ? this.words.unset : value),
          `the field «${label}» says ${String(value)}: ${await field.innerText(look)}`,
        ).toBeVisible(look);
    }).toPass({ timeout: FIELD_SAYS_WITHIN });
  }

  /** The record's name, at its head. */
  async expectTitle(title: string | RegExp): Promise<void> {
    await expect(this.page.getByRole("heading", { name: title }).first()).toBeVisible();
  }
}
