"use client";

import { useLatest } from "@sincpro/web-framework/react/useLatest";
import { useEffect } from "react";

/**
 * Says, while a control is on screen, whether it shows a file that did not get there
 * (`Editing.notSent`): its record is not left behind, nor started over, without a word.
 */
export function useNotSent(is: boolean, say: ((is: boolean) => void) | undefined): void {
  const latest = useLatest(say);
  useEffect(() => {
    if (!is) return;
    latest.current?.(true);
    // Whoever it is told to by then, not the one of when it began.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    return () => latest.current?.(false);
  }, [is, latest]);
}
