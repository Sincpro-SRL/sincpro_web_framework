import { expect, type Locator } from "@playwright/test";

/** What a person puts in a field: a text, a number, a check, a day (`2026-12-31`). A choice is given
 *  by the word it is read by. */
export type FieldValue = string | number | boolean;

/** The values a person fills, by the label they read. */
export type FieldValues = Readonly<Record<string, FieldValue>>;

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A label alone, or with the «required» web-ui reads after it («Motivo , obligatorio»). */
const named = (label: string) => new RegExp(`^${escaped(label)}( ?[*,].*)?$`);

/**
 * The field `label` names, written or only read: its label and what is under it.
 *
 * Context: a value only read is text beside its label, with nothing that ties one to the other — web-ui
 * marks a field with `data-ui` in one of its form styles only —, so it is found by the group its label
 * and its value share (docs/ROADMAP.md).
 */
export function fieldOf(place: Locator, label: string): Locator {
  const name = place
    .page()
    .locator("label, span")
    .filter({ hasText: named(label) });
  return place.locator(".group\\/field").filter({ has: name }).first();
}

/**
 * Where a field only read says the whole of `value`, never a part of it.
 *
 * Context: whatever the form's style, web-ui draws a field's name first — with its help and its marks —
 * and its value after it: a help that reads as the value is not the value.
 */
export const saidIn = (field: Locator, value: string | RegExp): Locator =>
  field
    .locator(":scope > :not(:first-child), :scope > :not(:first-child) *")
    .and(field.page().getByText(value, { exact: true }))
    .first();

/** Type a day into the parts of a date, whatever order the locale writes them in. */
async function fillDay(field: Locator, [, year, month, day]: RegExpExecArray): Promise<void> {
  const parts = { year, month, day };
  for (const [part, value] of Object.entries(parts)) {
    const segment = field.locator(`[role="spinbutton"][data-type="${part}"]`);
    await segment.focus();
    await segment.pressSequentially(value ?? "");
  }
}

/**
 * Fill a field as a person does, whatever control it is: typed, checked, or chosen from its list.
 *
 * Context: a test that says HOW each control is operated breaks when the backend turns a text into a
 * choice. The label is what stays.
 */
export async function fillField(
  place: Locator,
  label: string,
  value: FieldValue,
): Promise<void> {
  const name = named(label);
  if (typeof value === "boolean") {
    await place.getByRole("checkbox", { name }).setChecked(value);
    return;
  }
  const text = String(value);
  const field = fieldOf(place, label);
  const typed = place.getByRole("textbox", { name });
  const searched = place.getByRole("combobox", { name });
  const listed = field.locator('button[aria-haspopup="listbox"]');
  const dated = field.locator('[role="spinbutton"][data-type="year"]');
  await expect(
    typed.or(searched).or(listed).or(dated).first(),
    `the field «${label}» is on screen, to be written`,
  ).toBeVisible();

  const day = DAY.exec(text);
  if (day !== null && (await dated.count()) > 0) return fillDay(field, day);
  if ((await typed.count()) > 0) return typed.fill(text);
  if ((await searched.count()) > 0) await searched.fill(text);
  else await listed.click();
  await place.page().getByRole("option", { name: text }).first().click();
}
