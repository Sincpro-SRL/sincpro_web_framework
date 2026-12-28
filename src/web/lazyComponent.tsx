"use client";

import {
  type ComponentType,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useState,
  useSyncExternalStore,
} from "react";

/** A component, whatever its props: what this file draws without knowing them. */
type AnyComponent = (props: object) => ReactNode;

/** One request for a component's chunk: what draws it once it comes, and the module it waits for. */
type Request = { View: ComponentType<object>; module: Promise<unknown> };

/**
 * A component loaded when it is first drawn, its `Fallback` until it comes, typed as the component
 * itself.
 *
 *     const EntityList = lazyComponent(
 *       () => import("…/EntityList").then((module) => module.EntityList),
 *       ListPlace,
 *     );
 *
 * Context: two kinds of piece load late: one whose drawing needs an optional peer (a map), and one
 * that closes a circle — a list edits its cells with the record's fields, and a field's picker
 * opens a list. The second is a dependency when somebody opens it, never when the module loads.
 *
 * `React.lazy` by hand loses the component's generic, holds a piece for 300 ms after its fallback
 * even when it came in 40, and keeps a load that failed once as a failure until the page is loaded
 * again. web-ui publishes this same piece since 3.2; this copy goes the day that is the least
 * version this package asks for.
 */
export function lazyComponent<Component extends (props: never) => ReactNode>(
  load: () => Promise<Component>,
  Fallback?: (props: Parameters<Component>[0]) => ReactNode,
): Component;
export function lazyComponent(
  load: () => Promise<AnyComponent>,
  Fallback?: AnyComponent,
): AnyComponent {
  let last: Request | null = null;

  function request(): Request {
    if (last !== null) return last;
    const module = load().then((component) => ({ default: component }));
    const asked = { View: lazy(() => module), module };
    last = asked;
    module.catch(() => {
      last = null;
    });
    return asked;
  }

  return function Lazy(props) {
    const [{ View, module }] = useState(request);
    useSettled(module);
    return (
      <Suspense fallback={Fallback === undefined ? null : <Fallback {...props} />}>
        <View {...props} />
      </Suspense>
    );
  };
}

/** The modules that came, or failed to. */
const settled = new WeakSet<Promise<unknown>>();

/** Draws again the moment `module` settles: what a store says is drawn before the browser paints. */
function useSettled(module: Promise<unknown>): void {
  const subscribe = useCallback(
    (changed: () => void) => {
      let listening = true;
      const settle = () => {
        settled.add(module);
        if (listening) changed();
      };
      module.then(settle, settle);
      return () => {
        listening = false;
      };
    },
    [module],
  );
  useSyncExternalStore(
    subscribe,
    () => settled.has(module),
    () => false,
  );
}
