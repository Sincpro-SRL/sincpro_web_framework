"use client";

import type {
  AutoReload,
  AutoReloadState,
} from "@sincpro/web-framework/domains/collections/services/useAutoReload";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { ReloadControl, type ReloadControlProps } from "@sincpro/web-ui";

type Reading = {
  options: AutoReload;
  state: AutoReloadState;
  /** Something typed is not saved: reading waits, and the button says why. */
  unsaved?: boolean;
  /** It is being read now. */
  busy?: boolean;
};

/** web-ui's control from the state of a screen that reads itself again (`useAutoReload`). */
export function reloadControlOf({
  options,
  state,
  unsaved = false,
  busy = false,
}: Reading): ReloadControlProps {
  const choices = options === true ? undefined : options.choices;
  return {
    onReload: state.reload,
    seconds: state.seconds,
    onSecondsChange: choices?.length === 0 ? undefined : state.setSeconds,
    choices,
    busy,
    paused: unsaved ? frameworkCopy().autoReload.unsaved : undefined,
  };
}

/** The button and the intervals of a screen that reads itself again (`useAutoReload`), for a
 *  screen that lays itself out. A list, a record and a board draw theirs (`autoReload`). */
export function AutoReloadControl(props: Reading) {
  return <ReloadControl {...reloadControlOf(props)} />;
}
