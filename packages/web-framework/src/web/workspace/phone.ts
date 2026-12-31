"use client";

import { PHONE_WIDTH } from "@sincpro/web-composer/domain";
import { useSyncExternalStore } from "react";

/** Narrower than composer's phone (`PHONE_WIDTH`): the workspace — or a page of the
 *  application's — fills the window, so the window's width is its own. */
const PHONE = `(max-width: ${PHONE_WIDTH - 1}px)`;

export function onPhone(changed: () => void): () => void {
  if (typeof window === "undefined" || window.matchMedia === undefined)
    return () => undefined;
  const query = window.matchMedia(PHONE);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

export const isPhone = () =>
  typeof window !== "undefined" && window.matchMedia !== undefined
    ? window.matchMedia(PHONE).matches
    : false;

/** Whether the window is a phone's, redrawn when it changes; never on a server. */
export function useWindowPhone(): boolean {
  return useSyncExternalStore(onPhone, isPhone, () => false);
}
