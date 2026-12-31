"use client";

import { type Entity, failureOf } from "@sincpro/client-framework";
import type { AnyRecord, Criteria } from "@sincpro/criteria";
import { frameworkCopy } from "@sincpro/web-framework/core/copy";
import { canCreate } from "@sincpro/web-framework/core/edit";
import { isList, type ListDefinition } from "@sincpro/web-framework/core/list";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { newChoiceOf, storeNew } from "@sincpro/web-framework/core/newChoice";
import { useGlobalContext } from "@sincpro/web-framework/react/globalContext";
import type { Lookup } from "@sincpro/web-framework/react/useLookup";
import {
  chooserScopeOf,
  useOwnChooser,
  useRecordOpening,
} from "@sincpro/web-framework/web/entity/opening";
import { presentationOf } from "@sincpro/web-framework/web/entity/presentation";
import { refusalNotice } from "@sincpro/web-framework/web/entity/records";
import { useToastIfAny } from "@sincpro/web-ui";
import { useState } from "react";

/** One being stored. Asked for again while it is on its way it is the same one, and what happens to
 *  it is told once. */
type Storing = { answer: Promise<string | null>; isTold: boolean; isOpened: boolean };

/** What a picker can do when nobody is called what was typed. */
export type NewChoices = {
  /** «Crear «Globex»»: stored from its name alone. It answers its key. Refused, it says why and
   *  opens its form when there is one; with no answer at all it only says so. Then, and when another
   *  was chosen meanwhile, it is left unanswered. */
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
  entity: Entity<T> | ListDefinition<T>,
  {
    criteria,
    lookup,
    isOffered,
    byDefault,
    begin,
    onCreated,
  }: {
    /** What narrows the choices: the new one holds it too. */
    criteria: Criteria<T> | undefined;
    lookup: Pick<Lookup, "text" | "searchable" | "answered">;
    /** Whether it is offered: what the screen says, else its entity, else what the field is. */
    isOffered: boolean | undefined;
    byDefault: boolean;
    /** Called as a creation starts. It answers whether what it makes is still awaited: another
     *  choice made meanwhile is the one that stands. */
    begin: () => () => boolean;
    /** The record its form stored, later. */
    onCreated: (id: string) => void;
  },
): NewChoices {
  const { operations, metas } = useGlobalContext();
  const opening = useRecordOpening();
  const isApart = useOwnChooser();
  const toast = useToastIfAny();
  const [underway] = useState(() => new Map<string, Storing>());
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
      if (isRefused && isAwaited() && !storing.isOpened) {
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
