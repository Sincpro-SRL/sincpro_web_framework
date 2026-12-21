"use client";

import type { AnyRecord } from "@sincpro/criteria";
import type { Listing } from "@sincpro/web-framework/react/useListing";
import { mapAtOf } from "@sincpro/web-framework/web/list/entityList/looks";
import type { EntityMap as EntityMapAsked } from "@sincpro/web-framework/web/list/entityList/props";
import type { ListSet, RecordMap as RecordMapView, Tone } from "@sincpro/web-ui";
import { lazy, Suspense } from "react";

/**
 * The default drawing of `EntityList.Map`: web-ui's `RecordMap`, loaded when the face is
 * drawn. Leaflet stays an optional peer — a list that never offers a map never imports it.
 *
 * Context: `List` never imports the map drawing, so a table does not pull tiles. The
 * framework follows the same rule: this module is reached only from the Map part.
 */

const RecordMap = lazy(() =>
  import("@sincpro/web-ui").then((module) => ({ default: module.RecordMap })),
) as unknown as typeof RecordMapView;

export function EntityMap<T extends AnyRecord>({
  set,
  listing,
  asked,
  titleOf,
  toneOf,
}: {
  set: ListSet<T>;
  listing: Listing<T>;
  asked: EntityMapAsked<T>;
  titleOf: (row: T) => string;
  toneOf: ((row: T) => Tone) | undefined;
}) {
  return (
    <Suspense fallback={null}>
      <RecordMap
        set={set}
        at={mapAtOf(listing, asked)}
        labelOf={titleOf}
        toneOf={toneOf}
        routes={asked.routes}
        onMove={asked.onMove}
        {...asked.options}
        onBoundsChange={
          asked.bounds === undefined
            ? asked.options?.onBoundsChange
            : (bounds) => {
                listing.setViewport?.(asked.bounds?.(bounds));
                asked.options?.onBoundsChange?.(bounds);
              }
        }
      />
    </Suspense>
  );
}
