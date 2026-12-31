"use client";

import type { Entity } from "@sincpro/client-framework";
import type { AnyRecord, Criteria } from "@sincpro/criteria";
import { canCreate } from "@sincpro/web-framework/core/edit";
import { isList, type ListDefinition } from "@sincpro/web-framework/core/list";
import { knownModelOf } from "@sincpro/web-framework/core/models";
import { newChoiceOf, storeNew } from "@sincpro/web-framework/core/newChoice";
import { useFramework } from "@sincpro/web-framework/react/context";
import type { Lookup } from "@sincpro/web-framework/react/useLookup";
import {
  chooserScopeOf,
  useOwnChooser,
  useRecordOpening,
} from "@sincpro/web-framework/web/entity/opening";
import { presentationOf } from "@sincpro/web-framework/web/entity/presentation";
import { refusalNotice } from "@sincpro/web-framework/web/entity/records";
import { useToastIfAny } from "@sincpro/web-ui";

/** What a picker can do when nobody is called what was typed. */
export type NewChoices = {
  /** «Crear «Globex»»: stored from its name alone. It answers its key; refused, it says why, opens
   *  its form when there is one, and is left unanswered. */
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
    onCreated,
  }: {
    /** What narrows the choices: the new one holds it too. */
    criteria: Criteria<T> | undefined;
    lookup: Pick<Lookup, "text" | "searchable" | "answered">;
    /** Whether it is offered: what the screen says, else its entity, else what the field is. */
    isOffered: boolean | undefined;
    byDefault: boolean;
    /** The record its form stored, later. */
    onCreated: (id: string) => void;
  },
): NewChoices {
  const { operations, metas } = useFramework();
  const opening = useRecordOpening();
  const isApart = useOwnChooser();
  const toast = useToastIfAny();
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
      : (typed: string) =>
          create(base, newChoiceOf(meta, typed, cut.selection).values, onCreated);
  const isKnown = lookup.searchable && lookup.answered;
  if (!isKnown || !newChoiceOf(meta, lookup.text, cut.selection).isWhole) return { open };
  const store = async (typed: string) => {
    try {
      const { values } = newChoiceOf(meta, typed, cut.selection);
      const id = await storeNew({ entity: base, operations, metas }, values);
      if (id !== null) return id;
    } catch (refusal) {
      toast?.show(refusalNotice(refusal));
      open?.(typed);
    }
    return new Promise<string>(() => undefined);
  };
  return { open, store };
}
