"use client";

import { useLatest } from "@sincpro/web-framework/react/useLatest";
import { useCallback, useEffect, useRef, useState } from "react";

/**
 * @internal — what a screen keeps of running something on a gesture: `useServiceCommand`'s state,
 * and `ServiceButton`'s, whose `run` is the app's own function.
 *
 * `run` answers what the use case answered, or `undefined` when it failed — the failure is in
 * `error`, for the screen to say (`explain`, `Refused`); it never throws at the screen. So a use
 * case that answers nothing answers `null`, never `undefined`: a `DELETE` the server answers
 * with 204 resolves `null` through the transport, and a Feature hands that on instead of typing
 * itself `void` — or «done» and «failed» look the same to the screen
 * (Sincpro-SRL/sincpro_client_framework#51).
 */
export type Running<A extends unknown[], R> = {
  run: (...args: A) => Promise<R | undefined>;
  /** A run is on its way. */
  busy: boolean;
  /** What the last run answered, until another one starts or `reset`. */
  answer: R | undefined;
  error: unknown;
  reset: () => void;
};

/** What is run: a use case reached through its bounded context. */
type Run<A extends unknown[], R> = (...args: A) => R | Promise<R>;

/**
 * @internal — runs `useCase` on a gesture and keeps its state: busy, the answer, the failure.
 *
 * Context: the span and the report are the use case's: this hook neither opens one nor reports.
 * The last run wins: an answer that arrives after a newer run started is dropped, so a slow first
 * click never overwrites the second. A run is never aborted — the server may have done it — but
 * its answer does not land on a screen that left.
 */
export function useRunning<A extends unknown[], R>(
  useCase: Run<A, R>,
): Running<A, Awaited<R>> {
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<Awaited<R> | undefined>(undefined);
  const [error, setError] = useState<unknown>(null);
  // The use case as the latest render gave it: a run started from an old callback still runs
  // the one the screen holds now (`project.scoped(…)` changed, say).
  const latest = useLatest(useCase);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  const runs = useRef(0);

  const run = useCallback(
    async (...args: A): Promise<Awaited<R> | undefined> => {
      const mine = ++runs.current;
      const current = () => mounted.current && runs.current === mine;
      setBusy(true);
      setError(null);
      try {
        const answered = await latest.current(...args);
        if (current()) setAnswer(answered);
        return answered;
      } catch (failure) {
        if (current()) {
          setAnswer(undefined);
          setError(failure);
        }
        return undefined;
      } finally {
        if (current()) setBusy(false);
      }
    },
    [latest],
  );

  const reset = useCallback(() => {
    runs.current += 1;
    setBusy(false);
    setAnswer(undefined);
    setError(null);
  }, []);

  return { run, busy, answer, error, reset };
}
