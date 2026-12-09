import assert from "node:assert/strict";

import {
  entity,
  operation,
  type OperationTransport,
  TransportError,
} from "@sincpro/client-framework";
import {
  entityConversationSource,
  interactionSession,
  messageOf,
} from "@sincpro/web-framework";
import { test } from "vitest";

/**
 * Context: a record's conversation read off its entity (sincpro_framework's
 * `EntityConversation`) and an interaction driven from a screen — what goes on the wire and what
 * comes back drawn, with no screen. Each call the fake transport receives is kept, to say what
 * travelled.
 */

const of = (identity: string, role: string, query = false) =>
  operation({
    identity,
    role,
    query,
    entities: ["Order"],
    targets: { Order: "id" },
    rest: { method: query ? "GET" : "POST", path: `/${identity}` },
  });

const orders = entity("shop:order", {
  model: "Order",
  search: of("shop.QueryListOrders", "search", true),
  timeline: of("shop.QueryOrderTimeline", "timeline", true),
  post_message: of("shop.CommandPostOrderMessage", "post_message"),
  edit_message: of("shop.CommandEditOrderMessage", "edit_message"),
  change_message: of("shop.CommandChangeOrderMessage", "change_message"),
  react_to_message: of("shop.CommandReactToOrderMessage", "react_to_message"),
});

type Sent = { identity: string; input: Record<string, unknown> };

function transport(answers: Record<string, unknown> = {}): {
  operations: OperationTransport;
  sent: Sent[];
} {
  const sent: Sent[] = [];
  const operations = {
    call: async (op: { identity: string }, input: Record<string, unknown>) => {
      sent.push({ identity: op.identity, input });
      const answer = answers[op.identity];
      if (answer instanceof Error) throw answer;
      return typeof answer === "function" ? (answer as () => unknown)() : (answer ?? null);
    },
  } as unknown as OperationTransport;
  return { operations, sent };
}

/** A message as sincpro_framework's timeline answers it. */
const message = {
  id: "m2",
  author: "ana",
  author_display: "Ana",
  created_at: "2026-12-08T10:00:00Z",
  body: "<p>Pagado</p>",
  format: "html",
  internal: true,
  files: [
    {
      key: "k/1.pdf",
      name: "1.pdf",
      content_type: "application/pdf",
      size: 9,
      url: "/files/t",
    },
  ],
  reply_to: { id: "m1", author: "Luis", excerpt: "¿Pagaste?" },
  edited_at: "2026-12-08T10:05:00Z",
  deleted_at: null,
  redacted_at: null,
  pinned: true,
  reactions: [{ emoji: "👍", count: 2, by: ["ana", "luis"] }],
};

test("a message is drawn as web-ui's: by the name it was signed with, the viewer's own, its files by their links", () => {
  const drawn = messageOf(message, "ana");
  assert.equal(drawn.author, "Ana");
  assert.equal(drawn.authorId, "ana");
  assert.equal(drawn.mine, true);
  assert.equal(drawn.format, "html");
  assert.equal(drawn.internal, true);
  assert.deepEqual(drawn.files, [
    { id: "k/1.pdf", name: "1.pdf", url: "/files/t", type: "application/pdf", size: 9 },
  ]);
  assert.deepEqual(drawn.reply, { author: "Luis", excerpt: "¿Pagaste?" });
  assert.equal(drawn.pinned, true);
  assert.equal(drawn.deleted, false);
  assert.deepEqual(drawn.reactions, [{ emoji: "👍", count: 2, mine: true }]);
  assert.equal(messageOf(message, "luis").mine, false);
  assert.equal(
    messageOf({ ...message, author_display: "", format: "markdown" }, undefined).author,
    "ana",
  );
  assert.equal(
    messageOf({ ...message, redacted_at: "2026-12-09T00:00:00Z" }, "ana").deleted,
    true,
  );
});

test("an entity without a timeline has no conversation", () => {
  const plain = entity("shop:order", {
    model: "Order",
    search: of("shop.QueryListOrders", "search", true),
  });
  assert.equal(entityConversationSource(transport().operations, plain), undefined);
});

test("the timeline is read without events, a page at a time, oldest first, older by its cursor, with its topic", async () => {
  const { operations, sent } = transport({
    "shop.QueryOrderTimeline": {
      entries: [
        { id: "m2", message, viewer_can: ["pin"] },
        { id: "e1", event: { id: "e1" } },
        { id: "m1", message: { ...message, id: "m1", body: "¿Pagaste?" } },
      ],
      cursor: "m1",
      topic: "conversation:shop.Order:o1",
      position: "ev-7",
    },
  });
  const source = entityConversationSource(operations, orders, {
    viewer: "ana",
    notes: true,
    size: 2,
  })!;

  const page = await source.read("o1", {}, { signal: new AbortController().signal });
  assert.deepEqual(
    page.messages.map((one) => one.id),
    ["m1", "m2"],
  );
  assert.equal(page.older, "m1");
  assert.equal(page.notes, true);
  assert.deepEqual(page.live, { topic: "conversation:shop.Order:o1", position: "ev-7" });
  assert.deepEqual(sent[0]!.input, {
    id: "o1",
    include_events: false,
    cursor: null,
    limit: 2,
  });

  await source.read("o1", { before: "m1" }, { signal: new AbortController().signal });
  assert.equal(sent[1]!.input["cursor"], "m1");
});

test("a post names the record, its text, its note and the message it answers; each change is its own operation", async () => {
  const { operations, sent } = transport();
  const source = entityConversationSource(operations, orders, { viewer: "ana" })!;

  await source.post!("o1", {
    text: "Gracias",
    format: "plain",
    files: [],
    internal: true,
    replyTo: "m1",
    blocks: [],
  });
  const drawn = messageOf(message, "ana");
  await source.edit!("o1", drawn, "Pagado dos veces");
  await source.remove!("o1", drawn);
  await source.restore!("o1", drawn);
  await source.pin!("o1", drawn, false);
  await source.react!("o1", drawn, "👍");
  await source.react!("o1", drawn, "🎉");

  assert.deepEqual(sent[0], {
    identity: "shop.CommandPostOrderMessage",
    input: {
      id: "o1",
      body: "Gracias",
      format: "text",
      files: [],
      blocks: [],
      internal: true,
      reply_to: "m1",
    },
  });
  assert.deepEqual(sent[1], {
    identity: "shop.CommandEditOrderMessage",
    input: {
      id: "o1",
      message_id: "m2",
      body: "Pagado dos veces",
      format: "html",
      files: ["k/1.pdf"],
      blocks: [],
    },
  });
  assert.deepEqual(
    sent
      .slice(2)
      .map((one) => [
        one.identity,
        one.input["action"] ?? one.input["emoji"],
        one.input["remove"],
      ]),
    [
      ["shop.CommandChangeOrderMessage", "delete", undefined],
      ["shop.CommandChangeOrderMessage", "restore", undefined],
      ["shop.CommandChangeOrderMessage", "unpin", undefined],
      ["shop.CommandReactToOrderMessage", "👍", true],
      ["shop.CommandReactToOrderMessage", "🎉", false],
    ],
  );
});

test("a message with files and no uploads is refused before anything travels", async () => {
  const { operations, sent } = transport();
  const source = entityConversationSource(operations, orders)!;
  await assert.rejects(
    source.post!("o1", {
      text: "",
      format: "plain",
      files: [new File(["%PDF"], "1.pdf")],
      internal: false,
      blocks: [],
    }),
    /no uploads/,
  );
  assert.equal(sent.length, 0);
});

/* An interaction: a session over a generated group. */

const answer = (version: number, state: Record<string, unknown>, result: unknown = null) => ({
  id: "fila-3",
  version,
  topic: "interaction:sales.BuyTicket:9f2c:fila-3",
  state,
  result,
});

const purchase = {
  start: operation({
    identity: "sales.BuyTicketStart",
    role: "command",
    query: false,
    entities: [],
    targets: {},
  }),
  read: operation({
    identity: "sales.BuyTicketRead",
    role: "command",
    query: true,
    entities: [],
    targets: {},
  }),
  pick_seats: operation({
    identity: "sales.PickSeats",
    role: "command",
    query: false,
    entities: [],
    targets: {},
  }),
  quote: operation({
    identity: "sales.Quote",
    role: "command",
    query: true,
    entities: [],
    targets: {},
  }),
  heartbeat: operation({
    identity: "sales.BuyTicketHeartbeat",
    role: "command",
    query: false,
    entities: [],
    targets: {},
  }),
  presence: operation({
    identity: "sales.BuyTicketPresence",
    role: "command",
    query: true,
    entities: [],
    targets: {},
  }),
  list: operation({
    identity: "sales.BuyTicketList",
    role: "command",
    query: true,
    entities: [],
    targets: {},
  }),
};

test("an interaction keeps the id start answered and sends the version each write read", async () => {
  const { operations, sent } = transport({
    "sales.BuyTicketStart": answer(1, { seats: 0 }),
    "sales.PickSeats": answer(2, { seats: 2 }, "ok"),
    "sales.Quote": answer(2, { seats: 2 }, 120),
  });
  const seen: number[] = [];
  const session = interactionSession(operations, purchase, (now) =>
    seen.push(now.version ?? 0),
  );

  await assert.rejects(session.call("pick_seats", { seats: 2 }), /start or join/);
  await session.start({ id: "fila-3" });
  const picked = await session.call("pick_seats", { seats: 2 });
  await session.call("quote");

  assert.deepEqual(sent[0]!.input, { id: "fila-3" });
  assert.deepEqual(sent[1]!.input, { seats: 2, id: "fila-3", version: 1 });
  assert.deepEqual(sent[2]!.input, { id: "fila-3" });
  assert.deepEqual((picked as { result: unknown }).result, "ok");
  assert.deepEqual(session.snapshot().state, { seats: 2 });
  assert.equal(session.snapshot().topic, "interaction:sales.BuyTicket:9f2c:fila-3");
  assert.deepEqual(seen, [1, 2, 2]);
  await assert.rejects(session.call("refund" as never), /no refund/);
});

test("a write another client won reads the interaction again, then says so", async () => {
  const { operations } = transport({
    "sales.BuyTicketStart": answer(1, { seats: 0 }),
    "sales.PickSeats": new TransportError("/sales/pick-seats", 409, null),
    "sales.BuyTicketRead": answer(3, { seats: 5 }),
  });
  const session = interactionSession(operations, purchase);
  await session.start();

  await assert.rejects(session.call("pick_seats", { seats: 2 }), TransportError);
  assert.equal(session.snapshot().version, 3);
  assert.deepEqual(session.snapshot().state, { seats: 5 });
});

test("a beat says this client is here and what it is doing, adopts the state it found, and reads who else is", async () => {
  const { operations, sent } = transport({
    "sales.BuyTicketStart": answer(1, { seats: 0 }),
    "sales.BuyTicketHeartbeat": answer(4, { seats: 3 }),
    "sales.BuyTicketPresence": answer(4, { seats: 3 }, [
      { client_id: "pc", user: "ana", activity: "seats", at: "2026-12-08T10:00:00Z" },
    ]),
    "sales.BuyTicketList": { items: [{ id: "fila-3", version: 4, state: { seats: 3 } }] },
  });
  const session = interactionSession(operations, purchase);
  await session.start();

  const present = await session.beat("phone", "pay");
  assert.deepEqual(sent[1]!.input, { id: "fila-3", client_id: "phone", activity: "pay" });
  assert.deepEqual(
    present.map((one) => one.client_id),
    ["pc"],
  );
  assert.equal(session.snapshot().version, 4);
  assert.deepEqual(
    (await session.list()).map((one) => one.id),
    ["fila-3"],
  );
});
