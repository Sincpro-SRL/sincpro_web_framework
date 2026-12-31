"use client";

import { useWorkspaceContext, type ViewProps, type ViewSpec } from "@sincpro/web-composer";
import { sameRef } from "@sincpro/web-composer/domain";
import { usePrintTarget } from "@sincpro/web-ui";
import { type ComponentType, useEffect, useRef } from "react";

/* One per view, and not one per render: the composer keeps a view's component by its spec, so a
   new one would draw the screen again from nothing. */
const known = new WeakMap<ViewSpec, ViewSpec>();

/**
 * A view that is what Ctrl+P prints while it has the focus.
 *
 * Context: a workspace is several boxes that place and clip what they hold, and paper has none of
 * that: the browser's print took the frame and left the sheet blank. What a person wants on paper
 * is what they are working on — the record in the panel they touched last, not the list behind it
 * — whole, however far it scrolls. `UserWorkspace` does it for every view it is given; a dialog
 * over one prints itself (web-ui's).
 */
export function printed(spec: ViewSpec): ViewSpec {
  const kept = known.get(spec);
  if (kept !== undefined) return kept;
  const own: ViewSpec = Object.defineProperties({} as ViewSpec, {
    // As they are declared: `entityView`'s name is read when it is drawn, not now.
    ...Object.getOwnPropertyDescriptors(spec),
    load: {
      enumerable: true,
      value: async (): Promise<ComponentType<ViewProps>> => {
        const View = await spec.load();
        return function PrintedView(props: ViewProps) {
          return (
            <>
              <View {...props} />
              <PrintMark {...props} />
            </>
          );
        };
      },
    },
  });
  known.set(spec, own);
  return own;
}

/** Names the box the view is drawn in, from inside it: nothing around the view, which is laid
 *  out as the composer's own child. */
function PrintMark({ api }: ViewProps) {
  const mark = useRef<HTMLSpanElement>(null);
  const box = useRef<Element | null>(null);
  const { focused } = useWorkspaceContext(api);
  useEffect(() => {
    box.current = mark.current?.parentElement ?? null;
  }, []);
  usePrintTarget(box, { enabled: focused !== null && sameRef(focused, api.self) });
  return <span ref={mark} hidden />;
}
