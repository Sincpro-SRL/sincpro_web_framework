"use client";

import {
  type BatchResult,
  type Entity,
  type EntityOperations,
  keysOf,
  type RetryKeys,
  retryKeys,
  runBatch,
  type Selection,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { keyFieldOf } from "@sincpro/web-framework/core/identity";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { useFramework } from "@sincpro/web-framework/react/context";
import { useCallback, useEffect, useRef, useState } from "react";

/** The most records a batch runs on at once from a screen, unless the screen says otherwise. */
export const BATCH_LIMIT = 200;

export type BatchOptions = { limit?: number | undefined; concurrency?: number | undefined };

export type BatchState<
  R,
  B extends AnyRecord = AnyRecord,
  T extends AnyRecord = AnyRecord,
> = {
  /** Runs once per chosen record. Without a body, an empty one. */
  run: (selection: Selection<T>, body?: B) => Promise<BatchResult<string, R> | undefined>;
  /** Run failed and unstarted records — each with the key it went with, so a record
   *  the server did run after all is not run twice. */
  retry: () => Promise<BatchResult<string, R> | undefined>;
  /** What has not started does not; what runs finishes — the server may be doing it. */
  stop: () => void;
  running: boolean;
  /** How far it is while it runs. */
  progress: { settled: number; total: number } | null;
  /** One outcome per record, once it ended. */
  result: BatchResult<string, R> | null;
  /** Why it did not start: too many chosen (`SelectionTooLarge`), the keys could not be read. */
  error: unknown;
  reset: () => void;
};

/**
 * One write per record of a selection, one outcome per record: what `useBatchCommand` (a Command)
 * and `useBatchEdit` (a change of its fields) share. Internal: `send` is the write, given the
 * record's key, the body and the idempotency key it keeps while it goes unanswered. Memoise it.
 */
export function useBatch<
  R,
  B extends AnyRecord,
  T extends AnyRecord,
  O extends EntityOperations,
>(
  entity: Entity<T, O>,
  send: (key: string, body: AnyRecord, idempotencyKey: string) => Promise<R>,
  { limit = BATCH_LIMIT, concurrency = 1 }: BatchOptions = {},
): BatchState<R, B, T> {
  const { operations, metas } = useFramework();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ settled: number; total: number } | null>(null);
  const [result, setResult] = useState<BatchResult<string, R> | null>(null);
  const [error, setError] = useState<unknown>(null);
  // The answers must not land on a screen that left; the Commands themselves go on.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  /** One gesture per record, kept across a retry: what went unanswered keeps its key. */
  const gestures = useRef(new Map<string, RetryKeys>());
  const last = useRef<{ body: AnyRecord } | null>(null);
  const stopping = useRef<AbortController | null>(null);

  const execute = useCallback(
    async (keys: readonly string[], body: AnyRecord) => {
      const stopper = new AbortController();
      stopping.current = stopper;
      last.current = { body };
      setRunning(true);
      setResult(null);
      setProgress({ settled: 0, total: keys.length });
      const done = await runBatch(
        keys,
        async (key) => {
          const gesture = gestures.current.get(key) ?? retryKeys();
          gestures.current.set(key, gesture);
          try {
            const answer = await send(key, body, gesture.keyFor({ id: key, body }));
            gesture.settle(null);
            return answer;
          } catch (failure) {
            gesture.settle(failure);
            throw failure;
          }
        },
        {
          concurrency,
          // Never handed to the send: a Command sent is not taken back, only the next ones.
          signal: stopper.signal,
          onOutcome: (_, now) => {
            if (mounted.current) setProgress(now);
          },
        },
      );
      if (mounted.current) {
        setResult(done);
        setRunning(false);
      }
      return done;
    },
    [send, concurrency],
  );

  return {
    run: async (selection, body) => {
      setError(null);
      const meta = knownModelOf(metas, entity);
      let keys: readonly string[];
      try {
        keys = await keysOf(selection, {
          transport: operations,
          entity,
          identity: keyFieldOf(meta),
          limit,
        });
      } catch (failure) {
        if (mounted.current) setError(failure);
        return undefined;
      }
      return execute(keys, body ?? {});
    },
    retry: async () => {
      const remaining = (result?.outcomes ?? [])
        .filter((one) => one.status !== "done")
        .map((one) => one.item);
      if (remaining.length === 0 || last.current === null) return undefined;
      return execute(remaining, last.current.body);
    },
    stop: () => stopping.current?.abort(),
    running,
    progress,
    result,
    error,
    reset: () => {
      setResult(null);
      setError(null);
      setProgress(null);
    },
  };
}
