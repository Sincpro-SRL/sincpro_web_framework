import { lazy, type ReactNode } from "react";

/**
 * A component loaded when it is first drawn, typed as the component itself.
 *
 * Context: `React.lazy` answers a component that lost its generic — `EntityList<Order>` reads as a
 * list of anything —, so every lazy piece wrote an assertion of its own beside it. It is written
 * once here. Two kinds of piece load late: one whose drawing needs an optional peer (a map), and
 * one that closes a circle — a list edits its cells with the record's fields, and a field's picker
 * opens a list. The second is a dependency when somebody opens it, never when the module loads.
 * Draw it inside a `Suspense`.
 *
 *     const EntityList = lazyComponent(() => import("…/EntityList").then((it) => it.EntityList));
 */
export function lazyComponent<Component extends (props: never) => ReactNode>(
  load: () => Promise<Component>,
): Component {
  // eslint-disable-next-line no-restricted-syntax -- `lazy` answers one without its generic
  const typed = lazy as unknown as (from: () => Promise<{ default: Component }>) => Component;
  return typed(async () => ({ default: await load() }));
}
