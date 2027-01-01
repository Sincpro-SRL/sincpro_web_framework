"use client";

import { failureOf, type Records } from "@sincpro/client-framework";
import type { Lookup } from "@sincpro/client-framework/react";
import { useGlobalContext, useLatest } from "@sincpro/client-framework/react";
import {
  canCreate,
  isList,
  knownModelOf,
  type ListDefinition,
  newChoiceOf,
  storeNew,
} from "@sincpro/client-framework/records";
import type { AnyRecord, Criteria } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/domains/common/entrypoints";
import { presentationOf } from "@sincpro/web-framework/domains/fields/entrypoints";
import { refusalNotice } from "@sincpro/web-framework/domains/relations/services/choices";
import {
  chooserScopeOf,
  useOwnChooser,
  useRecordOpening,
} from "@sincpro/web-framework/domains/relations/services/opening";
import { useToastIfAny } from "@sincpro/web-ui";
import { useState } from "react";

/** One being stored. Asked for again while it is on its way it is the same one, and what happens to
 *  it is told once. */
type Storing = { answer: Promise<string | null>; isTold: boolean; isOpened: boolean };

/** What a picker can do when nobody is called what was typed. */
export type NewChoices = {
  /** «Crear «Globex»»: stored from its name alone. It answers its key. Refused, it says why and
   *  opens its form when there is one; with no answer at all, or to somebody already writing another
   *  name, it only says so. Then, and when another was chosen meanwhile, it is left unanswered. */
  store?: (typed: string) => Promise<string>;
  /** «Crear y editar…»: its form, with what was typed as its name. Absent where nothing opens. */
  open?: (typed: string) => void;
};

/**
 * What a picker offers when nobody is called what was typed: to create it. For a many2one and a
 * many2many alike.
 *
 * Context: a sale for a customer who is not in the system was left halfway to go and create them.
 * It is offered by the same rule as the «Nuevo» of the entity's list (`canCreate`), where the
 * screen (`create`) or the entity (`presented(entity, { create })`) does not say otherwise, and
 * never where an answer that arrives later lands nowhere (`OwnChooser`).
 *
 * From the name alone only when it is enough, by the hints its model publishes (`newChoiceOf`), and
 * once the server answered that nobody is called so: before, it would make a twin. A rule only the
 * server knows is its refusal, and the form it opens is where that is put right.
 */
export function useNewChoices<T extends AnyRecord>(
  entity: Records<T> | ListDefinition<T>,
  {
    criteria,
    lookup,
    isOffered,
    byDefault = true,
    begin = () => () => true,
    onCreated,
  }: {
    /** What narrows the choices: the new one holds it too. */
    criteria: Criteria<T> | undefined;
    lookup: Pick<Lookup, "text" | "searchable" | "answered">;
    /** Whether it is offered: what the screen says, else its entity, else `byDefault`. */
    isOffered?: boolean | undefined;
    byDefault?: boolean;
    /** Called as a creation starts. It answers whether what it makes is still awaited: another
     *  choice made meanwhile is the one that stands. Without it, it always is. */
    begin?: () => () => boolean;
    /** The record its form stored, later. */
    onCreated: (id: string) => void;
  },
): NewChoices {
  const { operations, metas } = useGlobalContext();
  const opening = useRecordOpening();
  const isApart = useOwnChooser();
  const toast = useToastIfAny();
  const [underway] = useState(() => new Map<string, Storing>());
  const written = useLatest(lookup.text);
  const base = isList(entity) ? entity.entity : entity;
  const meta = knownModelOf(metas, base);
  const cut = chooserScopeOf(entity, criteria);
  const isCreated = (isOffered ?? presentationOf(entity).create ?? byDefault) && !isApart;
  // A trash lists what is archived: a new one is not.
  if (!isCreated || cut.archived === "only" || !canCreate(base, meta)) return {};

  const create = opening?.holds?.(base.ref("")) === false ? undefined : opening?.create;
  const open =
    create === undefined
      ? undefined
      : (typed: string) => {
          const isAwaited = begin();
          create(base, newChoiceOf(meta, typed, cut.selection).values, (id) => {
            if (isAwaited()) onCreated(id);
          });
        };
  const isKnown = lookup.searchable && lookup.answered;
  if (!isKnown || !newChoiceOf(meta, lookup.text, cut.selection).isWhole) return { open };
  const store = async (typed: string) => {
    const isAwaited = begin();
    const { values } = newChoiceOf(meta, typed, cut.selection);
    const name = JSON.stringify(values);
    const storing: Storing = underway.get(name) ?? {
      answer: storeNew({ entity: base, operations, metas }, values),
      isTold: false,
      isOpened: false,
    };
    underway.set(name, storing);
    try {
      const id = await storing.answer;
      if (id !== null && isAwaited()) return id;
      // Nobody said which one it is: it is there, to be searched and chosen.
      if (id === null && !storing.isTold)
        toast?.show({
          tone: "good",
          message: frameworkCopy().summary.created,
          detail: typed,
        });
    } catch (refusal) {
      if (!storing.isTold) toast?.show(refusalNotice(refusal));
      // With no answer it may have been stored: a second one from its form would be its twin. And
      // one nobody waits for any more is not written again over what was chosen.
      const isRefused = failureOf(refusal).kind !== "unknown_outcome";
      // Whoever is writing another name by now is not taken away to finish this one.
      const now = written.current.trim();
      const isWritingAnother = now !== "" && now !== typed.trim();
      if (isRefused && isAwaited() && !isWritingAnother && !storing.isOpened) {
        storing.isOpened = true;
        open?.(typed);
      }
    } finally {
      storing.isTold = true;
      underway.delete(name);
    }
    return new Promise<string>(() => undefined);
  };
  return { open, store };
}
