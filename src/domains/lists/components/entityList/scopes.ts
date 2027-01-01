"use client";

import type { EntityOperations } from "@sincpro/client-framework";
import type { Listing, ListSelection, TreeBranches } from "@sincpro/client-framework/react";
import { recordKeyOf } from "@sincpro/client-framework/records";
import type { AnyRecord } from "@sincpro/criteria";
import {
  type ActionScope,
  useActionScope,
} from "@sincpro/web-framework/domains/actions/entrypoints/internal";

/** Where the `<Action>`s written in a list act from. */
export type ListScopes<T extends AnyRecord> = {
  /** `EntityList.Actions`, the bar: on nothing. */
  screen: ActionScope<undefined>;
  /** `EntityList.RowActions`: on each row, busy and refused one by one. */
  rows: ActionScope<T>;
  /** `EntityList.SelectionActions`: on what is chosen. */
  selection: ActionScope<ListSelection<T>>;
};

/** The scopes of a list's `<Action>`s: each reads the list again once it is done. */
export function useListScopes<T extends AnyRecord, Operations extends EntityOperations>(
  listing: Listing<T, Operations>,
  branches: TreeBranches<T>,
): ListScopes<T> {
  const { meta, entity, rows } = listing;
  const about = {
    meta,
    entity,
    afterRun: () => {
      listing.reload();
      branches.reload();
    },
  };
  return {
    screen: useActionScope<undefined>({
      ...about,
      name: "EntityList.Actions",
      keyOf: () => "screen",
      subjects: [undefined],
      record: false,
    }),
    rows: useActionScope<T>({
      ...about,
      name: "EntityList.RowActions",
      keyOf: (row) => recordKeyOf(meta ?? entity, row),
      subjects: branches.rows.length === 0 ? rows : [...rows, ...branches.rows],
      record: true,
    }),
    selection: useActionScope<ListSelection<T>>({
      ...about,
      name: "EntityList.SelectionActions",
      keyOf: () => "chosen",
      subjects: [],
      record: false,
    }),
  };
}
