"use client";

import type { Collection } from "@sincpro/client-framework/react";
import type { AnyRecord } from "@sincpro/criteria";
import { mapAtOf } from "@sincpro/web-framework/domains/collections/components/collectionList/catalogLooks";
import type { CollectionMap } from "@sincpro/web-framework/domains/collections/components/collectionList/props";
import { lazyComponent, type ListSet, type Tone } from "@sincpro/web-ui";

const RecordMap = lazyComponent(() =>
  import("@sincpro/web-ui").then((module) => module.RecordMap),
);

/**
 * The default drawing of `CollectionList.Map`: web-ui's `RecordMap`, loaded when the face is
 * drawn. Leaflet stays an optional peer — a list that never offers a map never imports it.
 *
 * Context: `List` never imports the map drawing, so a table does not pull tiles. The
 * framework follows the same rule: this module is reached only from the Map part.
 */
export function SetOnMap<T extends AnyRecord>({
  set,
  collection,
  asked,
  titleOf,
  toneOf,
}: {
  set: ListSet<T>;
  collection: Collection<T>;
  asked: CollectionMap<T>;
  titleOf: (row: T) => string;
  toneOf: ((row: T) => Tone) | undefined;
}) {
  return (
    <RecordMap
      set={set}
      at={mapAtOf(collection, asked)}
      labelOf={titleOf}
      toneOf={toneOf}
      routes={asked.routes}
      onMove={asked.onMove}
      {...asked.options}
      onBoundsChange={
        asked.bounds === undefined
          ? asked.options?.onBoundsChange
          : (bounds) => {
              collection.setViewport?.(asked.bounds?.(bounds));
              asked.options?.onBoundsChange?.(bounds);
            }
      }
    />
  );
}
