"use client";

import type { RecordReading } from "@sincpro/client-framework/react";
import type { AnyRecord } from "@sincpro/criteria";
import type { ScreenState } from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import { useCallback, useInsertionEffect, useRef, useState } from "react";

/** Whether another record of the screen (`Aggregate`) holds unsaved work, and how each block says
 *  that its own does. */
export function useUnsavedBlocks(): [any: boolean, hold: ScreenState["holdUnsaved"]] {
  const [blocks, setBlocks] = useState<ReadonlySet<string>>(() => new Set());
  const hold = useCallback((block: string, holds: boolean) => {
    setBlocks((now) => {
      if (now.has(block) === holds) return now;
      const next = new Set(now);
      if (holds) next.add(block);
      else next.delete(block);
      return next;
    });
  }, []);
  return [blocks.size > 0, hold];
}

/**
 * The screen as it was, while its record is refused when it is read again and another one on it is
 * being typed into (`held`): replaced by the refusal, what was typed would go with it. `refused` is
 * then what the screen says over it.
 */
export function useKeptScreen<
  T extends AnyRecord,
  Screen extends { reading: RecordReading<T> },
>(now: Screen, held: boolean): { screen: Screen; refused: Screen["reading"] | undefined } {
  const last = useRef(now);
  useInsertionEffect(() => {
    if (now.reading.status === "ready") last.current = now;
  });
  if (!held || now.reading.status !== "failed") return { screen: now, refused: undefined };
  const { reading } = last.current;
  return reading.status === "ready" && reading.id === now.reading.id
    ? { screen: last.current, refused: now.reading }
    : { screen: now, refused: undefined };
}
