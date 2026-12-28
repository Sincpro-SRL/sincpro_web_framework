import type { BoundedContext, Change, Command } from "@sincpro/client-framework";
import { touches } from "@sincpro/web-framework/core/changes";
import { markRepeatable } from "@sincpro/web-framework/core/repeatable";

/** What a screen queries: a bounded context, which executes a Command and returns its Response. */
export type QueryBoundedContext = Pick<BoundedContext, "name" | "execute">;

/** The Response a Command returns: `CommandReadShowcase extends Command<ResponseShowcase>` →
 *  `ResponseShowcase`. */
export type ResponseOf<CommandType> =
  CommandType extends Command<infer Answer> ? Answer : never;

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
  const type = command.constructor as { commandName?: unknown; name: string };
  const identity = typeof type.commandName === "string" ? type.commandName : type.name;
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
  /** Moves on `clear()`: a Response fetched before it belongs to another session, dropped. */
  generation: number;
  listeners: Set<() => void>;
  /** The entities whose writes make its Response old (`follows`) — kept with the Response, so a
   *  write while no screen shows it still marks it stale. */
  follows: Set<string>;
};

const LOADING: QueryState = {
  status: "loading",
  response: undefined,
  error: null,
  stale: false,
};

/** How many Responses nobody shows are kept: going back to one of the last screens draws it at
 *  once, and a browser open for days does not hold every page it ever showed. */
const UNSHOWN_KEPT = 100;

/**
 * The cache of a provider's queries: one request for every screen that runs the same query at
 * once (deduplicated), its Response shared until it is invalidated.
 *
 * Context: an invalidated query keeps its Response on screen while it is fetched again — a
 * write, another company, `refetch()` invalidate it and the screens that show it fetch once
 * more —; a failure leaves no Response. A Response nobody shows stays cached, so coming back to
 * a screen draws it at once and fetches it again only when it is stale; of those, the last
 * `UNSHOWN_KEPT` left. What a query follows is
 * the cache's, not the screen's: a write to it while no screen shows it (the panel left for the
 * list where the order was approved) marks it stale all the same (`changed`).
 */
export class QueryCache {
  /** The ones nobody shows, in the order the last screen left them. */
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
      generation: 0,
      listeners: new Set(),
      follows: new Set(),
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
    return () => {
      entry.listeners.delete(listener);
      if (entry.listeners.size === 0) this.leave(key, entry);
    };
  }

  /** Fetches `key` when it has no Response yet or it is stale — once, whoever else asks. */
  fetch(key: string, run: () => Promise<unknown>): void {
    const entry = this.entryOf(key);
    if (entry.fetching) return;
    if (entry.state.status !== "loading" && !entry.state.stale) return;
    entry.fetching = true;
    entry.invalidated = false;
    const generation = entry.generation;
    // Through the promise: a use case that throws before it returns is a failure like any other.
    Promise.resolve()
      .then(run)
      .then(
        (response) =>
          this.done(entry, generation, {
            status: "ready",
            response,
            error: null,
            stale: false,
          }),
        (error: unknown) => {
          // A query reads, whatever its Command is called: asking again is safe.
          markRepeatable(error);
          this.done(entry, generation, {
            status: "failed",
            response: undefined,
            error,
            stale: false,
          });
        },
      );
  }

  /** `key`'s Response may be old: the screens that show it fetch it again. */
  invalidate(key: string): void {
    const entry = this.entries.get(key);
    if (entry !== undefined) this.invalidateEntry(entry);
  }

  /** `key`'s Response is old whenever a write touches one of `models` — from now on, whether a
   *  screen shows it or not. */
  follow(key: string, models: readonly string[]): void {
    const entry = this.entryOf(key);
    for (const model of models) entry.follows.add(model);
  }

  /** A write: every Response that follows what it touched is old, shown or not. */
  changed(change: Change): void {
    for (const entry of this.entries.values())
      for (const model of entry.follows)
        if (touches(change, { model })) {
          this.invalidateEntry(entry);
          break;
        }
  }

  /** Every Response may be old — another company: each stays on screen until its new one. */
  invalidateAll(): void {
    for (const entry of this.entries.values()) this.invalidateEntry(entry);
  }

  /**
   * Forgets every Response — another person signed in, or nobody: what the last one read is never
   * shown to the next, not even while it is fetched again. The screens on view start `loading`
   * and fetch; a Response on its way is dropped.
   */
  clear(): void {
    for (const [key, entry] of this.entries) {
      entry.generation += 1;
      if (entry.listeners.size === 0 && !entry.fetching) this.entries.delete(key);
      else this.settle(entry, { ...LOADING });
    }
  }

  /** No screen shows `key` any more: it is the last one left, and the first ones left long ago are
   *  forgotten. */
  private leave(key: string, entry: Entry): void {
    this.entries.delete(key);
    this.entries.set(key, entry);
    const unshown = [...this.entries].filter(
      ([, one]) => one.listeners.size === 0 && !one.fetching,
    );
    for (const [first] of unshown.slice(0, -UNSHOWN_KEPT)) this.entries.delete(first);
  }

  private invalidateEntry(entry: Entry): void {
    if (entry.fetching) entry.invalidated = true;
    else if (!entry.state.stale) this.settle(entry, { ...entry.state, stale: true });
  }

  private done(entry: Entry, generation: number, state: QueryState): void {
    entry.fetching = false;
    // Cleared while it was fetched: another session's Response; the screens fetch again.
    if (generation !== entry.generation) return this.settle(entry, { ...LOADING });
    // Invalidated while it was fetched: what arrived may predate the write; fetched again.
    this.settle(entry, entry.invalidated ? { ...state, stale: true } : state);
  }

  private entryOf(key: string): Entry {
    let entry = this.entries.get(key);
    if (entry === undefined) {
      entry = {
        state: LOADING,
        fetching: false,
        invalidated: false,
        generation: 0,
        listeners: new Set(),
        follows: new Set(),
      };
      this.entries.set(key, entry);
    }
    return entry;
  }

  private settle(entry: Entry, state: QueryState): void {
    entry.state = state;
    for (const listener of [...entry.listeners]) listener();
  }
}

/**
 * A query's Response in a prefetched state — what a page reads of it beside its screens: its
 * title, its description.
 *
 *     const state = await prefetchQueries([[coursesBoundedContext, new CommandReadCourse(id)]]);
 *     const course = getQueryData(state, coursesBoundedContext, new CommandReadCourse(id));
 */
export function getQueryData<CommandType extends Command<unknown>>(
  state: DehydratedState,
  boundedContext: QueryBoundedContext,
  command: CommandType,
): ResponseOf<CommandType> | undefined {
  const key = queryKeyOf(boundedContext, command);
  return Object.hasOwn(state, key) ? (state[key] as ResponseOf<CommandType>) : undefined;
}
