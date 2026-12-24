"use client";

import {
  type InteractionGroup,
  type InteractionMembers,
  interactionSession,
  type InteractionSnapshot,
  type MemberAnswer,
} from "@sincpro/client-framework";
import type { AnyRecord } from "@sincpro/criteria";
import { markRepeatable } from "@sincpro/web-framework/core/repeatable";
import { useFramework } from "@sincpro/web-framework/react/context";
import { useRunning } from "@sincpro/web-framework/react/useRunning";
import { useEffect, useMemo, useState } from "react";

/** Each member of `G` as a gesture: what it takes, and its answer — `undefined` when it failed,
 *  the failure in `error`. */
export type InteractionGestures<G extends InteractionGroup> = {
  readonly [M in keyof G & string]: (
    input?: Parameters<InteractionMembers<G>[M]>[0],
  ) => Promise<MemberAnswer<G[M]> | undefined>;
};

/** What a screen keeps of an interaction: the snapshot, whether a gesture is on its way, why
 *  the last one failed, and each member. */
export type Interaction<
  G extends InteractionGroup,
  S = AnyRecord,
> = InteractionSnapshot<S> & {
  /** A gesture is on its way. */
  busy: boolean;
  /** Why the last gesture failed — a 409 means someone else wrote first: the state is already
   *  read again. */
  error: unknown;
} & InteractionGestures<G>;

/** What the snapshot and the gestures' state are called: no member may be named so. */
const KEPT = new Set([
  "id",
  "version",
  "topic",
  "state",
  "allowed",
  "present",
  "busy",
  "error",
]);

/**
 * One interaction of a generated client, from a screen: each member a gesture — its id and
 * version sent by themselves —, read again when another client writes it (the provider's
 * `notices`), and, with `client`, beating so the others see who is here and what each is doing.
 *
 *     const asistente = useInteraction(api.asistenteDeCuotasInteraction, {
 *       client: pestana,
 *       activity: "cuotas",
 *     });
 *     <Button onPress={() => asistente.start({ id: "generar-cuotas" })}>Abrir</Button>
 *     <Button onPress={() => asistente.responder({ respuestas })}>Siguiente</Button>
 *     {asistente.present.map((one) => <Avatar key={one.client_id} name={one.user} />)}
 *
 * Context: the session is @sincpro/client-framework's (`interactionSession`), the same a phone
 * drives. A gesture never throws at the screen: it answers `undefined` and the failure is in
 * `error`, as `useServiceCommand`. With `id`, it reads that one when it mounts — a link that
 * opens it on another device. A member named like the snapshot (`state`, `busy`, …) is refused.
 */
export function useInteraction<G extends InteractionGroup, S = AnyRecord>(
  group: G,
  options: {
    /** Read this one on mount. */
    id?: string | undefined;
    /** This client, for the others' presence; none: it does not beat. */
    client?: string | undefined;
    /** What it is doing, in a short token («cuotas»): the interaction's `activities`. */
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
    allowed: [],
    present: [],
  });
  const session = useMemo(
    () => interactionSession<G, S>(operations, group, setSnapshot),
    [operations, group],
  );
  const running = useRunning(<T>(gesture: () => Promise<T>) => gesture());
  const { run } = running;
  const gestures = useMemo(() => {
    const kept = Object.keys(group).filter((member) => KEPT.has(member));
    if (kept.length > 0)
      throw new TypeError(
        `this interaction has a member named ${kept.join(", ")}: the screen's snapshot keeps it`,
      );
    const members = session as unknown as Record<
      string,
      (input?: AnyRecord) => Promise<unknown>
    >;
    /* Joining a process by its id twice is being in it once: refused by nobody — the network
       down —, it may be tried again. Without an id each `start` opens another one. */
    const call = async (member: string, input?: AnyRecord) => {
      try {
        return await members[member]!(input);
      } catch (error) {
        if (member === "start" && typeof input?.["id"] === "string") markRepeatable(error);
        throw error;
      }
    };
    return Object.fromEntries(
      Object.keys(group).map((member) => [
        member,
        (input?: AnyRecord) => run(() => call(member, input)),
      ]),
    ) as InteractionGestures<G>;
  }, [group, session, run]);

  /* What a member of the session is called with, read by name: `read` is a generated member. */
  const reading = session as unknown as {
    read?: (input?: AnyRecord) => Promise<unknown>;
  };
  const { id, client, activity, every = 5000 } = options;
  useEffect(() => {
    if (id !== undefined && id !== "" && reading.read !== undefined)
      void run(() => reading.read!({ id }));
  }, [id, reading, run]);

  const inPlay = snapshot.id;
  /* Another client wrote it: read again. The version held is the one the last answer said. */
  const { topic, version } = snapshot;
  useEffect(() => {
    if (notices === undefined || topic === undefined || reading.read === undefined) return;
    return notices.watch(topic, String(version ?? ""), () => {
      void reading.read!().catch(() => undefined);
    });
  }, [notices, topic, version, reading]);

  useEffect(() => {
    if (client === undefined || inPlay === undefined || group["heartbeat"] === undefined)
      return;
    /* A beat that fails — the interaction released, the network down — waits for the next one. */
    const beat = () => void session.beat(client, activity).catch(() => undefined);
    beat();
    const timer = setInterval(beat, every);
    return () => clearInterval(timer);
  }, [session, group, client, activity, every, inPlay]);

  return { ...snapshot, busy: running.busy, error: running.error, ...gestures };
}
