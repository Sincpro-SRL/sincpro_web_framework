import type { ErrorAbout, ErrorReporter } from "@sincpro/client-framework";
import {
  clientOptionsOf,
  digestOf,
  type ReportingOptions,
  type SentEvent,
} from "@sincpro/web-framework/errors/narrowed";

export type { SentEvent };
export { reportUncaught } from "@sincpro/web-framework/errors/uncaught";

/** Where a browser's errors are reported, and what is said of them. */
export type GlitchtipOptions = ReportingOptions & {
  /** The application's DSN. Public by nature: it ships to the browser. */
  dsn: string;
};

const WAITING_AT_MOST = 20;

/**
 * An `ErrorReporter` for the browser, built from the application's own settings: a
 * Sentry-compatible client — GlitchTip, where the backend reports too — with the application's
 * DSN.
 *
 *     // the application — domains/common/infrastructure/telemetry.ts
 *     import { glitchtipReporter } from "@sincpro/web-framework/errors";
 *     const reporter = glitchtipReporter({ dsn: settings.glitchtip, release, environment });
 *     configureProcess({ identity: { release }, tracer, reporter });   // entrypoints/main.tsx
 *
 * Context: optional on every count, like `./telemetry`: an entry of its own, `@sentry/browser`
 * an optional peer, and only a convenience — an application with its own client wraps it with
 * `sentryReporter` (`@sincpro/client-framework/sentry`), or hands any `ErrorReporter`.
 *
 * It never breaks what it serves: the SDK loads after the first render; what is reported before
 * it is there waits (a handful), and if it is not installed or fails, reports are dropped and
 * that is said once on the console. Nothing global: no `Sentry.init`, no handlers on `window` —
 * this client is the reporter's own, and only what the process decides is unexpected reaches it.
 *
 * What it sends is narrow by default, because in an ERP a request body is an invoice and a
 * customer: no breadcrumbs or default integrations, and every event leaves without cookies,
 * headers, request bodies, query strings or the user's address — of the person, only their id,
 * what GlitchTip counts «users affected» by. `beforeSend` is the
 * application's, run after that. A failure that carries a `digest` — a page that broke while
 * drawing on the server, reported by `RouteError` — is tagged with it, as the server's report of
 * it is (`./errors/server`): the two reports of one failure are found by the same tag.
 */
export function glitchtipReporter(options: GlitchtipOptions): ErrorReporter {
  let ready: ErrorReporter | null = null;
  let failed = false;
  const waiting: [unknown, ErrorAbout][] = [];

  void (async () => {
    try {
      const [sentry, { sentryReporter }] = await Promise.all([
        import("@sentry/browser"),
        import("@sincpro/client-framework/sentry"),
      ]);
      const client = new sentry.BrowserClient({
        dsn: options.dsn,
        transport: sentry.makeFetchTransport,
        stackParser: sentry.defaultStackParser,
        integrations: [],
        ...clientOptionsOf(options),
      });
      client.init();
      ready = sentryReporter({
        // Tagged with the page's `digest` — the server's report of the same failure has it.
        captureException: (error, hint) => {
          const digest = digestOf(error);
          if (digest === undefined) return client.captureException(error, hint);
          const said = hint?.captureContext;
          return client.captureException(error, {
            ...hint,
            captureContext: { ...said, tags: { ...said?.tags, digest } },
          });
        },
      });
      for (const [error, about] of waiting.splice(0)) ready.report(error, about);
    } catch (error) {
      failed = true;
      waiting.length = 0;
      console.warn(
        "@sincpro/web-framework/errors: error reporting is off — @sentry/browser did not load",
        error,
      );
    }
  })();

  return {
    report(error, about) {
      if (ready !== null) return ready.report(error, about);
      if (!failed && waiting.length < WAITING_AT_MOST) waiting.push([error, about]);
    },
  };
}
