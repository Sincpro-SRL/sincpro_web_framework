import type { BoundedContext, Command } from "@sincpro/client-framework";

/** What a screen queries: a bounded context, which executes a Command and returns its Response. */
export type QueryBoundedContext = Pick<BoundedContext, "name" | "execute">;

/** The Response a Command returns: `CommandReadShowcase extends Command<ResponseShowcase>` →
 *  `ResponseShowcase`. */
export type ResponseOf<C> = C extends Command<infer R> ? R : never;

/** Responses prefetched on the server that renders a page, by query key — plain JSON, what
 *  crosses to the browser (`prefetchQueries`, `<HydrationBoundary>`). */
export type DehydratedState = Readonly<Record<string, unknown>>;

/**
 * The key of a query: its bounded context, its Command's identity and its values. Two screens
 * that execute the same Command with the same values run the same query, so they share its
 * Response; other values are another query, never shown its Response.
 *
 * Context: the Command's identity is the one its bounded context gave it when it registered it
 * (`commandName`, `<context>.<Command>`), the same on the server and in the browser — the key a
 * prefetched Response is found by. Its values are its own fields as JSON, in the order its
 * constructor writes them: a Command that reads carries values (ids, a page, a text), never a file.
 */
export function queryKeyOf(
  boundedContext: QueryBoundedContext,
  command: Command<unknown>,
): string {
  const type = Object.getPrototypeOf(command)?.constructor as
    { commandName?: unknown; name?: string } | undefined;
  const identity =
    typeof type?.commandName === "string" ? type.commandName : (type?.name ?? "Command");
  return `${boundedContext.name}|${identity}|${JSON.stringify(command)}`;
}

/** Where a query stands — `loading` until its first Response or failure. */
export type QueryState = {
  status: "loading" | "ready" | "failed";
  response: unknown;
  error: unknown;
  /** Invalidated (a write touched it, another company, `refetch`): it is fetched again. */
  stale: boolean;
};

type Entry = {
  state: QueryState;
  fetching: boolean;
  /** Invalidated while it was fetched: what arrives may predate the write. */
  invalidated: boolean;
  listeners: Set<() => void>;
};

const LOADING: QueryState = {
  status: "loading",
  response: undefined,
  error: null,
  stale: false,
};

/**
 * The cache of a provider's queries: one request for every screen that runs the same query at
 * once (deduplicated), its Response shared until it is invalidated.
 *
 * Context: an invalidated query keeps its Response on screen while it is fetched again — a
 * write, another company, `refetch()` invalidate it and the screens that show it fetch once
 * more —; a failure leaves no Response. A Response nobody shows stays cached, so coming back to
 * a screen draws it at once and fetches it again only when it is stale.
 */
export class QueryCache {
  private readonly entries = new Map<string, Entry>();

  /** Where `key` stands, or nothing when no screen ran it yet. The same object until it changes,
   *  as `useSyncExternalStore` reads it. */
  getState(key: string): QueryState | undefined {
    return this.entries.get(key)?.state;
  }

  /** `key`'s Response prefetched on the server, when the cache has nothing of it yet. */
  hydrate(key: string, response: unknown): void {
    if (this.entries.has(key)) return;
    this.entries.set(key, {
      state: { status: "ready", response, error: null, stale: false },
      fetching: false,
      invalidated: false,
      listeners: new Set(),
    });
  }

  /** A newer Response of `key` (prefetched again): it replaces the cached one, unless one is
   *  being fetched. */
  setResponse(key: string, response: unknown): void {
    const entry = this.entries.get(key);
    if (entry === undefined) return this.hydrate(key, response);
    if (entry.fetching || entry.state.response === response) return;
    this.settle(entry, { status: "ready", response, error: null, stale: false });
  }

  subscribe(key: string, listener: () => void): () => void {
    const entry = this.entryOf(key);
    entry.listeners.add(listener);
    return () => void entry.listeners.delete(listener);
  }

  /** Fetches `key` when it has no Response yet or it is stale — once, whoever else asks. */
  fetch(key: string, run: () => Promise<unknown>): void {
    const entry = this.entryOf(key);
    if (entry.fetching) return;
    if (entry.state.status !== "loading" && !entry.state.stale) return;
    entry.fetching = true;
    entry.invalidated = false;
    // Through the promise: a use case that throws before it returns is a failure like any other.
    Promise.resolve()
      .then(run)
      .then(
        (response) =>
          this.done(entry, { status: "ready", response, error: null, stale: false }),
        (error: unknown) =>
          this.done(entry, { status: "failed", response: undefined, error, stale: false }),
      );
  }

  /** `key`'s Response may be old: the screens that show it fetch it again. */
  invalidate(key: string): void {
    const entry = this.entries.get(key);
    if (entry !== undefined) this.invalidateEntry(entry);
  }

  /** Every Response may be old — another company, another session. */
  invalidateAll(): void {
    for (const entry of this.entries.values()) this.invalidateEntry(entry);
  }

  private invalidateEntry(entry: Entry): void {
    if (entry.fetching) entry.invalidated = true;
    else if (!entry.state.stale) this.settle(entry, { ...entry.state, stale: true });
  }

  private done(entry: Entry, state: QueryState): void {
    entry.fetching = false;
    // Invalidated while it was fetched: what arrived may predate the write; fetched again.
    this.settle(entry, entry.invalidated ? { ...state, stale: true } : state);
  }

  private entryOf(key: string): Entry {
    let entry = this.entries.get(key);
    if (entry === undefined) {
      entry = { state: LOADING, fetching: false, invalidated: false, listeners: new Set() };
      this.entries.set(key, entry);
    }
    return entry;
  }

  private settle(entry: Entry, state: QueryState): void {
    entry.state = state;
    for (const listener of [...entry.listeners]) listener();
  }
}
