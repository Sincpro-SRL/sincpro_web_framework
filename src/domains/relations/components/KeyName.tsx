"use client";

import { useDefinition, useNameOf } from "@sincpro/client-framework/react";
import type { AnyRecord } from "@sincpro/criteria";
import {
  type ChosenFrom,
  chosenFrom,
} from "@sincpro/web-framework/domains/relations/domain/target";
import { useTarget } from "@sincpro/web-framework/domains/relations/services/target";

const NONE: readonly never[] = [];

/**
 * A key of another record in a cell — of a list's column, of a line —: the name of the record it
 * points at, every key of the page asked in one request (`useNameOf`). The key itself until it
 * answers, and when there is nobody to ask.
 */
export function KeyName({
  target,
  from,
  id,
}: {
  /** What the key names: `"Customer"`. */
  target: string;
  /** What it was chosen from, when the screen says it; else what the application declared. */
  from?: ChosenFrom | undefined;
  id: string;
}) {
  const declared = useTarget(from === undefined ? target : undefined)?.collection;
  const given = useDefinition<AnyRecord>(from === undefined ? NONE : chosenFrom(from).from);
  return <>{useNameOf(from === undefined ? declared : given, id) ?? id}</>;
}
