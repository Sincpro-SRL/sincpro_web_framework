"use client";

import { type Entity, TRAIL_PARAM } from "@sincpro/client-framework";
import { RecordLink, type ResourceRef, type WorkspaceApi } from "@sincpro/web-composer";
import { OpenInMenu } from "@sincpro/web-framework/web/list/openIn";
import type { OpenTarget } from "@sincpro/web-ui";
import { useMemo } from "react";

/**
 * What a row of a list opens by. Both take plain values and functions that stay the same: web-ui
 * draws a row again when what its cells answer is other, and a reference or a handler made while
 * drawing is another every time — eighty rows were drawn whole on each letter typed above them.
 */

/** The reference a row opens: its record, and the list it was opened from — the trail its page
 *  walks on («3 / 64»). */
export function rowRefOf(
  entity: Pick<Entity, "ref">,
  id: string,
  trailKey: string,
): ResourceRef {
  const ref = entity.ref(id);
  return { ...ref, params: { ...ref.params, [TRAIL_PARAM]: trailKey } };
}

/** The name of a row, the link to its record. Only the name (`compact`): the other places it
 *  opens in are the row's ways. */
export function RowLink({
  api,
  entity,
  id,
  trailKey,
  name,
}: {
  api: WorkspaceApi;
  entity: Pick<Entity, "ref">;
  id: string;
  trailKey: string;
  name: string;
}) {
  const resource = useMemo(() => rowRefOf(entity, id, trailKey), [entity, id, trailKey]);
  return (
    <RecordLink api={api} resource={resource} compact>
      {name}
    </RecordLink>
  );
}

/** «Abrir en…» of a row, for the faces that take it as the row's own action. */
export function RowOpenIn<T>({
  row,
  name,
  targets,
  onOpenIn,
}: {
  row: T;
  name: string;
  targets: readonly OpenTarget[];
  onOpenIn: (row: T, to: OpenTarget) => void;
}) {
  return <OpenInMenu targets={targets} name={name} onOpen={(to) => onOpenIn(row, to)} />;
}
