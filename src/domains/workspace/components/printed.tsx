"use client";

import { useWorkspaceContext, type ViewProps, type ViewSpec } from "@sincpro/web-composer";
import { sameRef } from "@sincpro/web-composer/domain";
import { redefinedView } from "@sincpro/web-framework/domains/views/entrypoints/internal";
import { usePrintTarget } from "@sincpro/web-ui";
import { type ComponentType, useEffect, useRef } from "react";

/**
 * A view that is what Ctrl+P prints while it has the focus.
 *
 * Context: a workspace is several boxes that place and clip what they hold, and paper has none of
 * that: the browser's print took the frame and left the sheet blank. What a person wants on paper
 * is what they are working on — the record in the panel they touched last, not the list behind it
 * — whole, however far it scrolls. `useWorkspaceViews` does it for every view it is given; a dialog
 * over one prints itself (web-ui's).
 */
export function printed(spec: ViewSpec): ViewSpec {
  return redefinedView(spec, {
    load: async (): Promise<ComponentType<ViewProps>> => {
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
  });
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
