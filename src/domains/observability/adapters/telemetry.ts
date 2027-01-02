import {
  type Attributes,
  identityOf,
  type Span,
  type Tracer,
} from "@sincpro/client-framework/observability";

/** Who sends a browser's traces, to which endpoint, and how many of them. */
export type BrowserTracerOptions = {
  /** The application's OTLP/HTTP traces endpoint (`https://collector.example.com/v1/traces`). */
  endpoint: string;
  /**
   * `<name>:<version>` as deployed — the backend's `APP_RELEASE`, the same text
   * `configureProcess({ identity })` takes. The resource's `release`, and `service.name` and
   * `service.version` read out of it with the backend's rules (`identityOf`).
   */
  release?: string;
  /** `service.name`, when it is not the release's name. One of the two is needed. */
  service?: string;
  /** `deployment.environment.name`: `production`, `staging`… */
  environment?: string;
  /** Headers the endpoint asks for. Never a secret: whatever ships to a browser is public. */
  headers?: Readonly<Record<string, string>>;
  /** Fraction of traces kept, 0 to 1. Default 1 — a backoffice is low volume; sample in the
   *  Collector, where a trace is decided whole. */
  sampling?: number;
  /** More resource attributes (`tenant.group`, …). */
  attributes?: Attributes;
  /**
   * Whether a failed use case's span carries its exception — type, message and stack — or only
   * that it failed (`error.type`, `sincpro.outcome`, an ERROR status). `false` where errors go to
   * an error tracker (`@sincpro/web-framework/errors`): the detail is there already, with the
   * trace's id, under that tool's access; copied into every span it also reaches whatever stores
   * traces, and in an ERP a failure's message can name a customer or an amount. Default `true`,
   * as client-framework's (`openTelemetryTracer`'s `recordExceptions`, 2.6+; older ignore it).
   */
  recordExceptions?: boolean;
  /**
   * The page's first use case continues the trace of the server that drew the page, when the
   * page carries it (`<meta name="traceparent" content="00-…">`, which Next writes with
   * `experimental.clientTraceMetadata`): its span is a child of the render's, one trace from the
   * request to the first read the browser made. Only the first root span — what the page did
   * while waking up —; what a person does later starts traces of its own, as OpenTelemetry's
   * document-load instrumentation does. Default `false`.
   *
   * Never on a cached page (ISR, a static export, a CDN's copy): its meta was written once, so
   * every visitor would continue the same trace, long over. Write the meta on dynamic pages only
   * (Next writes it on dynamic renders only), and leave this off where that cannot be told.
   */
  continueServerTrace?: boolean;
};

/** The W3C `traceparent` a page was drawn under, read once from its `<meta>`; `undefined` when
 *  the page carries none, or one that is not a valid sampled-or-not trace context. */
export function serverTraceOf(
  document:
    | {
        querySelector(selector: string): { getAttribute(name: string): string | null } | null;
      }
    | undefined = globalThis.document,
): Span | undefined {
  const content = document
    ?.querySelector('meta[name="traceparent"]')
    ?.getAttribute("content")
    ?.trim();
  const parts =
    content === undefined
      ? null
      : /^00-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/.exec(content);
  if (parts === null) return undefined;
  const [, traceId = "", spanId = "", flags = "00"] = parts;
  // All zeros is no trace (W3C trace-context §3.2.2.3).
  if (/^0+$/.test(traceId) || /^0+$/.test(spanId)) return undefined;
  return {
    traceId,
    spanId,
    sampled: (Number.parseInt(flags, 16) & 1) === 1,
    set: () => undefined,
    end: () => undefined,
  };
}

/** A browser's tracer, with how to send now what it still holds. */
export type BrowserTracer = Tracer & {
  /** Sends what is buffered now. Called by itself when the page is hidden or left. */
  flush: () => Promise<void>;
};

const SILENT: Span = {
  traceId: "",
  spanId: "",
  sampled: false,
  set: () => undefined,
  end: () => undefined,
};

/**
 * Who sends the traces, with sincpro_framework's keys: `service.name` and `service.version` read
 * out of the release (`sincpro-forge-web:1.4.0` → `sincpro-forge-web`, `1.4.0`), the release
 * itself, the environment and the application's own attributes.
 */
export function tracerResource(options: BrowserTracerOptions): Attributes {
  const identity = options.release ? identityOf(options.release) : undefined;
  return {
    "service.name": options.service ?? identity?.serviceName ?? "unknown_service",
    ...(identity?.serviceVersion ? { "service.version": identity.serviceVersion } : {}),
    ...(identity ? { release: identity.release } : {}),
    ...(options.environment ? { "deployment.environment.name": options.environment } : {}),
    ...options.attributes,
  };
}

/**
 * A `Tracer` for the browser, built from the application's own settings: OpenTelemetry's SDK
 * exporting OTLP/HTTP to the endpoint the application names.
 *
 *     // the application — domains/common/infrastructure/telemetry.ts
 *     import { browserTracer } from "@sincpro/web-framework/telemetry";
 *     const release = "forge-web:1.4.0";                   // the backend's APP_RELEASE
 *     const tracer = browserTracer({ endpoint: settings.otlp, release, recordExceptions: false });
 *     configureProcess({ identity: { release }, tracer, reporter });   // entrypoints/main.tsx
 *
 * Context: optional on every count. It is an entry of its own that nothing else in this package
 * imports, and its SDK (`@opentelemetry/sdk-trace`, `@opentelemetry/exporter-trace-otlp-http`,
 * `@opentelemetry/resources`, `@opentelemetry/api`) is an optional peer: an application that
 * does not import it installs nothing and ships nothing. It is also only a convenience — an
 * application that wants its own provider builds it and wraps its tracer with
 * `openTelemetryTracer` (`@sincpro/client-framework/opentelemetry`), or hands any object that
 * fulfils the `Tracer` port.
 *
 * Like sincpro_framework's optional extras, it never breaks what it serves: the SDK loads after
 * the first render (`import()`), and until it is there — or if it is not installed, or fails —
 * use cases run untraced and send no `traceparent`; a failure to load is said once on the
 * console. Nothing is registered globally: the provider is this tracer's own.
 */
export function browserTracer(options: BrowserTracerOptions): BrowserTracer {
  let ready: Tracer | null = null;
  let flush: () => Promise<void> = () => Promise.resolve();

  void (async () => {
    try {
      const [
        { TracerProvider, BatchSpanProcessor, TraceIdRatioBasedSampler, ParentBasedSampler },
        { OTLPTraceExporter },
        { resourceFromAttributes },
        { openTelemetryTracer },
      ] = await Promise.all([
        import("@opentelemetry/sdk-trace"),
        import("@opentelemetry/exporter-trace-otlp-http"),
        import("@opentelemetry/resources"),
        import("@sincpro/client-framework/opentelemetry"),
      ]);
      const exporter = new OTLPTraceExporter({
        url: options.endpoint,
        ...(options.headers ? { headers: { ...options.headers } } : {}),
      });
      const resource = tracerResource(options);
      const provider = new TracerProvider({
        resource: resourceFromAttributes(resource),
        sampler: new ParentBasedSampler({
          root: new TraceIdRatioBasedSampler(options.sampling ?? 1),
        }),
        spanProcessors: [new BatchSpanProcessor({ exporter })],
      });
      ready = openTelemetryTracer(
        provider.getTracer(String(resource["service.name"])),
        options.recordExceptions === undefined
          ? {}
          : { recordExceptions: options.recordExceptions },
      );
      flush = () => provider.forceFlush();
      // A page that is hidden may never come back: what is buffered goes now.
      const leave = () => void flush().catch(() => undefined);
      globalThis.addEventListener?.("pagehide", leave);
      globalThis.document?.addEventListener("visibilitychange", () => {
        if (globalThis.document?.visibilityState === "hidden") leave();
      });
    } catch (error) {
      console.warn(
        "@sincpro/web-framework/telemetry: tracing is off — OpenTelemetry's SDK did not load",
        error,
      );
    }
  })();

  // The server's trace, continued once: by the first root span recorded.
  let server = options.continueServerTrace === true ? serverTraceOf() : undefined;
  return {
    start: (name, startOptions) => {
      if (ready === null) return SILENT;
      if (server === undefined || startOptions.parent !== undefined)
        return ready.start(name, startOptions);
      const parent = server;
      server = undefined;
      return ready.start(name, { ...startOptions, parent });
    },
    flush: () => flush(),
  };
}
