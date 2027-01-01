/**
 * A place in a list given as data that holds nothing: what `can(X) && { … }` gives when it does
 * not hold. A screen's links and actions take them, as React's children do, so a condition is
 * written where the item is — never as `...(can(X) ? [{ … }] : [])`.
 *
 *     links={(c) => [can(PAYMENTS) && { icon: Receipt, label: "Pagos", list: payments, where }]}
 */
export type Hole = false | null | undefined;

/** The list without its holes. */
export function filled<T>(list: readonly (T | Hole)[]): T[] {
  return list.filter((one): one is T => one !== false && one !== null && one !== undefined);
}
