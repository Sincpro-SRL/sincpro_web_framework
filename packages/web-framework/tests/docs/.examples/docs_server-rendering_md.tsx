import assert from "node:assert/strict";

import {
  BoundedContext,
  memoryTransport,
  Query,
  restOperations,
  servicesWith,
} from "@sincpro/client-framework";
import { GlobalContext, HydrationBoundary, useServiceQuery } from "@sincpro/web-framework";
import { prefetchQueries } from "@sincpro/web-framework/core";
import { renderToString } from "react-dom/server";

class QueryBalance extends Query<{ member: string; balance: string }> {
  constructor(readonly member: string) {
    super();
  }
}

const { Feature } = servicesWith<Record<never, never>>();
const members = new BoundedContext("members");
const read: string[] = [];
members.feature(QueryBalance)(
  class ReadBalance extends Feature<QueryBalance, { member: string; balance: string }> {
    async execute(command: QueryBalance) {
      read.push(command.member);
      return { member: command.member, balance: "120.00" };
    }
  },
);

function Balance({ member }: { member: string }) {
  const balance = useServiceQuery(members, new QueryBalance(member));
  return <p>{`${balance.status}:${balance.response?.balance ?? "-"}`}</p>;
}

const state = await prefetchQueries([[members, new QueryBalance("M-1")]]);

const html = renderToString(
  <GlobalContext operations={restOperations(memoryTransport({}))} language="en">
    <HydrationBoundary state={state}>
      <Balance member="M-1" />
      <Balance member="M-2" />
    </HydrationBoundary>
  </GlobalContext>,
);

assert.equal(html, "<p>ready:120.00</p><p>loading:-</p>");
assert.deepEqual(read, ["M-1"], "only the server's prefetch: rendering ran nothing");
