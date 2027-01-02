"use client";

import { textOf } from "@sincpro/client-framework";
import { useNameOf } from "@sincpro/client-framework/react";
import { useDefinition } from "@sincpro/client-framework/screens";
import type { AnyRecord, Meta } from "@sincpro/criteria";
import {
  type ChosenFrom,
  isPerson,
  PersonValue,
  type RelationTarget,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import {
  chosenFrom,
  isSearched,
  useOpeningOf,
} from "@sincpro/web-framework/domains/relations/entrypoints/internal";
import { type OpenTarget, RelationValue } from "@sincpro/web-ui";

/** The record a many2one points at, as whoever reads it has it. */
export type Pointed = {
  /** What it is one of: what the field points at, or what it is chosen from. */
  from: RelationTarget | ChosenFrom;
  /** Its key; `""` when there is none. */
  id: string;
  meta: Meta | null | undefined;
  locale: string | undefined;
  /** The field that holds it: `customer`. */
  relation: string;
  /** What that field holds: the record, when the read brought it. */
  held: unknown;
  /** Whether it is held beside its key at all, or the key alone names it (`EntityID[Tenant]`). */
  isHeld: boolean;
};

/** None to look a name up in: what points at one nobody searches. */
const NONE: readonly never[] = [];

/**
 * The record a many2one points at, read — in a form nobody writes, and as a fact of the record —:
 * its name, as a link that opens it where the view says (`RecordOpening`: the workspace's places,
 * «Abrir en…»). A person reads as their face and name; their card opens their record.
 *
 * One held beside its key names itself. A key alone asks its name, once by key (`useNameOf`), and
 * reads as the key until it answers, and when nothing does.
 */
export function PointedRecord({ from, id, meta, locale, relation, held, isHeld }: Pointed) {
  const isUnsearched = "collection" in from && !isSearched(from) ? from : undefined;
  const chosen = chosenFrom(isUnsearched === undefined ? (from as ChosenFrom) : NONE);
  const target = isUnsearched ?? chosen.target;
  const collection = useDefinition(chosen.from);
  const opening = useOpeningOf(target);
  const asked = useNameOf(isHeld || isUnsearched !== undefined ? undefined : collection, id);
  const own = isHeld ? textOf(meta, relation, held, locale) : asked;
  const name = own ?? id;
  if (id !== "" && target !== undefined && isPerson(target))
    return (
      <PersonValue
        target={target}
        id={id}
        name={name}
        held={isHeld ? (held as AnyRecord | null | undefined) : undefined}
        opening={opening}
      />
    );
  return (
    <RelationValue
      name={name}
      onOpenIn={
        id === "" || opening === null || target === undefined
          ? undefined
          : (to: OpenTarget) => opening.open(target.ref(id), to)
      }
      openTargets={opening?.targets}
    />
  );
}
