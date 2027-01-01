"use client";

import { Menu, type MenuOption, type OpenTarget, useUiCopy } from "@sincpro/web-ui";
import {
  AppWindow,
  Eye,
  FileText,
  type LucideIcon,
  PanelRight,
  SquareArrowOutUpRight,
  SquareStack,
} from "lucide-react";

const ICON: Record<OpenTarget, LucideIcon> = {
  page: FileText,
  peek: Eye,
  modal: SquareStack,
  side: PanelRight,
  window: AppWindow,
};

/**
 * What an `<OpenInMenu>` takes: the places a record may open in, and who is told the one
 * chosen.
 */
export type OpenInMenuProps = {
  /** The places offered, in their order; none, no menu. */
  targets: readonly OpenTarget[];
  /** Told the place chosen. */
  onOpen: (to: OpenTarget) => void;
  /** Whose menu it is, for a screen reader: «Abrir en… — F-2026-0004». */
  name?: string;
};

/**
 * «Abrir en…»: a visible menu of the places a record may open, beside its name. Nothing when
 * there is one place or none — then a press is all there is. It knows no workspace: what each place
 * is, is whoever's it is told to.
 *
 *     <OpenInMenu targets={["modal", "side", "window"]} onOpen={(to) => openIn(api, ref, to)} />
 */
export function OpenInMenu({ targets, onOpen, name }: OpenInMenuProps) {
  const copy = useUiCopy().picker;
  if (targets.length === 0) return null;
  const options: MenuOption[] = targets.map((to) => ({
    id: to,
    label: copy.openIn[to],
    icon: ICON[to],
  }));
  return (
    <Menu
      label={name === undefined ? copy.openMore : `${copy.openMore} ${name}`}
      title={copy.openMore}
      groups={[{ options }]}
      onSelect={(id) => onOpen(id as OpenTarget)}
      icon={SquareArrowOutUpRight}
      iconOnly
      size="sm"
      role="ghost"
      align="end"
      width="sm"
    />
  );
}
