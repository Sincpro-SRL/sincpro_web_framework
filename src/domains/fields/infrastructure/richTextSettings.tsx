"use client";

import { createContext, type ReactNode, useContext } from "react";

/** How a rich text is written and read in this application (`RichTextSettingsProvider`). */
export type RichTextSettings = {
  /** How much the editor offers: `full` (headings, quote, table — the default), `basic` (bold,
   *  italic, lists, link), `none` (the keyboard's shortcuts only). */
  toolbar?: "full" | "basic" | "none";
  /** The video hosts whose players may be added by address and are drawn when read. */
  embeds?: readonly ("youtube" | "vimeo")[];
  /**
   * The backend cleans what it stores under the rich text's policy (web-ui's
   * `sanitizeRichTextWith`, or the same allow-list): a page drawn on the server shows the HTML,
   * not only its words. A contract, not a check — never set it for HTML nobody cleaned. The
   * browser cleans it again anyway.
   */
  sanitized?: boolean;
};

const AS_IT_COMES: RichTextSettings = {};
const Settings = createContext<RichTextSettings>(AS_IT_COMES);

/**
 * How every rich text under it is written and read.
 *
 *     <RichTextSettingsProvider settings={{ toolbar: "basic", embeds: ["youtube"] }}>
 *
 * Without it, the whole toolbar and no video. Memoise the settings: another object draws again.
 */
export function RichTextSettingsProvider({
  settings,
  children,
}: {
  settings: RichTextSettings;
  children?: ReactNode;
}) {
  return <Settings.Provider value={settings}>{children}</Settings.Provider>;
}

export const useRichTextSettings = (): RichTextSettings => useContext(Settings);
