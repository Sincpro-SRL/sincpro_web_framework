import {
  type Operation,
  type OperationTransport,
  TransportError,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";

/**
 * AN INTERACTION — one process several calls build, shared by every client of its owner.
 *
 * Context: sincpro_framework's `Interaction` is one class whose state lives in the context store:
 * its methods are its operations, and a generated client groups them under the class
 * (`client.buyTicketInteraction.pick_seats`, @sincpro/client-framework ≥ 3.7). Every one answers
 * the same envelope — `{ id, version, topic, state, result }` —, a write takes the version the
 * client read, and two clients writing on one version: the second is refused (409). What every
 * screen had to carry by hand is kept here: the id `start` answered, the version each write
 * sends, the state after each answer, a conflict read again, and the heartbeat that says who
 * else is here.
 *
 *     const session = interactionSession(operations, client.buyTicketInteraction, show);
 *     await session.start({ id: "fila-3" })           opens it, or joins it when it is open
 *     await session.call("pick_seats", { seats: 2 })  the id and the version go with it
 *     await session.beat("phone-1", "seats")          who is here, and what each one is doing
 *
 * What another client wrote is told on the envelope's `topic` (sincpro_framework ≥ 3.49, a
 * `ChangeNotice` per version): a screen with notices reads again when the version it holds is
 * not the one told (`useInteraction`).
 */

/** A generated interaction: its operations by member, as the client names them. */
export type InteractionGroup = Readonly<Record<string, Operation>>;

/** What every operation of an interaction answers (`InteractionAnswer`). */
export type InteractionAnswer<S = AnyRecord, R = unknown> = {
  id: string;
  version: number;
  /** What its changes are told on (sincpro_framework ≥ 3.49). */
  topic?: string;
  state: S;
  result?: R | null;
};

/** One client still beating (`ClientPresent`). */
export type ClientPresent = { client_id: string; user: string; activity: string; at: string };

/** One open interaction of the owner, to join it (`OpenInteraction`). */
export type OpenInteraction<S = AnyRecord> = {
  id: string;
  version: number;
  state: S;
  expires_at?: string | null;
};

/** What a screen draws of an interaction: nothing until it is started or joined. */
export type InteractionSnapshot<S = AnyRecord> = {
  id: string | undefined;
  version: number | undefined;
  /** What its changes are told on — none from a server before 3.49. */
  topic: string | undefined;
  state: S | undefined;
  present: readonly ClientPresent[];
};

/** What a member takes besides what the session sends itself. */
export type MemberInput<O> =
  O extends Operation<infer I, unknown> ? Omit<I & AnyRecord, "id" | "version"> : AnyRecord;

/** What a member answers. */
export type MemberAnswer<O> = O extends Operation<unknown, infer A> ? A : unknown;

export type InteractionSession<G extends InteractionGroup, S = AnyRecord> = {
  /** What is known now. */
  snapshot: () => InteractionSnapshot<S>;
  /** Opens one — or, with the `id` of one open, joins it (`start` with a name). */
  start: (input?: AnyRecord) => Promise<InteractionAnswer<S>>;
  /** Joins the one with `id`, as it is now (`read`). */
  join: (id: string) => Promise<InteractionAnswer<S>>;
  /** Calls `member` on the one in play: a read sends its id, a write its id and the version
   *  read. Refused on a version that moved (409): read again, then the refusal is thrown. */
  call: <M extends keyof G & string>(
    member: M,
    input?: MemberInput<G[M]>,
  ) => Promise<MemberAnswer<G[M]>>;
  /** The owner's open ones, the most recently written first (`list`). */
  list: () => Promise<readonly OpenInteraction<S>[]>;
  /** Says this client is here and what it is doing (`heartbeat`, `activity`), then reads who
   *  else is (`presence`) — the state as the heartbeat found it, adopted. */
  beat: (client: string, activity?: string) => Promise<readonly ClientPresent[]>;
};

function isAnswer<S>(answer: unknown): answer is InteractionAnswer<S> {
  return (
    typeof answer === "object" &&
    answer !== null &&
    typeof (answer as AnyRecord)["id"] === "string" &&
    typeof (answer as AnyRecord)["version"] === "number" &&
    "state" in answer
  );
}

/**
 * The client side of one interaction of `group`, over `operations`; `changed` hears each new
 * snapshot — a React hook's `setState` (`useInteraction`), or anything else.
 *
 * 1. Every answer that is an interaction's envelope is adopted: its id, version and state.
 * 2. A member the group does not have is refused before anything travels (`TypeError`).
 * 3. A write refused with 409 — another client wrote first — reads the interaction again, so the
 *    screen shows what won, and the refusal is thrown for the screen to say so.
 */
export function interactionSession<G extends InteractionGroup, S = AnyRecord>(
  operations: OperationTransport,
  group: G,
  changed: (snapshot: InteractionSnapshot<S>) => void = () => undefined,
): InteractionSession<G, S> {
  let now: InteractionSnapshot<S> = {
    id: undefined,
    version: undefined,
    topic: undefined,
    state: undefined,
    present: [],
  };
  const adopt = (answer: unknown) => {
    if (!isAnswer<S>(answer)) return;
    now = {
      ...now,
      id: answer.id,
      version: answer.version,
      topic: answer.topic,
      state: answer.state,
    };
    changed(now);
  };
  const operationOf = (member: string): Operation => {
    const found = group[member];
    if (found === undefined)
      throw new TypeError(
        `this interaction has no ${member}: its members are ${Object.keys(group).join(", ")}`,
      );
    return found;
  };
  const running = (): string => {
    if (now.id === undefined)
      throw new TypeError("no interaction in play: start or join one first");
    return now.id;
  };
  const answered = async (member: string, input: AnyRecord): Promise<unknown> => {
    const answer = await operations.call<unknown>(operationOf(member), input);
    adopt(answer);
    return answer;
  };
  const join = async (id: string) => (await answered("read", { id })) as InteractionAnswer<S>;

  return {
    snapshot: () => now,
    start: async (input = {}) => (await answered("start", input)) as InteractionAnswer<S>,
    join,
    call: async (member, input) => {
      const id = running();
      const operation = operationOf(member);
      const sent: AnyRecord = operation.query
        ? { ...input, id }
        : { ...input, id, version: now.version };
      try {
        return (await answered(member, sent)) as never;
      } catch (error) {
        if (error instanceof TransportError && error.status === 409)
          await join(id).catch(() => undefined);
        throw error;
      }
    },
    list: async () => {
      const answer = await operations.call<{ items?: OpenInteraction<S>[] }>(
        operationOf("list"),
        {},
      );
      return answer.items ?? [];
    },
    beat: async (client, activity = "") => {
      const id = running();
      await answered("heartbeat", { id, client_id: client, activity });
      const presence = await operations.call<InteractionAnswer<S, ClientPresent[]>>(
        operationOf("presence"),
        { id },
      );
      now = { ...now, present: presence.result ?? [] };
      changed(now);
      return now.present;
    },
  };
}
