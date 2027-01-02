"use client";

import type { Entity } from "@sincpro/client-framework";
import { placeOf, stepIn } from "@sincpro/client-framework/collections";
import { TRAIL_PARAM } from "@sincpro/client-framework/entities";
import { useGlobalContext } from "@sincpro/client-framework/react";
import type { ViewProps } from "@sincpro/web-composer";
import { refusalNotice } from "@sincpro/web-framework/domains/relations/entrypoints";
import { inSameView } from "@sincpro/web-framework/domains/views/entrypoints/internal";
import { useToastIfAny } from "@sincpro/web-ui";

/** `Record.Pager`'s props: where a record stands in the list it was opened from, and the way to
 *  the one before it and the one after. */
export type RecordPager = {
  index: number;
  total: number;
  onPrev: () => void;
  onNext: () => void;
};

/**
 * The neighbours of a record in the list it was opened from (`Trail`): `undefined` when it was
 * opened from none, and while it is `held` — something typed would be lost by leaving it.
 */
export function useNeighbours<T extends object>(
  entity: Entity<T>,
  { api, resource }: ViewProps,
  { id, held }: { id: string; held: boolean },
): RecordPager | undefined {
  const { trails, operations } = useGlobalContext();
  const toast = useToastIfAny();
  const key = resource.params?.[TRAIL_PARAM];
  const trail = key === undefined ? undefined : trails.get(key);
  const place = trail === undefined || held ? null : placeOf(trail, id);
  if (key === undefined || trail === undefined || place === null) return undefined;
  const step = (by: 1 | -1) => () =>
    void stepIn(trail, id, by, { operations }).then(
      (moved) => {
        if (moved === null) return;
        trails.set(key, moved.trail);
        const ref = inSameView(entity.ref(moved.id), resource);
        // In place, as Odoo's pager: the neighbour is not a step deeper, no crumb leads back.
        api.replace({ ...ref, params: { ...ref.params, [TRAIL_PARAM]: key } });
      },
      // It lies on a page the server refused: the record stays, and the press is answered.
      (failure: unknown) => toast?.show(refusalNotice(failure)),
    );
  return { index: place.index, total: place.total, onPrev: step(-1), onNext: step(1) };
}
