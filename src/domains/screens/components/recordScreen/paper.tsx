"use client";

import { resolveParts } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { screenPart } from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { Record } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** The paper: what the screen is about. Empty, it draws the screen's default content. */
export const Paper = screenPart<{
  children?: ReactNode;
  layout?: "horizontal" | "stacked";
  width?: "reading" | "full";
  /** `false`: no index of its sections beside them — two or three cards, or two columns. */
  index?: boolean;
}>("Paper", ({ children, layout, width, index }, state) => (
  <Record.Paper
    layout={layout ?? (state.phone ? "stacked" : "horizontal")}
    width={width}
    index={index}
  >
    {resolveParts(children ?? state.paper, state)}
  </Record.Paper>
));
