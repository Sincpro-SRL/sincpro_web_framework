import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

import {
  BoundedContext,
  Command,
  configureProcess,
  servicesWith,
} from "@sincpro/client-framework";
import type { Tracer } from "@sincpro/client-framework/observability";
import { browserTracer, serverTraceOf } from "@sincpro/web-framework/telemetry";
import { afterAll, beforeAll, beforeEach, test } from "vitest";

/** A span as an OTLP/HTTP collector receives it: the ids that place it in a trace. */
type ExportedSpan = { name: string; traceId: string; spanId: string; parentSpanId?: string };
type Exported = { resourceSpans: { scopeSpans: { spans: ExportedSpan[] }[] }[] };

const TRACE = "4bf92f3577b34da6a3ce929d0e0e4736";
const RENDER = "00f067aa0ba902b7";

/** A page as the server drew it: the meta Next writes on a dynamic render. */
function page(content: string | null) {
  return {
    querySelector: (selector: string) =>
      selector === 'meta[name="traceparent"]' && content !== null
        ? { getAttribute: (name: string) => (name === "content" ? content : null) }
        : null,
    addEventListener: () => undefined,
    visibilityState: "visible",
  };
}

let server: Server;
let url: string;
const received: Exported[] = [];
const global = globalThis as { document?: unknown };

beforeAll(
  () =>
    new Promise<void>((ready) => {
      server = createServer((request, response) => {
        let body = "";
        request.on("data", (chunk: Buffer) => (body += chunk.toString()));
        request.on("end", () => {
          received.push(JSON.parse(body) as Exported);
          response.writeHead(200, { "content-type": "application/json" }).end("{}");
        });
      });
      server.listen(0, "127.0.0.1", () => {
        url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/traces`;
        ready();
      });
    }),
);
beforeEach(() => {
  received.length = 0;
});
afterAll(async () => {
  delete global.document;
  configureProcess();
  await new Promise((closed) => server.close(closed));
});

const { Feature } = servicesWith<Record<never, never>, Record<never, never>>();
class CommandReadPanel extends Command<null> {}
class ReadPanel extends Feature<CommandReadPanel, null> {
  execute(): Promise<null> {
    return Promise.resolve(null);
  }
}
const portalBoundedContext = new BoundedContext("portal");
portalBoundedContext.feature(CommandReadPanel)(ReadPanel);

/** Waits for the SDK without spending the page's trace: a probe given a parent is never a root. */
async function loaded(tracer: Tracer): Promise<void> {
  const none = { traceId: "", spanId: "", sampled: false, set: () => {}, end: () => {} };
  for (let tries = 0; tries < 200; tries += 1) {
    const probe = tracer.start("probe", { parent: none });
    probe.end("ok");
    if (probe.traceId !== "") return;
    await new Promise((later) => setTimeout(later, 10));
  }
  throw new Error("OpenTelemetry's SDK did not load");
}

async function spansOf(tracer: { flush: () => Promise<void> }): Promise<ExportedSpan[]> {
  await portalBoundedContext.execute(new CommandReadPanel());
  await portalBoundedContext.execute(new CommandReadPanel());
  await tracer.flush();
  return received
    .flatMap((sent) => sent.resourceSpans)
    .flatMap((one) => one.scopeSpans.flatMap((scope) => scope.spans))
    .filter((one) => one.name === "portal/ReadPanel");
}

test("the page's trace is read from its meta, and nothing else passes for one", () => {
  assert.deepEqual(
    (({ traceId, spanId, sampled }) => ({ traceId, spanId, sampled }))(
      serverTraceOf(page(`00-${TRACE}-${RENDER}-01`))!,
    ),
    { traceId: TRACE, spanId: RENDER, sampled: true },
  );
  assert.equal(serverTraceOf(page(`00-${TRACE}-${RENDER}-00`))?.sampled, false);
  assert.equal(serverTraceOf(page(null)), undefined);
  assert.equal(serverTraceOf(page("00-nonsense")), undefined);
  assert.equal(serverTraceOf(page(`00-${"0".repeat(32)}-${RENDER}-01`)), undefined);
  assert.equal(serverTraceOf(undefined), undefined);
});

test("with continueServerTrace, the page's first use case is a child of the server's render", async () => {
  global.document = page(`00-${TRACE}-${RENDER}-01`);
  const tracer = browserTracer({
    endpoint: url,
    service: "portal",
    continueServerTrace: true,
  });
  configureProcess({ tracer });
  await loaded(tracer);
  const [first, later] = await spansOf(tracer);
  assert.equal(first?.traceId, TRACE);
  assert.equal(first?.parentSpanId, RENDER);
  // What the person does afterwards starts a trace of its own.
  assert.notEqual(later?.traceId, TRACE);
});

test("without it — the default — the page's meta is not read", async () => {
  global.document = page(`00-${TRACE}-${RENDER}-01`);
  const tracer = browserTracer({ endpoint: url, service: "portal" });
  configureProcess({ tracer });
  await loaded(tracer);
  const [first] = await spansOf(tracer);
  assert.notEqual(first?.traceId, TRACE);
  assert.ok(first?.parentSpanId === undefined || first.parentSpanId === "");
});
