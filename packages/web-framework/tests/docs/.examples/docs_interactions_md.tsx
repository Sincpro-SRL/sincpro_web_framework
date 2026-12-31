import assert from "node:assert/strict";

import {
  type InteractionGroup,
  interactionSession,
  operation,
  type OperationTransport,
} from "@sincpro/client-framework";

const member = (name: string) =>
  operation<unknown, unknown>({
    identity: `treasury.PaymentReview.${name}`,
    role: "command",
    query: false,
    entities: [],
    targets: {},
  });
const paymentReviewInteraction: InteractionGroup = {
  start: member("start"),
  approve: member("approve"),
};

// The backend: what may be done next travels with every answer.
const server = {
  async call(called: { identity: string }) {
    const approved = called.identity.endsWith("approve");
    return {
      id: "PAY-7",
      version: approved ? 2 : 1,
      state: { status: approved ? "approved" : "open" },
      allowed: approved ? [] : ["approve"],
    };
  },
} as unknown as OperationTransport;

const review = interactionSession(server, paymentReviewInteraction);
await review.start!({ id: "PAY-7" });
assert.deepEqual(review.snapshot().allowed, ["approve"], "the button is there");
await review.approve!();
assert.deepEqual(review.snapshot().allowed, [], "and now it is not: no screen decided it");
