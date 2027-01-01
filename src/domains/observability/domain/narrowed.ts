/**
 * What every reported event leaves without — the browser's (`./errors`) and the server's
 * (`./errors/server`) alike: in an ERP a request body is an invoice and a customer.
 */

/** The parts of an event the reporters narrow; the rest passes as the SDK built it. */
export type SentEvent = {
  request?: {
    url?: string;
    cookies?: unknown;
    headers?: unknown;
    data?: unknown;
    query_string?: unknown;
  };
  user?: unknown;
  [key: string]: unknown;
};

/** What an application says of its reports, from a browser and from a server alike. */
export type ReportingOptions = {
  /** `<name>:<version>` as deployed, the same text as `configureProcess({ identity })`: GlitchTip's
   *  release. */
  release?: string;
  /** `production`, `staging`… */
  environment?: string;
  /** Fraction of errors sent, 0 to 1. Default 1. */
  sampling?: number;
  /** The application's last word on an event: change it, or answer `null` to drop it. */
  beforeSend?: (event: SentEvent) => SentEvent | null;
};

/**
 * Those, as Sentry's clients take them. Every event leaves narrowed, and the application reads it
 * after that; `read` is what the client's own side adds first — the server, its frames read through
 * their source maps.
 */
export function clientOptionsOf(
  { release, environment, sampling, beforeSend }: ReportingOptions,
  read: (event: SentEvent) => SentEvent = (event) => event,
) {
  return {
    // Left out when it is not said, or empty: the client has its own way to find it.
    ...(release ? { release } : {}),
    ...(environment ? { environment } : {}),
    sampleRate: sampling,
    beforeSend: <Reported extends object>(event: Reported): Reported | null => {
      const own = narrowed(read({ ...event } as SentEvent));
      return (beforeSend ? beforeSend(own) : own) as Reported | null;
    },
  };
}

/** The person's id — what GlitchTip counts «users affected» by, and what already travels as the
 *  `user_id` tag —; nothing else of the person (email, name, IP…). */
function idOf(user: unknown): { id: string } | undefined {
  if (typeof user !== "object" || user === null || !("id" in user)) return undefined;
  const id = user.id;
  return typeof id === "string" || typeof id === "number" ? { id: String(id) } : undefined;
}

/** Every event leaves without what may carry a person's or a customer's data. */
export function narrowed(event: SentEvent): SentEvent {
  const { user, ...others } = event;
  const person = idOf(user);
  const rest: SentEvent = person === undefined ? others : { ...others, user: person };
  if (rest.request === undefined) return rest;
  const { cookies: _c, headers: _h, data: _d, query_string: _q, ...request } = rest.request;
  return {
    ...rest,
    request: { ...request, ...(request.url ? { url: request.url.split("?")[0] } : {}) },
  };
}

/** The code a server-rendering framework gave a failure — Next's `digest` — when it gave one. */
export function digestOf(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("digest" in error)) return undefined;
  const digest = error.digest;
  return typeof digest === "string" && digest !== "" ? digest : undefined;
}
