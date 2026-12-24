"use client";

import type { Entity } from "@sincpro/client-framework";
import { useFramework } from "@sincpro/web-framework/react/context";
import {
  type Readings,
  useOwnReadings,
  useReadingOf,
} from "@sincpro/web-framework/react/readings";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * How a screen is read again by itself: `true` lets the person choose, starting off; an object
 * says the interval it starts with and the ones offered (`choices: []` offers none: the
 * interval is the screen's).
 */
export type AutoReload =
  | true
  | {
      /** Every how many seconds it starts reading. Without it, off until the person chooses. */
      seconds?: number | undefined;
      /** The intervals offered, in seconds. */
      choices?: readonly number[] | undefined;
    };

export type AutoReloadState = {
  /** Every how many seconds it is read; `null` = only by hand. */
  seconds: number | null;
  setSeconds: (seconds: number | null) => void;
  /** Reads what is on screen again, now. */
  reload: () => void;
  /** What it reads: hand it to a `ReadingsBoundary` around what is drawn. */
  readings: Readings;
};

/** What the change feed calls a reading asked again. No operation has this name: nothing was
 *  written, and what was read may be old. */
const RELOAD = "screens.Reload";

/** Nobody is looking, or there is no network to ask. */
const away = (): boolean =>
  document.visibilityState === "hidden" || globalThis.navigator?.onLine === false;

/**
 * Reads again what a part of the screen shows, now or every so many seconds — the state of
 * `EntityList autoReload` and `RecordScreen autoReload`, for a screen that draws its own.
 *
 *     const reloading = useAutoReload({ seconds: 30 }, { paused: dirty });
 *     <ReadingsBoundary readings={reloading.readings}>…</ReadingsBoundary>
 *     <button onClick={reloading.reload}>Reload</button>
 *
 * It says on the process's change feed that the entities on screen may have changed, which is
 * how the framework reads again after a write: the cache forgets them, a list keeps its filter
 * and its page, groups stay open, and a record being typed into keeps what was typed. A plain
 * `reload()` of one reading may be answered from the cache; this never is.
 *
 * It waits while `paused`, while nobody looks at the tab and without a network. What was due
 * meanwhile is read once, as soon as someone is back.
 */
export function useAutoReload(
  options: AutoReload | undefined,
  { paused = false, entity }: { paused?: boolean; entity?: Pick<Entity, "model"> } = {},
): AutoReloadState {
  const { changes } = useFramework();
  const readings = useOwnReadings();
  // The reading of whoever calls it happens outside the boundary it draws.
  useReadingOf(readings, entity?.model);
  const [seconds, setSeconds] = useState<number | null>(
    options === undefined || options === true ? null : (options.seconds ?? null),
  );
  const held = useRef(paused);
  held.current = paused;

  const reload = useCallback(() => {
    const entities = readings.models();
    if (entities.length > 0) changes.announce({ operation: RELOAD, entities, keys: {} });
  }, [changes, readings]);

  const on = options !== undefined;
  useEffect(() => {
    if (!on || seconds === null) return;
    let due = false;
    const read = () => {
      due = away() || held.current;
      if (!due) reload();
    };
    const back = () => {
      if (due) read();
    };
    const timer = setInterval(read, seconds * 1000);
    document.addEventListener("visibilitychange", back);
    globalThis.addEventListener("online", back);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
      globalThis.removeEventListener("online", back);
    };
  }, [on, seconds, reload]);

  return { seconds, setSeconds, reload, readings };
}
