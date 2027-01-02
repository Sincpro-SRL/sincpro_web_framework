import assert from "node:assert/strict";

import { CircuitOpen } from "@sincpro/client-framework/server";
import {
  BatchProgress,
  type BatchProgressProps,
  boardStateOf,
  installFrameworkCopy,
  SPANISH_FRAMEWORK_COPY,
} from "@sincpro/web-framework";
import { installCopy, SPANISH_COPY } from "@sincpro/web-ui";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "vitest";

installFrameworkCopy(SPANISH_FRAMEWORK_COPY);
installCopy(SPANISH_COPY);

/*
 * Where a failure has one line — a record of a batch, a tile of a board —, it says what happened before
 * what to do.
 */
const unavailable = new CircuitOpen("billing", 30);
const SAID = "El servicio no está disponible. Reintentá en unos minutos.";

test("a record of a batch that failed says what happened to it, and what to do", () => {
  const batch: BatchProgressProps<unknown>["batch"] = {
    isRunning: false,
    progress: null,
    error: null,
    answer: {
      outcomes: [{ item: "F-118", status: "failed", error: unavailable }],
      done: 0,
      failed: 1,
      skipped: 0,
    } as never,
    retry: () => Promise.resolve(undefined) as never,
    stop: () => undefined,
    reset: () => undefined,
  };
  const drawn = renderToStaticMarkup(<BatchProgress batch={batch} />);
  assert.match(drawn, /F-118/);
  assert.ok(drawn.includes(SAID), drawn);
});

test("so does a tile of a board that could not be read", () => {
  assert.deepEqual(boardStateOf({ status: "failed", error: unavailable }), {
    status: "failed",
    sentence: SAID,
    onRetry: undefined,
  });
});
