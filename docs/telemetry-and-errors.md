# Telemetry and errors

Every use case an application runs is already traced and reported by `@sincpro/client-framework`'s
process. This package brings where those signals go on the web, as optional entries loaded after
the first render: `./telemetry` (`browserTracer`, OpenTelemetry over OTLP), `./errors`
(`glitchtipReporter`, `reportUncaught`), and for a rendering server `./telemetry/server`
(`registerServerTracing`, `configureServerProcess`) and `./errors/server` (`registerServerErrors`,
`serverReporter`, `reportRequestError`). `RouteError` is the screen of a page that broke.

## The problem: «it failed for a customer» and nothing to look at

A customer reports that saving a payment «did nothing». The browser console is theirs, the server
logs say the API answered 200, and the error tracker has a minified stack (`page.js:1:4313`) with
no link to the request. A refusal («the period is closed») and a real bug land in the same
dashboard. A page that broke while rendering on the server shows Next's generic message, and its
server-side report cannot be matched to the visitor's.

## The engineering concept

- **Distributed tracing** with [OpenTelemetry](https://opentelemetry.io/docs/concepts/signals/traces/)
  and the [W3C Trace Context](https://www.w3.org/TR/trace-context/): one trace from the click to the
  database, carried in `traceparent`.
- **Error tracking** (Sentry-compatible, as GlitchTip): a failure reported once, with its release,
  its trace id and a readable stack through source maps.
- **Expected vs unexpected failures**: a refusal is an answer shown to the person; only what
  nobody expected is a fault to report.

## How the industry solves it, and the alternatives

| Approach                              | How                                                                                | Trade-off                                                 |
| ------------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `console.error` and server logs       | Each side logs its own                                                             | Free; nothing joins a click to a query                    |
| A vendor SDK everywhere (`@sentry/*`) | Auto-instrumentation of the whole app                                              | Rich; its own OpenTelemetry, its own idea of a failure    |
| Manual spans per screen               | `tracer.startSpan` where someone remembered                                        | Precise; incomplete and inconsistent                      |
| Sincpro process + optional entries    | Every use case traced and judged by the process; the web only chooses the exporter | One trace from click to database; refusals never reported |

## How Sincpro does it, and why

- **Configured once, in `main`.** `configureProcess({ identity: { release }, tracer, reporter })`;
  without them everything runs the same. The release is `<name>:<version>`, the backend's
  `APP_RELEASE`.
- **Optional and late.** The entries are optional peers loaded after the first render; nothing
  else imports them, and a browser never loads a server entry.
- **A refusal is not a fault.** A cancellation or a refusal is shown, not reported; a use case's
  failure already reported is not reported again. `reportUncaught()` adds what nobody caught.
- **One tree per request on the server.** With `oneTreePerRequest`, a request is one trace: the
  SSR framework's span, its renders, the use cases its page read and what the API did.
- **Two reports of one failure found together.** The server's report and the browser's
  `RouteError` carry the same `digest`.

```mermaid
flowchart LR
  click["click: useServiceCommand"] --> span["use case span<br/>(client-framework process)"]
  span -->|"traceparent"| api["sincpro_framework<br/>child span"]
  span --> otlp["browserTracer → OTLP"]
  span -->|"unexpected only"| gt["glitchtipReporter → GlitchTip"]
  ssr["server render<br/>registerServerTracing"] -->|"<meta name=traceparent>"| span
```

## Executable example

The resource every trace carries is read out of the release, with the keys sincpro_framework uses:

```ts runnable
import assert from "node:assert/strict";

import { tracerResource } from "@sincpro/web-framework/telemetry";

assert.deepEqual(
  tracerResource({
    endpoint: "https://otlp.example.com/v1/traces",
    release: "billing-web:1.4.0",
    environment: "production",
  }),
  {
    "service.name": "billing-web",
    "service.version": "1.4.0",
    release: "billing-web:1.4.0",
    "deployment.environment.name": "production",
  },
);
```

## Reference

### The process, configured in `main`

The application's logic lives in its services — `Feature` and `ApplicationService` of
each bounded context, set up with @sincpro/client-framework the way sincpro_framework sets one up
(its dependencies, its services, `project.Issues.close(input)`) — and a screen
only runs them. The process is where the application injects its telemetry, its error reporting
and where the context lives, once, in `main`; without them, everything runs the same:

```ts
// entrypoints/main.tsx
import { configureProcess } from "@sincpro/client-framework";
import { processContext } from "@sincpro/client-framework/context";
import { glitchtipReporter, reportUncaught } from "@sincpro/web-framework/errors"; // optional
import { browserTracer } from "@sincpro/web-framework/telemetry"; // optional

const release = "my-app:1.0.0"; // <name>:<version>, the backend's APP_RELEASE
configureProcess({
  identity: { release }, // + tenant, when the deployment serves one
  // recordExceptions: false — a failure's message and stack stay in GlitchTip, not in every span
  tracer: browserTracer({ endpoint: settings.otlp, release, recordExceptions: false }),
  reporter: glitchtipReporter({ dsn: settings.glitchtip, release }),
});
reportUncaught(); // optional: what nobody caught — a click handler, a promise nobody waited for
processContext.set({ tenant_id: session.tenant }); // every use case runs with it and sends it
```

`reportUncaught()` listens to `window`'s `error` and `unhandledrejection` and hands each to the
process's `reportError`: a cancellation or a refusal is not a fault, and a use case's failure
already reported is not reported again. Without it, only what the process decides is unexpected
reaches the reporter.

### Traced on the server

The server's use cases are traced like the browser's and their `traceparent` reaches the API —
the counterpart of `browserTracer`, in its own optional entry. The provider is registered once
per process, where the SSR framework's own spans land too; the process is configured once per
realm (Next bundles instrumentation, Server Components and server rendering apart), and never in
a browser:

```ts
// instrumentation.ts (Next) — once per process
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { registerServerTracing } = await import("@sincpro/web-framework/telemetry/server");
  const endpoint = process.env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT; // none: tracing stays off
  await registerServerTracing({
    endpoint,
    release,
    environment,
    oneTreePerRequest: true,
    recordExceptions: false, // the detail is the error tracker's
  });
}

// where the server runs use cases — once per realm; in a browser it does nothing
import { configureServerProcess } from "@sincpro/web-framework/telemetry/server";
configureServerProcess({ identity: { release } });
```

With `oneTreePerRequest`, each request is one trace: the request the SSR framework traced, its
renders, the use cases its page read and what the API did with them. It registers Node's
`AsyncLocalStorage` context manager (the optional peer `@opentelemetry/context-async-hooks`),
unless the platform registered one first, and a use case with no parent of its own starts under
the active span (client-framework's `adoptActiveSpan`). Without it — the default — each use
case's span starts a trace of its own.

`recordExceptions: false` (both tracers) keeps a failed use case's span
to what the run says — `error.type`, `sincpro.outcome`, an ERROR status — without its exception:
where errors go to an error tracker with their trace id, the message and the stack are already
there, under its access rules, and a failure's message can name a customer. Default `true`.

`registerServerTracing` also registers the W3C trace-context propagator (no baggage), unless the
platform registered one: an SSR framework reads and writes `traceparent` only through it. With it
and `oneTreePerRequest`, a request that arrives with a `traceparent` continues that trace, and
Next writes the request's own into the page (`experimental.clientTraceMetadata: ["traceparent"]`,
`<meta name="traceparent">` — on dynamic pages only: a cached page would hand every visitor one
trace).

A page drawn on the server can hand its trace to the browser: with
`browserTracer({ …, continueServerTrace: true })` the page's first use case is a child of the
render's span (`<meta name="traceparent">`), one trace from the request to the first read the
browser made; what a person does later starts traces of its own. Only on pages rendered per
request — a cached page (ISR, a static export) carries one meta for every visitor, so leave it
off where that cannot be told.

### A page that broke

A page that broke while drawing shows the route's error screen instead of the framework's generic
one: plain words, the code the server logged it with (Next's `digest`), «try again» and «home»,
reported once through the process:

```tsx
// app/(portal)/error.tsx (Next) — the boundary is the framework's, the screen this one
"use client";
import { RouteError } from "@sincpro/web-framework";
export default function PortalError({ error, reset }: { error: Error; reset: () => void }) {
  return <RouteError error={error} reset={reset} where="portal" home="/panel" />;
}
```

### What fails on the server, and readable stacks

What fails on the server reaches GlitchTip too, with its real stack — the browser only ever gets
Next's generic message and the `digest`. `./errors/server` keeps one Sentry-compatible client per
process (`@sentry/core`'s server client, not `@sentry/node`, which would set up an OpenTelemetry
of its own); a request's report carries the same `digest` the visitor sees, its route and its
trace — and the browser's report of it (`RouteError`, through `glitchtipReporter`) is tagged
with that `digest` too, so the two reports of one failure are found together:

```ts
// instrumentation.ts (Next) — once per process, and each request that failed
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { registerServerErrors } = await import("@sincpro/web-framework/errors/server");
  await registerServerErrors({ dsn: process.env.SENTRY_DSN, release, environment }); // none: off
}
export async function onRequestError(error, request, context) {
  const { reportRequestError } = await import("@sincpro/web-framework/errors/server");
  reportRequestError(error, {
    method: request.method,
    path: request.path,
    route: context.routePath,
  });
}

// where the server runs use cases: what fails unexpectedly there is reported, with its trace
import { serverReporter } from "@sincpro/web-framework/errors/server";
configureServerProcess({ identity: { release }, reporter: serverReporter() });
```

**Readable stacks.** A production stack points at built bundles (`page.js:1:4313`). On the server
nothing has to be uploaded: build the server with its source maps and run Node with its own
(`experimental.serverSourceMaps: true` in Next, `NODE_OPTIONS=--enable-source-maps`), and each
reported frame says where it was in the source (`app/cursos/page.tsx:12`) — Next prints its
stacks mapped but hands over errors whose `stack` is not, so `./errors/server` maps them itself
with `node:module`. In the browser the maps must never be served: inject debug IDs at build and
upload them to GlitchTip with its CLI, then drop them from what is deployed:

```sh
# the application's build (Next: productionBrowserSourceMaps: true)
glitchtip-cli sourcemaps inject .next/static
glitchtip-cli sourcemaps upload .next/static --release "$RELEASE"  # SENTRY_URL, SENTRY_AUTH_TOKEN, SENTRY_ORG, SENTRY_PROJECT
find .next/static -name '*.map' -delete
```

## What it does not do

- It does not choose a vendor for the application: the exporters are optional entries, and the
  process runs the same without them.
- It does not filter what a trace or a report carries: what is sent is the project's decision.
