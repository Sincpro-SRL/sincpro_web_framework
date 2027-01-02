import assert from "node:assert/strict";

import {
  BoundedContext,
  configureProcess,
  memoryTransport,
  Query,
  restOperations,
  servicesWith,
} from "@sincpro/client-framework";
import { useWrites } from "@sincpro/client-framework/screens";
import { type Change, changeFeed } from "@sincpro/client-framework/server";
import { memoryLogger } from "@sincpro/client-framework/testing";
import {
  type AutoReload,
  GlobalContext,
  ReadingsBoundary,
  useAutoReload,
  useServiceQuery,
} from "@sincpro/web-framework";
import { act, type ReactNode } from "react";
import { afterEach, beforeEach, test, vi } from "vitest";

import { restEntity } from "../../../../stories/support/entidad";
import { installDocument } from "../../../support/document";

/**
 * When a part of the screen is read again by itself: the clock, the tab and the network are the
 * test's. What it looks like is story 114.
 */
const payments = restEntity<{ id: string }>("billing:payment", { list: "/payments" });
const orders = restEntity<{ id: string }>("sales:order", { list: "/orders" });

/** The tab and the network, moved by hand. */
const place = new EventTarget();
let online = true;
function move(change: { tab?: "visible" | "hidden"; online?: boolean }) {
  if (change.tab !== undefined) {
    Object.assign(globalThis.document, { visibilityState: change.tab });
    place.dispatchEvent(new Event("visibilitychange"));
  }
  if (change.online !== undefined) {
    online = change.online;
    place.dispatchEvent(new Event(online ? "online" : "offline"));
  }
}

beforeEach(() => {
  configureProcess({ logger: { engine: memoryLogger() } });
  online = true;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  configureProcess();
});

/** What is around a screen that reads payments, and everything it said might have changed. */
async function around(options: AutoReload | undefined, content?: ReactNode) {
  const { container } = installDocument();
  const listening = {
    addEventListener: place.addEventListener.bind(place),
    removeEventListener: place.removeEventListener.bind(place),
  };
  Object.assign(globalThis.document, { visibilityState: "visible", ...listening });
  vi.stubGlobal("addEventListener", listening.addEventListener);
  vi.stubGlobal("removeEventListener", listening.removeEventListener);
  vi.stubGlobal("navigator", {
    get onLine() {
      return online;
    },
  });
  const said: Change[] = [];
  const changes = changeFeed();
  changes.follow((change) => said.push(change));
  const { createRoot } = await import("react-dom/client");
  const root = createRoot(container());
  function Payments() {
    useWrites(payments.name);
    return null;
  }
  function Screen({ paused }: { paused: boolean }) {
    const { readings } = useAutoReload(options, { paused });
    return <ReadingsBoundary readings={readings}>{content ?? <Payments />}</ReadingsBoundary>;
  }
  const operations = restOperations(memoryTransport({}));
  const show = (paused: boolean) =>
    act(async () =>
      root.render(
        <GlobalContext operations={operations} changes={changes}>
          <Screen paused={paused} />
        </GlobalContext>,
      ),
    );
  await show(false);
  return {
    said,
    pause: (paused: boolean) => show(paused),
    pass: (milliseconds: number) =>
      act(async () => void (await vi.advanceTimersByTimeAsync(milliseconds))),
    leave: () => act(async () => root.unmount()),
  };
}

test("on return, what is on screen is read once — after a while, never after a glance", async () => {
  const screen = await around({ onReturn: true });
  await screen.pass(600_000);
  assert.equal(screen.said.length, 0, "nobody left: nothing is asked while they work");

  move({ tab: "hidden" });
  await screen.pass(2_000);
  move({ tab: "visible" });
  assert.equal(screen.said.length, 0, "a glance at another tab");

  move({ tab: "hidden" });
  await screen.pass(60_000);
  assert.equal(screen.said.length, 0, "nobody is looking");
  move({ tab: "visible" });
  assert.deepEqual(
    screen.said.map((change) => change.entities),
    [[payments.name]],
  );
  await screen.leave();
  move({ tab: "hidden" });
  await vi.advanceTimersByTimeAsync(60_000);
  move({ tab: "visible" });
  assert.equal(screen.said.length, 1, "a screen that is gone reads nothing");
});

test("coming back to a network is a return too, and one return is one reading", async () => {
  const screen = await around({ onReturn: true });
  move({ online: false });
  await screen.pass(10_000);
  // The tab too: it comes back first, and there is still no network to ask.
  move({ tab: "hidden" });
  await screen.pass(10_000);
  move({ tab: "visible" });
  assert.equal(screen.said.length, 0);
  move({ online: true });
  assert.equal(screen.said.length, 1);
  await screen.leave();
});

test("a return while something is being typed waits, and is read once it is saved", async () => {
  const screen = await around({ onReturn: true });
  await screen.pause(true);
  move({ tab: "hidden" });
  await screen.pass(60_000);
  move({ tab: "visible" });
  assert.equal(screen.said.length, 0);
  await screen.pause(false);
  assert.equal(screen.said.length, 1);
  await screen.pause(true);
  await screen.pause(false);
  assert.equal(screen.said.length, 1, "nothing was due the second time");
  await screen.leave();
});

test("without `onReturn` a return reads only what the interval left due", async () => {
  const screen = await around({ seconds: 30 });
  move({ tab: "hidden" });
  await screen.pass(20_000);
  move({ tab: "visible" });
  assert.equal(screen.said.length, 0, "the interval had not passed");
  move({ tab: "hidden" });
  await screen.pass(15_000);
  move({ tab: "visible" });
  assert.equal(screen.said.length, 1, "it passed while nobody looked");
  await screen.leave();
});

test("a query of one's own use case is read again with what is around it", async () => {
  class QueryMyOrders extends Query<number> {}
  const { Feature } = servicesWith<Record<never, never>>();
  let asked = 0;
  const sales = new BoundedContext("sales");
  sales.feature(QueryMyOrders)(
    class MyOrders extends Feature<QueryMyOrders, number> {
      async execute() {
        asked += 1;
        return asked;
      }
    },
  );
  function MyOrders() {
    useServiceQuery(sales, new QueryMyOrders(), { follows: [orders] });
    return null;
  }
  const screen = await around({ onReturn: true }, <MyOrders />);
  await screen.pass(0);
  assert.equal(asked, 1);
  move({ tab: "hidden" });
  await screen.pass(60_000);
  await act(async () => move({ tab: "visible" }));
  await screen.pass(0);
  assert.equal(asked, 2);
  await screen.leave();
});
