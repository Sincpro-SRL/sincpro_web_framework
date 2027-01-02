"use client";

import { changeNamesOf } from "@sincpro/client-framework/contracts";
import { useGlobalContext } from "@sincpro/client-framework/react";
import {
  type Readings,
  useLatest,
  useOwnReadings,
  useReadingOf,
} from "@sincpro/client-framework/screens";
import { browserNetwork } from "@sincpro/web-framework/domains/device/entrypoints";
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
      /** Read again when the person comes back — to the tab, or to a network — after being away
       *  for a while (`ABSENCE`), with an interval or without one. */
      onReturn?: boolean | undefined;
    };

/**
 * Reading by itself, as the control beside a list draws it: every how many seconds, and how to
 * change it.
 */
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

/** How long, in milliseconds, someone must have been away for their return to read again: a
 *  glance at another tab changes nothing worth asking for. */
const ABSENCE = 5_000;

const network = browserNetwork();

/** Nobody is looking, or there is no network to ask. */
const away = (): boolean =>
  document.visibilityState === "hidden" || !network.read().connected;

/**
 * Reads again what a part of the screen shows, now or every so many seconds — the state of
 * `CollectionList autoReload` and `RecordScreen autoReload`, for a screen that draws its own.
 *
 *     const reloading = useAutoReload({ seconds: 30 }, { paused: dirty });
 *     <ReadingsBoundary readings={reloading.readings}>…</ReadingsBoundary>
 *     <button onClick={reloading.reload}>Reload</button>
 *
 * It says on the process's change feed that what is on screen may have changed, which is
 * how it is read again after a write: the cache forgets them, a list keeps its filter
 * and its page, groups stay open, and a record being typed into keeps what was typed. A plain
 * `reload()` of one reading may be answered from the cache; this never is.
 *
 * It waits while `paused`, while nobody looks at the tab and without a network. What was due
 * meanwhile is read once, as soon as someone is back and nothing holds it.
 *
 * With `onReturn` it needs no interval: it asks nothing while the person works, and reads once when
 * they come back — what an administration wants, where a minute's clock on every screen of every
 * person is a request nobody looks at. Around a whole application, one hook reads what is on
 * screen, whatever it is:
 *
 *     const reloading = useAutoReload({ onReturn: true });
 *     <ReadingsBoundary readings={reloading.readings}>{children}</ReadingsBoundary>
 */
export function useAutoReload(
  options: AutoReload | undefined,
  {
    paused = false,
    of,
  }: {
    paused?: boolean;
    /** What the one that calls it reads: its collection, or its record. */
    of?: Parameters<typeof changeNamesOf>[0] | undefined;
  } = {},
): AutoReloadState {
  const { changes } = useGlobalContext();
  const readings = useOwnReadings();
  // The reading of whoever calls it happens outside the boundary it draws.
  useReadingOf(readings, of && changeNamesOf(of));
  const [seconds, setSeconds] = useState<number | null>(
    options === undefined || options === true ? null : (options.seconds ?? null),
  );
  const held = useLatest(paused);
  /** Something should have been read and could not be. */
  const due = useRef(false);

  const reload = useCallback(() => {
    const entities = readings.names();
    if (entities.length > 0) changes.announce({ operation: RELOAD, entities, keys: {} });
  }, [changes, readings]);

  const on = options !== undefined;
  const onReturn = typeof options === "object" && options.onReturn === true;
  useEffect(() => {
    if (!on || (seconds === null && !onReturn)) return;
    due.current = false;
    let awaySince = away() ? Date.now() : null;
    const read = () => {
      due.current = away() || held.current;
      if (!due.current) reload();
    };
    const moved = () => {
      if (away()) {
        awaySince ??= Date.now();
        return;
      }
      const returned = onReturn && awaySince !== null && Date.now() - awaySince >= ABSENCE;
      awaySince = null;
      if (due.current || returned) read();
    };
    const timer = seconds === null ? undefined : setInterval(read, seconds * 1000);
    document.addEventListener("visibilitychange", moved);
    const unwatch = network.watch(moved);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", moved);
      unwatch();
    };
  }, [on, onReturn, seconds, reload, held]);

  // What a pause held is read when it ends: without an interval no tick would come for it.
  useEffect(() => {
    if (paused || !due.current || away()) return;
    due.current = false;
    reload();
  }, [paused, reload]);

  return { seconds, setSeconds, reload, readings };
}
