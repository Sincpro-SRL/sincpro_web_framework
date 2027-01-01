"use client";

import { goToField, useScreen } from "@sincpro/web-ui";
import { type RefObject, useEffect, useRef } from "react";

/**
 * A window that asks opens with the cursor in what it asks: `field` is the name its `Field` bears,
 * read once, as the window opens.
 *
 *     const asked = useCursorOnOpen<HTMLFormElement>("name");
 *     <form ref={asked}><Field name="name" label="Name">…</Field></form>
 *
 * Context: «Charge…» opened with the cursor on the window, and the amount typed went nowhere. Not on
 * a phone, where the cursor brings the keyboard over what there is to read.
 */
export function useCursorOnOpen<Around extends Element>(
  field: string | undefined,
): RefObject<Around | null> {
  const around = useRef<Around>(null);
  const isPhone = useScreen() === "phone";
  const start = useRef(isPhone ? undefined : field);
  useEffect(() => {
    if (start.current !== undefined) goToField(around.current, start.current);
  }, []);
  return around;
}
