"use client";

import type { AnyRecord } from "@sincpro/criteria";
import {
  type Listed,
  presentationOf,
  targetOf,
} from "@sincpro/web-framework/domains/entities/domain/target";
import {
  RecordTags,
  type RecordTagsProps,
} from "@sincpro/web-framework/domains/relations/entrypoints";
import { useMemo } from "react";

/** What an `<EntityTags>` takes: the entity chosen from, and anything a `RecordTags` takes. */
export type EntityTagsProps<T extends AnyRecord> = {
  /** What is chosen from: an entity, or a named list of it. */
  entity: Listed<T>;
} & Omit<RecordTagsProps<T>, "from" | "meta" | "record">;

/**
 * Put SEVERAL records of an entity on this one: a `RecordTags` told what the entity knows of itself —
 * who searches them, who stores a new one, how a choice looks, where each opens in the workspace.
 *
 *     <EntityTags entity={personEntity} value={followers} onChange={setFollowers} />
 */
export function EntityTags<T extends AnyRecord>({ entity, ...tags }: EntityTagsProps<T>) {
  const from = useMemo(() => targetOf<T>(entity), [entity]);
  return (
    <RecordTags<T> {...tags} from={from} look={tags.look ?? presentationOf<T>(entity)} />
  );
}
