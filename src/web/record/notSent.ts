"use client";

import { useEffect, useRef } from "react";

/**
 * Says, while a control is on screen, whether it shows a file that did not get there
 * (`Editing.notSent`): its record is not left behind, nor started over, without a word.
 */
export function useNotSent(is: boolean, say: ((is: boolean) => void) | undefined): void {
  const latest = useRef(say);
  useEffect(() => {
    latest.current = say;
  });
  useEffect(() => {
    if (!is) return;
    latest.current?.(true);
    return () => latest.current?.(false);
  }, [is]);
}
