"use client";

import type { ResourceRef } from "@sincpro/client-framework";
import { TRAIL_PARAM } from "@sincpro/client-framework/entities";
import { RecordLink, type WorkspaceApi } from "@sincpro/web-composer";
import type { PlacesOfPage } from "@sincpro/web-framework/domains/entities/services/openIn";
import { type MouseEvent, useMemo } from "react";

/**
 * What a row of a list opens by. Both take plain values and functions that stay the same: web-ui
 * draws a row again when what its cells answer is other, and a reference or a handler made while
 * drawing is another every time — eighty rows were drawn whole on each letter typed above them.
 */

/** What names the record a row opens: its entity, or the view its list opens them in. */
export type RecordOpened = { ref(id: string): ResourceRef };

/** The reference a row opens: its record, and the list it was opened from — the trail its page
 *  walks on («3 / 64»). */
export function rowRefOf(entity: RecordOpened, id: string, trailKey: string): ResourceRef {
  const ref = entity.ref(id);
  return { ...ref, params: { ...ref.params, [TRAIL_PARAM]: trailKey } };
}

/** The name of a row, the link to its record. Only the name (`compact`): the other places it
 *  opens in are the row's ways. On a page of the application's own it is a link of the browser's:
 *  another tab, copying its address. */
export function RowLink({
  api,
  entity,
  id,
  trailKey,
  name,
}: {
  api: WorkspaceApi;
  entity: RecordOpened;
  id: string;
  trailKey: string;
  name: string;
}) {
  const resource = useMemo(() => rowRefOf(entity, id, trailKey), [entity, id, trailKey]);
  const { hrefOf } = api as Partial<PlacesOfPage>;
  if (hrefOf !== undefined) {
    const href = hrefOf(entity.ref(id));
    const press = (event: MouseEvent) => {
      // The row has a press of its own; whatever this one does, the row must not do it too.
      event.stopPropagation();
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      api.open(resource);
    };
    return href === undefined ? (
      name
    ) : (
      <a
        href={href}
        onClick={press}
        className="rounded-mark text-primary underline-offset-2 hover:underline"
      >
        {name}
      </a>
    );
  }
  return (
    <RecordLink api={api} resource={resource} compact>
      {name}
    </RecordLink>
  );
}
