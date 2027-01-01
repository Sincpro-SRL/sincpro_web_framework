"use client";

import { explain } from "@sincpro/client-framework/records";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/infrastructure/copy";
import { Button, Failed } from "@sincpro/web-ui";

/** What a `<Refused>` takes: what was refused, and how to ask again. */
export type RefusedProps = {
  /** What was thrown: the server's `Problem`, or anything else. */
  error: unknown;
  /** Asks again: offered when the refusal may pass. Without it, only what happened. */
  onRetry?: () => void;
};

/**
 * A failure in the application's words: the copy table's heading for its kind, what the server
 * said happened, and what to do (`explain`). Retry only when retrying can help: a «you have no
 * access» with a retry button is a button that lies.
 */
export function Refused({ error, onRetry }: RefusedProps) {
  const { heading, sentence, retryable } = explain(error);
  return (
    <Failed
      heading={heading}
      sentence={sentence}
      action={
        onRetry !== undefined && retryable ? (
          <Button size="sm" role="secondary" onClick={onRetry}>
            {frameworkCopy().failure.retry}
          </Button>
        ) : undefined
      }
    />
  );
}
