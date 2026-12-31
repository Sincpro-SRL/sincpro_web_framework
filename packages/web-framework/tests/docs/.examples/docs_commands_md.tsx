import assert from "node:assert/strict";

import { entity, operation, type OperationTransport } from "@sincpro/client-framework";
import { callFor } from "@sincpro/web-framework/core";

const issues = entity("support:issue", {
  model: "Issue",
  search: operation({
    identity: "support.list_issues",
    role: "search",
    query: true,
    entities: ["Issue"],
    targets: {},
  }),
  commands: {
    close: operation({
      identity: "support.close_issue",
      role: "command",
      query: false,
      entities: ["Issue"],
      targets: { Issue: "issue_id" },
    }),
  },
});

const sent: unknown[][] = [];
const operations: OperationTransport = {
  call: async (...args: unknown[]) => {
    sent.push(args);
    return { closed: true } as never;
  },
};

const close = issues.operations.commands.close;
const answer = await callFor(
  operations,
  issues,
  close,
  "I-7",
  { reason: "duplicate" },
  {
    idempotencyKey: "k-1",
  },
);

assert.deepEqual(answer, { closed: true });
assert.deepEqual(sent, [
  [close, { reason: "duplicate", issue_id: "I-7" }, { idempotencyKey: "k-1" }],
]);
