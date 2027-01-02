"use client";

import type { Entity } from "@sincpro/client-framework";
import {
  type ExtensionPoint,
  extensionPoint,
  type Piece,
} from "@sincpro/client-framework/composition";
import { reportError } from "@sincpro/client-framework/observability";
import { useAdded } from "@sincpro/client-framework/screens";
import { filled, Isolated } from "@sincpro/web-framework/domains/common/entrypoints";
import type { RecordAddition } from "@sincpro/web-framework/domains/screens/components/recordScreen/addition";
import type { RelatedLink } from "@sincpro/web-framework/domains/screens/components/recordScreen/links";
import { useScreenState } from "@sincpro/web-framework/domains/screens/components/recordScreen/state";
import type { SmartLink } from "@sincpro/web-ui";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";

/**
 * The place every record's screen has for what other bounded contexts know about it.
 *
 *     // billing — it knows members; members does not know billing
 *     export const additions = [
 *       recordPoint(members).add({
 *         id: "billing.dues",
 *         Block: Dues,                    // reads it with useScreenRecord(members)
 *         Actions: RegisterPayment,       // draws its <Action>s
 *         Metrics: Balance,               // draws its <Metric>s
 *         links: (member) => [{ icon: Receipt, label: "Payments", list: payments, where: … }],
 *       }),
 *     ];
 *
 * The place is the ENTITY's: whoever owns it opens nothing. The framework's own screen draws what
 * was added after its fields and pages; one written by parts, where it writes
 * `RecordScreen.Added`. Nothing is drawn on a record that is not stored yet: another context
 * knows nothing about it.
 */
export function recordPoint<T extends object>(
  entity: Pick<Entity<T>, "key" | "_record">,
): ExtensionPoint<RecordAddition<T>> {
  return extensionPoint<RecordAddition<T>>(`record:${entity.key}`);
}

const NOTHING: readonly Piece<RecordAddition<never>>[] = [];

/**
 * What was added to the record on screen, for the screen's root: its pieces, and the links they
 * hang off it. A `links` that throws loses its own links only, and is reported.
 */
export function useRecordAdditions<T extends object>(
  entity: Pick<Entity<T>, "key" | "_record">,
  stored: T | undefined,
): {
  pieces: readonly Piece<RecordAddition<T>>[];
  links: readonly (SmartLink | RelatedLink)[];
} {
  const added = useAdded(recordPoint(entity));
  const pieces = stored === undefined ? (NOTHING as typeof added) : added;
  const { links, refused } = useMemo(() => {
    const links: (SmartLink | RelatedLink)[] = [];
    const refused: { id: string; error: unknown }[] = [];
    if (stored !== undefined)
      for (const one of pieces)
        try {
          links.push(...filled(one.links?.(stored) ?? []));
        } catch (error) {
          refused.push({ id: one.id, error });
        }
    return { links, refused };
  }, [pieces, stored]);
  useEffect(() => {
    for (const { id, error } of refused) reportError(error, `piece ${id}`);
  }, [refused]);
  return { pieces, links };
}

/** The `<Action>`s other bounded contexts add: in the screen's hidden host, each on its own —
 *  one that breaks is reported, and its actions are not offered. */
export function AddedActions({
  pieces,
}: {
  pieces: readonly Piece<RecordAddition<never>>[];
}) {
  return pieces.map(({ id, Actions }) =>
    Actions === undefined ? null : (
      <Isolated key={id} id={id} fallback={null}>
        <Actions />
      </Isolated>
    ),
  );
}

/**
 * The blocks other bounded contexts add to this record (`recordPoint`), in their order, each on
 * its own: one that breaks says so in its place and the record goes on. Inside an `Aggregate`,
 * what was added to that record.
 *
 * A paper written by hand writes it where they go; without it they are not drawn, and the console
 * says whose were left out.
 */
export function Added() {
  const { reading, addedDrawn } = useScreenState("Added");
  const pieces = useAdded(recordPoint(reading.definition));
  useLayoutEffect(() => {
    addedDrawn.current = true;
  }, [addedDrawn]);
  if (reading.isNew) return null;
  return pieces.map(({ id, Block }) =>
    Block === undefined ? null : (
      <Isolated key={id} id={id}>
        <Block />
      </Isolated>
    ),
  );
}

const said = new Set<string>();

/** Where each thing another context adds is drawn, when the screen is written by hand. */
const PLACE = { Block: "Added", Metrics: "Metrics" } as const;

/** Says once whose `kind` a screen written by hand leaves out: it writes no place for it. */
export function useLeftOut(
  entity: Pick<Entity, "key">,
  pieces: readonly Piece<RecordAddition<never>>[],
  written: boolean,
  kind: keyof typeof PLACE = "Block",
): { current: boolean } {
  const drawn = useRef(false);
  useEffect(() => {
    if (written || drawn.current) return;
    const left = pieces.filter((one) => one[kind] !== undefined).map((one) => one.id);
    const key = `${entity.key} ${kind} ${left.join(" ")}`;
    if (left.length === 0 || said.has(key)) return;
    said.add(key);
    console.warn(
      `[web-framework] ${left.join(", ")} add to the record of "${entity.key}", and its screen writes no <RecordScreen.${PLACE[kind]} />: they are not drawn.`,
    );
  }, [entity, pieces, written, kind]);
  return drawn;
}
