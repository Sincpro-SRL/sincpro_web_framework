/**
 * Hands in what is being typed where the cursor is, before it is stored.
 *
 * Context: a number, an amount or a length of time says its value when the cursor leaves it, and a
 * key that saves takes the cursor nowhere: Mod+Shift+S with the amount typed last stored the
 * expense without it, and the next one started over its box. A list being searched is left alone:
 * leaving it drops what was typed to search.
 */
export function handInTyped(): void {
  const control = document.activeElement;
  if (!(control instanceof HTMLInputElement)) return;
  if (control.getAttribute("role") === "combobox") return;
  control.blur();
  control.focus({ preventScroll: true });
}
