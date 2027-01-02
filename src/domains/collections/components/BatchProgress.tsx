"use client";

import { explain, refusalOf } from "@sincpro/client-framework";
import { SelectionTooLarge } from "@sincpro/client-framework/collections";
import type { BatchState } from "@sincpro/client-framework/react";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { Button, Callout, ProgressBar, RecordLink } from "@sincpro/web-ui";
import type { ReactNode } from "react";

/** What a `<BatchProgress>` takes: the batch, and how its records are named and opened. */
export type BatchProgressProps<Answer> = {
  /** Resolve a display name from the key, even when the record is off the current page. */
  labelOf?: (key: string) => ReactNode;
  /** The host decides where a failed record opens. The result remains available. */
  onOpen?: (key: string) => void;
  /** The batch it follows: `useBatch(…)`, `useBatchCommand(…)`. */
  batch: Pick<
    BatchState<Answer>,
    "isRunning" | "progress" | "answer" | "error" | "retry" | "stop" | "reset"
  >;
};

/**
 * A batch running once per record — a Command, or a change of its fields (`useBatchEdit`) —, drawn: how far it is while it runs, then what became of
 * each — «2 hechos · 1 falló», every failure named by its record and its reason, «Reintentar los
 * que fallaron». Before it starts, why it did not: too many chosen.
 *
 *     const confirm = useBatchCommand(invoices, invoice, invoice.commands.confirm);
 *     <BatchProgress batch={confirm} />
 *
 * Context: a batch's result is one outcome per record, and a person needs the ones that failed —
 * by name, with the server's reason —, not a count. web-ui draws (`ProgressBar`, `Callout`); the
 * words are the framework's copy, the reasons the server's (`refusalOf`).
 */
export function BatchProgress<Answer>({
  batch,
  labelOf,
  onOpen,
}: BatchProgressProps<Answer>) {
  const copy = frameworkCopy().batch;
  const { isRunning, progress, answer, error } = batch;

  if (isRunning && progress !== null)
    return (
      <div className="flex items-center gap-3">
        <ProgressBar
          label={copy.running}
          value={progress.settled}
          maxValue={progress.total}
          valueLabel={copy.progress(progress.settled, progress.total)}
          tone="brand"
        />
        <Button role="ghost" size="sm" onClick={batch.stop}>
          {copy.stop}
        </Button>
      </div>
    );

  if (error instanceof SelectionTooLarge)
    return (
      <Callout tone="warn" onDismiss={batch.reset}>
        {copy.tooMany(error.size, error.limit)}
      </Callout>
    );
  if (error !== null && error !== undefined) {
    const { heading, sentence } = explain(error);
    return (
      <Callout tone="bad" title={heading} onDismiss={batch.reset}>
        {sentence}
      </Callout>
    );
  }

  if (answer === undefined || answer.outcomes.length === 0) return null;
  const failures = answer.outcomes.filter((one) => one.status === "failed");
  const complete = answer.failed === 0 && answer.skipped === 0;
  const action =
    answer.skipped === 0
      ? copy.retry
      : answer.failed === 0
        ? copy.resume
        : copy.retryAndResume;
  return (
    <Callout
      tone={complete ? "good" : answer.failed > 0 && answer.done === 0 ? "bad" : "warn"}
      title={copy.outcome(answer.done, answer.failed, answer.skipped)}
      onDismiss={batch.reset}
      action={
        complete ? undefined : (
          <Button role="secondary" size="sm" onClick={() => void batch.retry()}>
            {action ?? copy.retry}
          </Button>
        )
      }
    >
      {failures.length === 0 ? null : (
        <ul className="flex flex-col gap-1">
          {failures.map((one) => (
            <li key={one.item}>
              {onOpen ? (
                <RecordLink onClick={() => onOpen(one.item)}>
                  {labelOf?.(one.item) ?? one.item}
                </RecordLink>
              ) : (
                <span className="font-medium">{labelOf?.(one.item) ?? one.item}</span>
              )}
              {onOpen ? null : " — "}
              {refusalOf(one.error)}
            </li>
          ))}
        </ul>
      )}
    </Callout>
  );
}
