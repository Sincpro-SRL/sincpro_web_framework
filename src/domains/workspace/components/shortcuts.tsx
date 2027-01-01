"use client";

import { useWorkspaceState, type WorkspaceStore } from "@sincpro/web-composer";
import { back, maximize, PAGE, PEEK } from "@sincpro/web-composer/domain";
import { workspaceCopy } from "@sincpro/web-framework/domains/common/entrypoints/internal";
import { KeyboardShortcuts, type ShortcutGroup } from "@sincpro/web-ui";

/**
 * «?» on any screen of the application: the keys that work there — the ones of the screen, which
 * web-ui reads from what is bound, the workspace's and the application's own (`groups`).
 *
 *     <WorkspaceShortcuts workspace={workspace} groups={[{ title: "Ventas", shortcuts }]} />
 *
 * Context: ⌘K, the way back and the panel that grows are the composer's, which listens by itself
 * and draws no list of them. Only the ones that would do something now are said: with no panel
 * open there is none to close. Going from panel to panel is left out: composer binds it to the
 * PLACE of the brackets, where a Spanish keyboard has other signs.
 *
 * `UserWorkspace` mounts it; an application with its own shell mounts it beside its `Composer`.
 */
export function WorkspaceShortcuts({
  workspace,
  groups = [],
}: {
  workspace: WorkspaceStore;
  /** The application's own, after the workspace's. */
  groups?: readonly ShortcutGroup[] | undefined;
}) {
  const copy = workspaceCopy();
  const state = useWorkspaceState(workspace);
  const { focus, maximized, panels, peekTrail } = state;
  const goesBack = back(state) !== state || (focus === PEEK && peekTrail.length > 0);
  const grows = panels.length > 0 && maximize(state, maximized ?? focus) !== state;
  const shortcuts = [
    { label: copy.palette, keys: "Mod+K" },
    ...(goesBack ? [{ label: copy.back, keys: "Alt+ArrowLeft" }] : []),
    ...(grows
      ? [
          {
            label: maximized === null ? copy.maximize : copy.restore,
            keys: "Mod+Shift+Enter",
          },
        ]
      : []),
    ...(focus === PAGE ? [] : [{ label: copy.close, keys: "Mod+Shift+Backspace" }]),
    { label: copy.print, keys: "Mod+P" },
  ];
  return <KeyboardShortcuts groups={[{ title: copy.title, shortcuts }, ...groups]} />;
}
