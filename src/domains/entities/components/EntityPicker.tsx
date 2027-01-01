"use client";

import { isList } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import {
  type Listed,
  presentationOf,
  targetOf,
} from "@sincpro/web-framework/domains/entities/domain/target";
import {
  type RecordChoice,
  RecordPicker,
  type RecordPickerProps,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import { useMemo } from "react";

/** What an `<EntityPicker>` takes: the entity chosen from, and anything a `RecordPicker` takes. */
export type EntityPickerProps<T extends AnyRecord, MayBeEmpty extends boolean = false> = {
  /** What is chosen from: an entity, or a named list of it (its cut, columns and title). */
  entity: Listed<T>;
} & Omit<
  RecordPickerProps<T, MayBeEmpty>,
  "from" | "meta" | "record" | keyof RecordChoice<T>
> &
  RecordChoice<T, MayBeEmpty>;

/**
 * Pick ONE record of an entity: a `RecordPicker` told what the entity knows of itself — who searches
 * them, who stores a new one, how a choice looks, where the chosen one and the chooser open in the
 * workspace.
 *
 *     <EntityPicker entity={customerEntity} value={id} onChange={set} />
 *     <EntityPicker entity={activeCustomers} columns={["name", "tax_id", "city"]} … />
 *
 * A named list (`defineList`) brings its cut, its columns and its title to the chooser: inside a
 * workspace, its own view when it has one. Records with no name — rows, a collection — are chosen
 * with `RecordPicker from={…}`, and everything it says is true here.
 */
export function EntityPicker<T extends AnyRecord, MayBeEmpty extends boolean = false>({
  entity,
  ...picker
}: EntityPickerProps<T, MayBeEmpty>) {
  const from = useMemo(() => targetOf<T>(entity), [entity]);
  const named = isList<T>(entity) ? entity : undefined;
  return (
    <RecordPicker<T, MayBeEmpty>
      {...picker}
      from={from}
      look={picker.look ?? presentationOf<T>(entity)}
      columns={picker.columns ?? named?.columns}
      title={picker.title ?? named?.title}
    />
  );
}
