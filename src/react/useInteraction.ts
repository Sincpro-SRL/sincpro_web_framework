"use client";

import type { AnyRecord } from "@sincpro/criteria";
import {
  type InteractionAnswer,
  type InteractionGroup,
  interactionSession,
  type InteractionSnapshot,
  type MemberAnswer,
  type MemberInput,
  type OpenInteraction,
} from "@sincpro/web-framework/core/interaction";
import { useFramework } from "@sincpro/web-framework/react/context";
import { useRunning } from "@sincpro/web-framework/react/useRunning";
import { useCallback, useEffect, useMemo, useState } from "react";

/** What a screen keeps of an interaction: the snapshot, and its gestures. */
export type Interaction<
  G extends InteractionGroup,
  S = AnyRecord,
> = InteractionSnapshot<S> & {
  /** A gesture is on its way. */
  busy: boolean;
  /** Why the last gesture failed — a 409 means someone else wrote first: the state is already
   *  read again. */
  error: unknown;
  start: (input?: AnyRecord) => Promise<InteractionAnswer<S> | undefined>;
  join: (id: string) => Promise<InteractionAnswer<S> | undefined>;
  call: <M extends keyof G & string>(
    member: M,
    input?: MemberInput<G[M]>,
  ) => Promise<MemberAnswer<G[M]> | undefined>;
  list: () => Promise<readonly OpenInteraction<S>[] | undefined>;
};

/**
 * One interaction of a generated client, from a screen: started or joined, called member by
 * member — its id and version sent by themselves —, read again when another client writes it
 * (the provider's `notices`), and, with `client`, beating so the others see who is here and what
 * each is doing.
 *
 *     const purchase = useInteraction(client.buyTicketInteraction, { client: deviceId });
 *     <Button onPress={() => purchase.start({ id: "fila-3" })}>Abrir</Button>
 *     <Button onPress={() => purchase.call("pick_seats", { seats: 2 })}>2 asientos</Button>
 *     {purchase.present.map((one) => <Avatar key={one.client_id} name={one.user} />)}
 *
 * Context: see `core/interaction.ts`. A gesture never throws at the screen: it answers
 * `undefined` and the failure is in `error`, as `useServiceCommand`. With `id`, it joins that
 * one when it mounts — a link that opens it on another device.
 */
export function useInteraction<G extends InteractionGroup, S = AnyRecord>(
  group: G,
  options: {
    /** Join this one on mount. */
    id?: string | undefined;
    /** This client, for the others' presence; none: it does not beat. */
    client?: string | undefined;
    /** What it is doing, in a short token («asientos»): the interaction's `activities`. */
    activity?: string | undefined;
    /** How often it beats, in milliseconds — under the interaction's `presence_ttl`. */
    every?: number | undefined;
  } = {},
): Interaction<G, S> {
  const { operations, notices } = useFramework();
  const [snapshot, setSnapshot] = useState<InteractionSnapshot<S>>({
    id: undefined,
    version: undefined,
    topic: undefined,
    state: undefined,
    present: [],
  });
  const session = useMemo(
    () => interactionSession<G, S>(operations, group, setSnapshot),
    [operations, group],
  );
  const running = useRunning(<T>(gesture: () => Promise<T>) => gesture());
  const { run } = running;

  const start = useCallback(
    (input?: AnyRecord) =>
      run(() => session.start(input)) as Promise<InteractionAnswer<S> | undefined>,
    [run, session],
  );
  const join = useCallback(
    (id: string) => run(() => session.join(id)) as Promise<InteractionAnswer<S> | undefined>,
    [run, session],
  );
  const call = useCallback(
    <M extends keyof G & string>(member: M, input?: MemberInput<G[M]>) =>
      run(() => session.call(member, input)) as Promise<MemberAnswer<G[M]> | undefined>,
    [run, session],
  );
  const list = useCallback(
    () => run(() => session.list()) as Promise<readonly OpenInteraction<S>[] | undefined>,
    [run, session],
  );

  const { id, client, activity, every = 5000 } = options;
  useEffect(() => {
    if (id !== undefined && id !== "") void join(id);
  }, [id, join]);

  const inPlay = snapshot.id;
  /* Another client wrote it: read again. The version held is the one the last answer said. */
  const { topic, version } = snapshot;
  useEffect(() => {
    if (notices === undefined || topic === undefined || inPlay === undefined) return;
    return notices.watch(topic, String(version ?? ""), () => void join(inPlay));
  }, [notices, topic, version, inPlay, join]);

  useEffect(() => {
    if (client === undefined || inPlay === undefined || group["heartbeat"] === undefined)
      return;
    /* A beat that fails — the interaction released, the network down — waits for the next one. */
    const beat = () => void session.beat(client, activity).catch(() => undefined);
    beat();
    const timer = setInterval(beat, every);
    return () => clearInterval(timer);
  }, [session, group, client, activity, every, inPlay]);

  return { ...snapshot, busy: running.busy, error: running.error, start, join, call, list };
}
