"use client";

import { useEntityFor } from "@sincpro/web-framework/react/globalContext";
import { useNameOf } from "@sincpro/web-framework/react/useNameOf";

/**
 * A key of another record in a cell — of a list's column, of a line —: the name of the record it
 * points at, every key of the page asked in one request per entity (`useNameOf`). The key itself
 * until it answers, and when the application declared no entity for it.
 */
export function KeyName({
  target,
  id,
}: {
  /** The aggregate the key names: `"Cliente"`. */
  target: string;
  id: string;
}) {
  return <>{useNameOf(useEntityFor(target), id) ?? id}</>;
}
